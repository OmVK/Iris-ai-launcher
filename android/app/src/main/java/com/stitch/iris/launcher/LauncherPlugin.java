package com.stitch.iris.launcher;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.net.HttpURLConnection;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.ConcurrentLinkedQueue;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.appcompat.app.AppCompatActivity;
import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.provider.Settings;
import java.io.File;
import android.media.projection.MediaProjectionManager;

@CapacitorPlugin(name = "LauncherPlugin")
public class LauncherPlugin extends Plugin {
    private static final String TAG = "LauncherPlugin";
    private volatile boolean flashlightOn = false;
    private android.speech.tts.TextToSpeech tts;
    private volatile boolean isTtsReady = false;
    private static volatile LauncherPlugin instance;
    private static volatile Set<String> vaultPackages = new HashSet<>();
    private volatile android.speech.SpeechRecognizer currentRecognizer = null;
    private volatile android.media.MediaPlayer mediaPlayer = null;
    private volatile PluginCall currentSpeechCall;
    private volatile PluginCall currentRecognitionCall = null;
    private final android.os.Handler recognitionHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private Runnable recognitionTimeoutRunnable = null;
    private Runnable developerDebugAutoOffRunnable = null;
    private static volatile long developerDebugUntilMs = 0L;
    private volatile boolean callMonitorRegistered = false;
    private Object callStateListener = null;
    private android.content.pm.LauncherApps.Callback launcherAppsCallback = null;
    private static final int MAX_ICON_MEMORY_CACHE_ENTRIES = 60;
    private static final java.util.Map<String, byte[]> iconMemoryCache = java.util.Collections.synchronizedMap(
            new java.util.LinkedHashMap<String, byte[]>(64, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(java.util.Map.Entry<String, byte[]> eldest) {
                    return size() > MAX_ICON_MEMORY_CACHE_ENTRIES;
                }
            }
    );

    public static long getPrimaryUserSerial(Context context) {
        if (context == null) return 0L;
        try {
            android.os.UserManager um = (android.os.UserManager) context.getSystemService(Context.USER_SERVICE);
            if (um != null) {
                return um.getSerialNumberForUser(android.os.Process.myUserHandle());
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    static String appKeyFor(Context context, String packageName, android.os.UserHandle user) {
        long primarySerial = getPrimaryUserSerial(context);
        android.os.UserManager um = (android.os.UserManager) context.getSystemService(Context.USER_SERVICE);
        long serial = um != null && user != null ? um.getSerialNumberForUser(user) : primarySerial;
        return AppProfileKey.buildKey(packageName, serial < 0 ? primarySerial : serial, primarySerial);
    }

    public static AppProfileKey.Parsed parseTargetApp(Context context, String appKey) {
        return AppProfileKey.parse(appKey, getPrimaryUserSerial(context));
    }

    public static android.os.UserHandle resolveTargetUserHandle(Context context, AppProfileKey.Parsed parsed) {
        android.os.UserHandle myUser = android.os.Process.myUserHandle();
        if (context == null || parsed == null || !parsed.isClone) return myUser;
        try {
            android.os.UserManager um = (android.os.UserManager) context.getSystemService(Context.USER_SERVICE);
            if (um != null) {
                android.os.UserHandle target = um.getUserForSerialNumber(parsed.userSerial);
                if (target != null) return target;
            }
        } catch (Exception ignored) {}
        return myUser;
    }

    public static void invalidateAppsCache(Context context) {
        ThemedIconRenderer.clear();
        if (context == null) return;
        try {
            File sigFile = new File(context.getFilesDir(), "iris_apps_cache_v3.sig");
            if (sigFile.exists()) {
                sigFile.delete();
            }
        } catch (Exception ignored) {}
    }

    public static boolean isDeveloperDebugActive() {
        return System.currentTimeMillis() < developerDebugUntilMs;
    }

    public static void trimMemoryCaches() {
        synchronized (iconMemoryCache) {
            while (iconMemoryCache.size() > 24) {
                java.util.Iterator<String> it = iconMemoryCache.keySet().iterator();
                if (!it.hasNext()) break;
                it.next();
                it.remove();
            }
        }
    }

    public static byte[] getOrCreateAppIconBytes(Context context, String packageId) {
        if (context == null || packageId == null || packageId.isEmpty()) return null;
        byte[] cachedMem = iconMemoryCache.get(packageId);
        if (cachedMem != null && cachedMem.length > 0) return cachedMem;

        File iconDir = new File(context.getFilesDir(), "app_icons_v2");
        if (!iconDir.exists()) {
            iconDir.mkdirs();
        }
        String safeName = packageId.replaceAll("[^a-zA-Z0-9._-]", "_");
        File iconFile = new File(iconDir, safeName + ".img");
        if (iconFile.exists() && iconFile.length() > 0) {
            try (java.io.FileInputStream fis = new java.io.FileInputStream(iconFile)) {
                byte[] diskBytes = new byte[(int) iconFile.length()];
                int read = fis.read(diskBytes);
                if (read > 0) {
                    iconMemoryCache.put(packageId, diskBytes);
                    return diskBytes;
                }
            } catch (Exception ignored) {}
        }

        try {
            PackageManager pm = context.getPackageManager();
            AppProfileKey.Parsed parsed = parseTargetApp(context, packageId);
            android.os.UserHandle targetUser = resolveTargetUserHandle(context, parsed);
            Drawable iconDrawable = null;
            try {
                android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) context.getSystemService(Context.LAUNCHER_APPS_SERVICE);
                if (la != null) {
                    List<android.content.pm.LauncherActivityInfo> acts = la.getActivityList(parsed.rawPackageName, targetUser);
                    if (acts != null && !acts.isEmpty()) {
                        iconDrawable = acts.get(0).getBadgedIcon(0);
                    }
                }
            } catch (Exception ignored) {}
            if (iconDrawable == null) {
                Drawable baseIcon = pm.getApplicationIcon(parsed.rawPackageName);
                iconDrawable = (parsed.isClone && baseIcon != null)
                        ? pm.getUserBadgedIcon(baseIcon, targetUser)
                        : baseIcon;
            }
            if (iconDrawable != null) {
                int width = iconDrawable.getIntrinsicWidth() > 0 ? iconDrawable.getIntrinsicWidth() : 128;
                int height = iconDrawable.getIntrinsicHeight() > 0 ? iconDrawable.getIntrinsicHeight() : 128;
                if (width > 256 || height > 256) {
                    width = 256;
                    height = 256;
                }
                Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                iconDrawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
                iconDrawable.draw(canvas);

                Bitmap resizedBitmap = Bitmap.createScaledBitmap(bitmap, 128, 128, true);
                ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                    resizedBitmap.compress(Bitmap.CompressFormat.WEBP_LOSSY, 86, outputStream);
                } else {
                    resizedBitmap.compress(Bitmap.CompressFormat.PNG, 86, outputStream);
                }
                byte[] bytes = outputStream.toByteArray();
                bitmap.recycle();
                if (resizedBitmap != bitmap) {
                    resizedBitmap.recycle();
                }
                if (bytes.length > 0) {
                    iconMemoryCache.put(packageId, bytes);
                    try (java.io.FileOutputStream fos = new java.io.FileOutputStream(iconFile)) {
                        fos.write(bytes);
                    } catch (Exception ignored) {}
                    return bytes;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private androidx.activity.result.ActivityResultLauncher<String> permissionLauncher;
    private final java.util.ArrayDeque<PluginCall> pendingPermissionCalls = new java.util.ArrayDeque<>();
    private final java.util.concurrent.ExecutorService networkExecutor = Executors.newFixedThreadPool(2);
    private final java.util.concurrent.atomic.AtomicLong ttsUtteranceSeq = new java.util.concurrent.atomic.AtomicLong(0L);
    private volatile String activeUtteranceId = "";
    private boolean ttsFallbackAttempted = false;
    private final java.util.concurrent.atomic.AtomicLong cartesiaPlaybackGen = new java.util.concurrent.atomic.AtomicLong(0L);

    private volatile long lastScreenOffMs = 0L;
    private final android.content.BroadcastReceiver screenOffReceiver = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            lastScreenOffMs = System.currentTimeMillis();
            notifyListeners("screenOff", new JSObject());
        }
    };

    @Override
    public void load() {
        super.load();
        instance = this;
        permissionLauncher = bridge.registerForActivityResult(
                new androidx.activity.result.contract.ActivityResultContracts.RequestPermission(),
                this::onPermissionAnswered);
        getContext().registerReceiver(screenOffReceiver, new android.content.IntentFilter(Intent.ACTION_SCREEN_OFF));

        // Load saved locked packages immediately
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("iris_launcher_prefs", android.content.Context.MODE_PRIVATE);
            Set<String> saved = prefs.getStringSet("locked_packages_set", Collections.emptySet());
            if (saved != null) {
                vaultPackages = new HashSet<>(saved);
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to load saved locked packages", e);
        }
        android.speech.tts.TextToSpeech.OnInitListener initListener = new android.speech.tts.TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                if (status == android.speech.tts.TextToSpeech.SUCCESS) {
                    isTtsReady = true;
                    try {
                        tts.setLanguage(java.util.Locale.US);
                    } catch (Exception e) {
                        Log.e(TAG, "Failed to set TTS locale", e);
                    }
                    try {
                        tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                            @Override
                            public void onStart(String utteranceId) {}

                            @Override
                            public void onDone(String utteranceId) {
                                if (utteranceId != null && utteranceId.equals(activeUtteranceId)) {
                                    if (currentSpeechCall != null) {
                                        try { currentSpeechCall.resolve(); } catch (Exception ignored) {}
                                        currentSpeechCall = null;
                                    }
                                    notifyListeners("onSpeechFinished", new JSObject());
                                }
                            }

                            @Override
                            public void onError(String utteranceId) {
                                if (utteranceId != null && utteranceId.equals(activeUtteranceId)) {
                                    if (currentSpeechCall != null) {
                                        try { currentSpeechCall.resolve(); } catch (Exception ignored) {}
                                        currentSpeechCall = null;
                                    }
                                    notifyListeners("onSpeechFinished", new JSObject());
                                }
                            }
                        });
                    } catch (Exception e) {
                        Log.e(TAG, "Failed to set TTS listener", e);
                    }
                } else if (!ttsFallbackAttempted) {
                    ttsFallbackAttempted = true;
                    try {
                        tts = new android.speech.tts.TextToSpeech(getContext(), this);
                    } catch (Exception ignored) {}
                }
            }
        };

        try {
            tts = new android.speech.tts.TextToSpeech(getContext(), initListener, "com.google.android.tts");
        } catch (Exception e) {
            tts = new android.speech.tts.TextToSpeech(getContext(), initListener);
        }

        registerCallStateMonitor();
        registerMultiProfilePackageCallback();
    }

    private void registerMultiProfilePackageCallback() {
        try {
            android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) getContext().getSystemService(Context.LAUNCHER_APPS_SERVICE);
            if (la == null || launcherAppsCallback != null) return;
            launcherAppsCallback = new android.content.pm.LauncherApps.Callback() {
                private void handleProfilePackageEvent(String packageName) {
                    invalidateAppsCache(getContext());
                    String safePkg = packageName != null ? packageName : "";
                    notifyPackageChange("{\"packageName\":\"" + safePkg + "\"}");
                }

                @Override
                public void onPackageRemoved(String packageName, android.os.UserHandle user) {
                    handleProfilePackageEvent(packageName);
                }

                @Override
                public void onPackageAdded(String packageName, android.os.UserHandle user) {
                    handleProfilePackageEvent(packageName);
                }

                @Override
                public void onPackageChanged(String packageName, android.os.UserHandle user) {
                    handleProfilePackageEvent(packageName);
                }

                @Override
                public void onPackagesAvailable(String[] packageNames, android.os.UserHandle user, boolean replacing) {
                    handleProfilePackageEvent(packageNames != null && packageNames.length > 0 ? packageNames[0] : "");
                }

                @Override
                public void onPackagesUnavailable(String[] packageNames, android.os.UserHandle user, boolean replacing) {
                    handleProfilePackageEvent(packageNames != null && packageNames.length > 0 ? packageNames[0] : "");
                }
            };
            la.registerCallback(launcherAppsCallback);
        } catch (Exception e) {
            Log.w(TAG, "Failed to register multi-profile package callback", e);
        }
    }

    public void registerCallStateMonitor() {
        if (callMonitorRegistered) return;
        try {
            if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            android.telephony.TelephonyManager tm = (android.telephony.TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
            if (tm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                IrisCallStateCallback callback = new IrisCallStateCallback();
                tm.registerTelephonyCallback(getContext().getMainExecutor(), callback);
                callStateListener = callback;
            } else {
                android.telephony.PhoneStateListener listener = new android.telephony.PhoneStateListener() {
                    @Override
                    public void onCallStateChanged(int state, String phoneNumber) {
                        emitCallState(state);
                    }
                };
                tm.listen(listener, android.telephony.PhoneStateListener.LISTEN_CALL_STATE);
                callStateListener = listener;
            }
            callMonitorRegistered = true;
        } catch (Exception e) {
            Log.w(TAG, "Failed to register call state monitor", e);
        }
    }

    @androidx.annotation.RequiresApi(api = Build.VERSION_CODES.S)
    private class IrisCallStateCallback extends android.telephony.TelephonyCallback implements android.telephony.TelephonyCallback.CallStateListener {
        @Override
        public void onCallStateChanged(int state) {
            emitCallState(state);
        }
    }

    private void unregisterCallStateMonitor() {
        if (callStateListener == null) return;
        try {
            android.telephony.TelephonyManager tm = (android.telephony.TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
            if (tm != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    tm.unregisterTelephonyCallback((android.telephony.TelephonyCallback) callStateListener);
                } else {
                    tm.listen((android.telephony.PhoneStateListener) callStateListener, android.telephony.PhoneStateListener.LISTEN_NONE);
                }
            }
        } catch (Exception ignored) {}
        callStateListener = null;
        callMonitorRegistered = false;
    }

    private void emitCallState(int state) {
        try {
            String stateName = "IDLE";
            if (state == android.telephony.TelephonyManager.CALL_STATE_RINGING) {
                stateName = "RINGING";
            } else if (state == android.telephony.TelephonyManager.CALL_STATE_OFFHOOK) {
                stateName = "OFFHOOK";
            }
            JSObject data = new JSObject();
            data.put("state", stateName);
            data.put("timestamp", System.currentTimeMillis());
            notifyListeners("onCallStateChanged", data);
        } catch (Exception ignored) {}
    }

    public static void playAssistantChime() {
        new Thread(() -> {
            try {
                android.media.ToneGenerator tg = new android.media.ToneGenerator(android.media.AudioManager.STREAM_MUSIC, 70);
                tg.startTone(android.media.ToneGenerator.TONE_PROP_BEEP2, 150);
                Thread.sleep(170);
                tg.release();
            } catch (Exception ignored) {}
        }).start();
    }

    private void destroyCurrentRecognizer() {
        if (currentRecognizer != null) {
            try { currentRecognizer.stopListening(); } catch (Exception ignored) {}
            try { currentRecognizer.cancel(); } catch (Exception ignored) {}
            try { currentRecognizer.destroy(); } catch (Exception ignored) {}
            currentRecognizer = null;
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                if (recognitionTimeoutRunnable != null) {
                    recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
                    recognitionTimeoutRunnable = null;
                }
                destroyCurrentRecognizer();
                if (currentRecognitionCall != null) {
                    try { currentRecognitionCall.reject("App paused"); } catch (Exception ignored) {}
                    currentRecognitionCall = null;
                }
            });
        }
    }

    @Override
    public void handleOnDestroy() {
        // Release TTS to prevent resource leaks
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
            isTtsReady = false;
        }
        // Release any held speech call
        if (currentSpeechCall != null) {
            currentSpeechCall.resolve();
            currentSpeechCall = null;
        }
        if (recognitionTimeoutRunnable != null) {
            recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
            recognitionTimeoutRunnable = null;
        }
        if (currentRecognitionCall != null) {
            try { currentRecognitionCall.reject("Plugin destroyed"); } catch (Exception ignored) {}
            currentRecognitionCall = null;
        }
        if (currentRecognizer != null) {
            try { currentRecognizer.destroy(); } catch (Exception ignored) {}
            currentRecognizer = null;
        }
        // Release media player
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.release();
            } catch (Exception e) { /* ignore */ }
            mediaPlayer = null;
        }
        if (launcherAppsCallback != null) {
            try {
                android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) getContext().getSystemService(Context.LAUNCHER_APPS_SERVICE);
                if (la != null) {
                    la.unregisterCallback(launcherAppsCallback);
                }
            } catch (Exception ignored) {}
            launcherAppsCallback = null;
        }
        unregisterCallStateMonitor();
        networkExecutor.shutdown();
        vaultReadExecutor.shutdown();
        if (instance == this) instance = null;
        try { getContext().unregisterReceiver(screenOffReceiver); } catch (IllegalArgumentException ignored) {}
        super.handleOnDestroy();
    }

    public static LauncherPlugin getInstance() {
        return instance;
    }

    public void notifyPackageChange(String data) {
        try {
            invalidateAppsCache(getContext());
            JSObject obj = new JSObject(data);
            notifyListeners("onPackageChanged", obj);
        } catch (Exception e) {
            // Ignore parse errors
        }
    }

    @PluginMethod
    public void isAccessibilityServiceEnabled(PluginCall call) {
        boolean enabled = PermissionManager.getInstance(getContext()).isAccessibilityServiceEnabled();
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void isUsageStatsEnabled(PluginCall call) {
        boolean enabled = PermissionManager.getInstance(getContext()).isUsageStatsEnabled();
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void isOverlayPermissionGranted(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext());
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("enabled", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void getInstalledAppsCount(PluginCall call) {
        try {
            int count = 0;
            String selfPkg = getContext().getPackageName();
            android.os.UserManager um = (android.os.UserManager) getContext().getSystemService(Context.USER_SERVICE);
            android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) getContext().getSystemService(Context.LAUNCHER_APPS_SERVICE);
            if (um != null && la != null) {
                long primarySerial = getPrimaryUserSerial(getContext());
                Set<String> seenKeys = new HashSet<>();
                for (android.os.UserHandle profile : um.getUserProfiles()) {
                    long serial = um.getSerialNumberForUser(profile);
                    List<android.content.pm.LauncherActivityInfo> acts = la.getActivityList(null, profile);
                    if (acts != null) {
                        for (android.content.pm.LauncherActivityInfo info : acts) {
                            String pkg = info.getApplicationInfo().packageName;
                            if (selfPkg.equals(pkg)) continue;
                            seenKeys.add(AppProfileKey.buildKey(pkg, serial, primarySerial));
                        }
                    }
                }
                count = seenKeys.size();
            }
            if (count == 0) {
                android.content.pm.PackageManager pm = getContext().getPackageManager();
                android.content.Intent mainIntent = new android.content.Intent(android.content.Intent.ACTION_MAIN, null);
                mainIntent.addCategory(android.content.Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> list = pm.queryIntentActivities(mainIntent, 0);
                count = list != null ? list.size() : 0;
            }
            JSObject ret = new JSObject();
            ret.put("count", count);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to get app count", e);
        }
    }

    @PluginMethod
    public void performGlobalAction(PluginCall call) {
        String action = call.getString("action", "");
        IrisAccessibilityService a11y = IrisAccessibilityService.getInstance();
        if (a11y == null) {
            call.reject("Accessibility service not enabled");
            return;
        }

        switch (action) {
            case "GLOBAL_ACTION_BACK":
                a11y.performGlobalActionCompat(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK);
                break;
            case "GLOBAL_ACTION_HOME":
                a11y.performGlobalActionCompat(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
                break;
            case "GLOBAL_ACTION_RECENTS":
                a11y.performGlobalActionCompat(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS);
                break;
            case "GLOBAL_ACTION_TAKE_SCREENSHOT":
                a11y.takeScreenshotCompat();
                break;
            default:
                call.reject("Unknown action: " + action);
                return;
        }
        JSObject ret = new JSObject();
        ret.put("performed", true);
        call.resolve(ret);
    }

    public static void onNotificationPostedEvent(org.json.JSONObject posted) {
        if (instance != null && posted != null) {
            try {
                JSObject data = new JSObject(posted.toString());
                instance.notifyListeners("onNotificationPosted", data);
            } catch (Exception e) {
                Log.e(TAG, "Failed to emit onNotificationPosted", e);
            }
        }
    }

    public static void onNotificationChanged() {
        if (instance != null) {
            try {
                // Compute badge counts per package lightweightly
                IrisNotificationListenerService nls = IrisNotificationListenerService.getInstance();
                JSObject data = new JSObject();
                if (nls != null) {
                    org.json.JSONArray notifications = nls.getActiveNotificationsJson();
                    JSObject badgeCounts = new JSObject();
                    int totalUnread = 0;
                    for (int i = 0; i < notifications.length(); i++) {
                        org.json.JSONObject notif = notifications.getJSONObject(i);
                        String pkg = notif.optString("appKey", notif.optString("packageId", ""));
                        if (!pkg.isEmpty()) {
                            int current = badgeCounts.optInt(pkg, 0);
                            badgeCounts.put(pkg, current + 1);
                            totalUnread++;
                        }
                    }
                    data.put("badgeCounts", badgeCounts);
                    data.put("totalUnread", totalUnread);
                }
                instance.notifyListeners("onNotificationUpdated", data);
            } catch (Exception e) {
                instance.notifyListeners("onNotificationUpdated", new JSObject());
            }
        }
    }

    public static void onWindowChanged(String packageName) {
        if (instance != null) {
            try {
                JSObject data = new JSObject();
                data.put("packageName", packageName);
                instance.notifyListeners("onWindowChanged", data);
            } catch (Exception e) {
                android.util.Log.e("IrisLauncher", "Error notifying window change", e);
            }
        }
    }

    public static void onScreenshotCaptured(String base64) {
        if (instance != null) {
            try {
                JSObject data = new JSObject();
                data.put("screenshot", base64);
                instance.notifyListeners("onScreenshotCaptured", data);
            } catch (Exception e) {
                android.util.Log.e("IrisLauncher", "Error notifying screenshot", e);
            }
        }
    }

    public static void onHomeIntentReceived() {
        if (instance != null) {
            try {
                JSObject data = new JSObject();
                data.put("timestamp", System.currentTimeMillis());
                instance.notifyListeners("onHomePressed", data);
            } catch (Exception e) {
                android.util.Log.e("IrisLauncher", "Error notifying home intent", e);
            }
        }
    }

    private static volatile boolean pendingVoiceAssistTrigger = false;

    public static void onVoiceAssistTriggered() {
        if (instance != null && IrisFloatingCopilot.isScreenLocked(instance.getContext())) {
            pendingVoiceAssistTrigger = false;
            return;
        }
        playAssistantChime();
        if (instance != null) {
            try {
                JSObject data = new JSObject();
                data.put("timestamp", System.currentTimeMillis());
                instance.notifyListeners("onVoiceAssistTriggered", data);
                pendingVoiceAssistTrigger = false;
            } catch (Exception e) {
                pendingVoiceAssistTrigger = true;
            }
        } else {
            pendingVoiceAssistTrigger = true;
        }
    }

    @PluginMethod
    public void consumePendingVoiceAssist(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("triggered", pendingVoiceAssistTrigger);
        pendingVoiceAssistTrigger = false;
        call.resolve(ret);
    }

    @PluginMethod
    public void getAssistantAndHomeRoleStatus(PluginCall call) {
        boolean isDefaultHome = false;
        boolean isDefaultAssistant = false;
        String pkg = getContext().getPackageName();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                android.app.role.RoleManager rm = (android.app.role.RoleManager) getContext().getSystemService(Context.ROLE_SERVICE);
                if (rm != null) {
                    isDefaultHome = rm.isRoleHeld(android.app.role.RoleManager.ROLE_HOME);
                    isDefaultAssistant = rm.isRoleHeld(android.app.role.RoleManager.ROLE_ASSISTANT);
                }
            }
            if (!isDefaultHome) {
                Intent homeIntent = new Intent(Intent.ACTION_MAIN);
                homeIntent.addCategory(Intent.CATEGORY_HOME);
                ResolveInfo ri = getContext().getPackageManager().resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY);
                if (ri != null && ri.activityInfo != null && pkg.equals(ri.activityInfo.packageName)) {
                    isDefaultHome = true;
                }
            }
            if (!isDefaultAssistant) {
                String assistComponent = Settings.Secure.getString(getContext().getContentResolver(), "assistant");
                String voiceService = Settings.Secure.getString(getContext().getContentResolver(), "voice_interaction_service");
                if ((assistComponent != null && assistComponent.contains(pkg)) ||
                    (voiceService != null && voiceService.contains(pkg))) {
                    isDefaultAssistant = true;
                }
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("isDefaultHome", isDefaultHome);
        ret.put("isDefaultAssistant", isDefaultAssistant);
        call.resolve(ret);
    }

    private static volatile long vaultAuthTimestamp = 0;
    private static String currentVaultToken = null;
    private final java.util.concurrent.ExecutorService vaultReadExecutor = java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final long MAX_LOCKOUT_MS = 15 * 60 * 1000;
    private static final long VAULT_SESSION_TIMEOUT_MS = 15 * 60 * 1000;
    public static volatile boolean suppressNextStopVaultRevoke = false;

    private android.content.SharedPreferences getVaultLockPrefs() {
        return getContext().getSharedPreferences("iris_vault_lock", Context.MODE_PRIVATE);
    }

    private long getRemainingLockoutMs() {
        long remaining = getVaultLockPrefs().getLong("lockoutUntil", 0) - System.currentTimeMillis();
        return Math.max(0, Math.min(remaining, MAX_LOCKOUT_MS));
    }

    @PluginMethod
    public synchronized void getVaultLockout(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("remainingLockoutMs", getRemainingLockoutMs());
        call.resolve(ret);
    }

    public static boolean isVaultSessionActive() {
        return (System.currentTimeMillis() - vaultAuthTimestamp) <= VAULT_SESSION_TIMEOUT_MS && currentVaultToken != null;
    }

    @PluginMethod
    public synchronized void authorizeVaultSession(PluginCall call) {
        long remaining = getRemainingLockoutMs();
        if (remaining > 0) {
            call.reject("Vault locked out. Please wait " + (remaining / 1000) + "s.");
            return;
        }
        vaultAuthTimestamp = System.currentTimeMillis();
        currentVaultToken = java.util.UUID.randomUUID().toString();
        getVaultLockPrefs().edit().clear().apply();

        JSObject ret = new JSObject();
        ret.put("authorized", true);
        ret.put("token", currentVaultToken);
        ret.put("expiresInMs", VAULT_SESSION_TIMEOUT_MS);
        call.resolve(ret);
    }

    @PluginMethod
    public synchronized void recordFailedVaultAttempt(PluginCall call) {
        int failedAttempts = getVaultLockPrefs().getInt("failedAttempts", 0) + 1;
        long lockoutMs = 0;
        if (failedAttempts >= 5) {
            lockoutMs = Math.min(MAX_LOCKOUT_MS, 30000L << Math.min(failedAttempts - 5, 10));
        }
        getVaultLockPrefs().edit()
                .putInt("failedAttempts", failedAttempts)
                .putLong("lockoutUntil", System.currentTimeMillis() + lockoutMs)
                .commit();
        JSObject ret = new JSObject();
        ret.put("lockedOut", lockoutMs > 0);
        ret.put("failedAttempts", failedAttempts);
        ret.put("remainingLockoutMs", lockoutMs);
        call.resolve(ret);
    }

    public static synchronized void revokeVaultSessionStatic() {
        vaultAuthTimestamp = 0;
        currentVaultToken = null;
    }

    @PluginMethod
    public void revokeVaultSession(PluginCall call) {
        revokeVaultSessionStatic();
        JSObject ret = new JSObject();
        ret.put("revoked", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isVaultSessionActive(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("active", isVaultSessionActive());
        call.resolve(ret);
    }

    public static Set<String> getVaultPackages() {
        return vaultPackages;
    }

    @PluginMethod
    public void setVaultPackages(PluginCall call) {
        try {
            JSArray arr = call.getArray("packages", new JSArray());
            Set<String> packages = new HashSet<>();
            for (int i = 0; i < arr.length(); i++) {
                packages.add(arr.getString(i));
            }
            vaultPackages = packages;
            
            // Persist to SharedPreferences for IrisNotificationListenerService background operation
            try {
                android.content.SharedPreferences prefs = getContext().getSharedPreferences("iris_launcher_prefs", android.content.Context.MODE_PRIVATE);
                prefs.edit().putStringSet("locked_packages_set", new HashSet<>(packages)).commit();
            } catch (Exception e) {
                android.util.Log.e("IrisLauncher", "Error saving locked packages to prefs", e);
            }

            cancelAllVaultNotifications();
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to set vault packages", e);
        }
    }

    private void cancelAllVaultNotifications() {
        try {
            IrisNotificationListenerService listener = IrisNotificationListenerService.getInstance();
            if (listener != null) {
                listener.cancelAllVaultNotificationsNow();
            }
        } catch (Exception e) {
            android.util.Log.e("IrisLauncher", "Error cancelling vault notifications", e);
        }
    }

    private static final class DiscoveredProfileApp {
        final String appKey;
        final String rawPkg;
        final String rawLabel;
        final long userSerial;
        final boolean isClone;
        final long lastUpdateTime;

        DiscoveredProfileApp(String appKey, String rawPkg, String rawLabel, long userSerial, boolean isClone, long lastUpdateTime) {
            this.appKey = appKey;
            this.rawPkg = rawPkg;
            this.rawLabel = rawLabel;
            this.userSerial = userSerial;
            this.isClone = isClone;
            this.lastUpdateTime = lastUpdateTime;
        }
    }

    private long getApkSizeBytes(android.content.pm.ApplicationInfo appInfo) {
        if (appInfo == null) return 0;
        long total = appInfo.sourceDir != null ? new File(appInfo.sourceDir).length() : 0;
        if (appInfo.splitSourceDirs != null) {
            for (String split : appInfo.splitSourceDirs) total += new File(split).length();
        }
        return total;
    }

    private boolean isTransportActive(android.net.ConnectivityManager cm, int transport) {
        for (android.net.Network network : cm.getAllNetworks()) {
            android.net.NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            if (caps != null && caps.hasTransport(transport) && !caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN)) return true;
        }
        return false;
    }

    @PluginMethod
    public void getSignalLevel(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (isTransportActive(cm, android.net.NetworkCapabilities.TRANSPORT_WIFI)) {
                ret.put("type", "WI-FI");
                android.net.wifi.WifiManager wifi = (android.net.wifi.WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                int rssi = wifi.getConnectionInfo().getRssi();
                if (rssi > -127 && rssi < 0) ret.put("level", android.net.wifi.WifiManager.calculateSignalLevel(rssi, 5));
            } else if (isTransportActive(cm, android.net.NetworkCapabilities.TRANSPORT_CELLULAR)) {
                ret.put("type", "MOBILE");
                if (Build.VERSION.SDK_INT >= 28) {
                    android.telephony.TelephonyManager tm = (android.telephony.TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
                    android.telephony.SignalStrength strength = tm != null ? tm.getSignalStrength() : null;
                    if (strength != null) ret.put("level", strength.getLevel());
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Signal level unavailable", e);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        new Thread(() -> {
            try {
                Context ctx = getContext();
                PackageManager pm = ctx.getPackageManager();
                String selfPackage = ctx.getPackageName();
                long primarySerial = getPrimaryUserSerial(ctx);
                android.os.UserHandle myUser = android.os.Process.myUserHandle();

                java.util.List<DiscoveredProfileApp> discovered = new java.util.ArrayList<>();
                Set<String> seenAppKeys = new HashSet<>();
                Set<String> primaryPkgAndLabels = new HashSet<>();

                android.os.UserManager um = (android.os.UserManager) ctx.getSystemService(Context.USER_SERVICE);
                android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) ctx.getSystemService(Context.LAUNCHER_APPS_SERVICE);

                if (um != null && la != null) {
                    java.util.List<android.os.UserHandle> profiles = new java.util.ArrayList<>(um.getUserProfiles());
                    java.util.Collections.sort(profiles, (a, b) -> {
                        boolean aPrimary = myUser.equals(a);
                        boolean bPrimary = myUser.equals(b);
                        if (aPrimary == bPrimary) return 0;
                        return aPrimary ? -1 : 1;
                    });
                    for (android.os.UserHandle profile : profiles) {
                        long serial = um.getSerialNumberForUser(profile);
                        boolean isClone = !myUser.equals(profile);
                        List<android.content.pm.LauncherActivityInfo> activityList = null;
                        try {
                            activityList = la.getActivityList(null, profile);
                        } catch (Exception ignored) {}
                        if (activityList == null) continue;
                        for (android.content.pm.LauncherActivityInfo info : activityList) {
                            String rawPkg = info.getApplicationInfo().packageName;
                            if (selfPackage.equals(rawPkg)) continue;
                            String appKey = AppProfileKey.buildKey(rawPkg, serial, primarySerial);
                            if (!seenAppKeys.add(appKey)) continue;
                            CharSequence cs = info.getLabel();
                            String rawLabel = cs != null ? cs.toString().trim() : rawPkg;
                            if (!isClone) {
                                primaryPkgAndLabels.add(rawPkg + ":" + rawLabel);
                            }
                            long updateTime = 0L;
                            try {
                                updateTime = info.getFirstInstallTime();
                                android.content.pm.PackageInfo pi = pm.getPackageInfo(rawPkg, 0);
                                if (pi != null && pi.lastUpdateTime > 0) {
                                    updateTime = pi.lastUpdateTime;
                                }
                            } catch (Exception ignored) {}
                            discovered.add(new DiscoveredProfileApp(appKey, rawPkg, rawLabel, serial, isClone, updateTime));
                        }
                    }
                }

                if (discovered.isEmpty()) {
                    Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> resolvedInfos = pm.queryIntentActivities(mainIntent, 0);
                    for (ResolveInfo info : resolvedInfos) {
                        String rawPkg = info.activityInfo.packageName;
                        if (selfPackage.equals(rawPkg)) continue;
                        if (!seenAppKeys.add(rawPkg)) continue;
                        String rawLabel = info.loadLabel(pm).toString().trim();
                        primaryPkgAndLabels.add(rawPkg + ":" + rawLabel);
                        long updateTime = 0L;
                        try {
                            updateTime = pm.getPackageInfo(rawPkg, 0).lastUpdateTime;
                        } catch (Exception ignored) {}
                        discovered.add(new DiscoveredProfileApp(rawPkg, rawPkg, rawLabel, primarySerial, false, updateTime));
                    }
                }

                StringBuilder signatureBuilder = new StringBuilder("v4|");
                for (DiscoveredProfileApp item : discovered) {
                    signatureBuilder.append(item.appKey).append("_").append(item.lastUpdateTime).append("|");
                }
                String currentSignature = signatureBuilder.toString();

                java.io.File cacheFile = new java.io.File(ctx.getFilesDir(), "iris_apps_cache_v3.json");
                java.io.File sigFile = new java.io.File(ctx.getFilesDir(), "iris_apps_cache_v3.sig");

                boolean useCache = false;
                if (cacheFile.exists() && sigFile.exists()) {
                    try (java.io.FileInputStream fis = new java.io.FileInputStream(sigFile)) {
                        byte[] sigBytes = new byte[(int) sigFile.length()];
                        int read = fis.read(sigBytes);
                        if (read > 0) {
                            String cachedSignature = new String(sigBytes, 0, read, "UTF-8");
                            if (currentSignature.equals(cachedSignature)) {
                                useCache = true;
                            }
                        }
                    } catch (Exception ignored) {}
                }

                if (useCache) {
                    try (java.io.FileInputStream fis = new java.io.FileInputStream(cacheFile)) {
                        byte[] cacheBytes = new byte[(int) cacheFile.length()];
                        int read = fis.read(cacheBytes);
                        if (read > 0) {
                            String cachedJson = new String(cacheBytes, 0, read, "UTF-8");
                            JSObject result = new JSObject(cachedJson);
                            call.resolve(result);
                            return;
                        }
                    } catch (Exception ignored) {}
                }

                JSArray appsArray = new JSArray();
                for (DiscoveredProfileApp item : discovered) {
                    String packageId = item.appKey;
                    String rawPkg = item.rawPkg;
                    String label = AppProfileKey.disambiguateLabel(item.rawLabel, item.isClone, primaryPkgAndLabels, rawPkg);

                    JSObject appObj = new JSObject();
                    appObj.put("label", label);
                    appObj.put("packageId", packageId);
                    appObj.put("rawPackageId", rawPkg);
                    appObj.put("userSerial", item.userSerial);
                    appObj.put("isClone", item.isClone);

                    byte[] iconBytes = getOrCreateAppIconBytes(ctx, packageId);
                    if (iconBytes != null && iconBytes.length > 0) {
                        appObj.put("icon", "https://localhost/__iris_icon__/" + packageId);
                    } else {
                        String icon = "apps";
                        String pkg = rawPkg.toLowerCase();
                        if (pkg.contains("youtube") || pkg.contains("video") || pkg.contains("player") || pkg.contains("netflix")) {
                            icon = "play_circle";
                        } else if (pkg.contains("spotify") || pkg.contains("music") || pkg.contains("audio") || pkg.contains("sound")) {
                            icon = "music_note";
                        } else if (pkg.contains("chrome") || pkg.contains("browser") || pkg.contains("firefox") || pkg.contains("opera") || pkg.contains("safari")) {
                            icon = "globe";
                        } else if (pkg.contains("chat") || pkg.contains("talk") || pkg.contains("whatsapp") || pkg.contains("messenger") || pkg.contains("telegram") || pkg.contains("slack") || pkg.contains("discord")) {
                            icon = "chat";
                        } else if (pkg.contains("mail") || pkg.contains("gmail") || pkg.contains("outlook") || pkg.contains("yahoo")) {
                            icon = "mail";
                        } else if (pkg.contains("camera")) {
                            icon = "photo_camera";
                        } else if (pkg.contains("gallery") || pkg.contains("photos") || pkg.contains("image")) {
                            icon = "image";
                        } else if (pkg.contains("map") || pkg.contains("gps") || pkg.contains("navigation") || pkg.contains("earth")) {
                            icon = "map";
                        } else if (pkg.contains("setting") || pkg.contains("config") || pkg.contains("admin")) {
                            icon = "settings";
                        } else if (pkg.contains("phone") || pkg.contains("dialer") || pkg.contains("call")) {
                            icon = "call";
                        } else if (pkg.contains("contact")) {
                            icon = "contacts";
                        } else if (pkg.contains("calendar")) {
                            icon = "calendar_month";
                        } else if (pkg.contains("clock") || pkg.contains("alarm") || pkg.contains("time")) {
                            icon = "alarm";
                        } else if (pkg.contains("file") || pkg.contains("explorer") || pkg.contains("manager") || pkg.contains("files") || pkg.contains("documents")) {
                            icon = "folder";
                        } else if (pkg.contains("terminal") || pkg.contains("console") || pkg.contains("termux") || pkg.contains("shell")) {
                            icon = "terminal";
                        } else if (pkg.contains("store") || pkg.contains("market") || pkg.contains("vending") || pkg.contains("play")) {
                            icon = "shopping_bag";
                        } else if (pkg.contains("game") || pkg.contains("playgames") || pkg.contains("xbox") || pkg.contains("steam")) {
                            icon = "sports_esports";
                        }
                        appObj.put("icon", icon);
                    }

                    String category = "SYSTEM";
                    if (rawPkg.contains("media") || rawPkg.contains("music") || rawPkg.contains("spotify") || rawPkg.contains("youtube") || rawPkg.contains("player") || rawPkg.contains("netflix") || rawPkg.contains("camera") || rawPkg.contains("photos")) {
                        category = "MEDIA";
                    } else if (rawPkg.contains("chat") || rawPkg.contains("talk") || rawPkg.contains("whatsapp") || rawPkg.contains("messenger") || rawPkg.contains("tele") || rawPkg.contains("mail") || rawPkg.contains("discord") || rawPkg.contains("phone")) {
                        category = "COMMUNICATION";
                    } else if (rawPkg.contains("tool") || rawPkg.contains("dev") || rawPkg.contains("term") || rawPkg.contains("git") || rawPkg.contains("code") || rawPkg.contains("file") || rawPkg.contains("settings")) {
                        category = "DEVTOOLS";
                    }
                    appObj.put("category", category);

                    try {
                        android.content.pm.PackageInfo pkgInfo = pm.getPackageInfo(rawPkg, 0);
                        if (pkgInfo.versionName != null) appObj.put("version", pkgInfo.versionName);
                        long apkBytes = getApkSizeBytes(pkgInfo.applicationInfo);
                        if (apkBytes > 0) {
                            appObj.put("size", String.format(java.util.Locale.US, "%.1f MB", apkBytes / 1048576.0));
                        }
                    } catch (PackageManager.NameNotFoundException ignored) {}

                    appsArray.put(appObj);
                }

                JSObject result = new JSObject();
                result.put("apps", appsArray);

                try {
                    try (java.io.FileOutputStream fosCache = new java.io.FileOutputStream(cacheFile)) {
                        fosCache.write(result.toString().getBytes("UTF-8"));
                    }
                    try (java.io.FileOutputStream fosSig = new java.io.FileOutputStream(sigFile)) {
                        fosSig.write(currentSignature.getBytes("UTF-8"));
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }

                call.resolve(result);
            } catch (Exception ex) {
                ex.printStackTrace();
                call.reject("Failed to get apps: " + ex.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String packageId = call.getString("packageId");
        if (packageId == null) {
            call.reject("Missing packageId parameter");
            return;
        }

        try {
            Context ctx = getContext();
            AppProfileKey.Parsed parsed = parseTargetApp(ctx, packageId);
            android.os.UserHandle targetUser = resolveTargetUserHandle(ctx, parsed);

            int x = call.getInt("x", -1);
            int y = call.getInt("y", -1);
            int width = call.getInt("width", 0);
            int height = call.getInt("height", 0);

            android.graphics.Rect sourceBounds = null;
            android.os.Bundle optsBundle = null;
            if (width > 0 && height > 0 && getBridge() != null && getBridge().getWebView() != null) {
                try {
                    android.view.View webView = getBridge().getWebView();
                    float density = ctx.getResources().getDisplayMetrics().density;
                    int px = Math.max(0, Math.round(x * density));
                    int py = Math.max(0, Math.round(y * density));
                    int pw = Math.max(1, Math.round(width * density));
                    int ph = Math.max(1, Math.round(height * density));
                    sourceBounds = new android.graphics.Rect(px, py, px + pw, py + ph);
                    android.app.ActivityOptions opts = android.app.ActivityOptions.makeScaleUpAnimation(webView, px, py, pw, ph);
                    optsBundle = opts.toBundle();
                } catch (Exception ignored) {}
            }

            android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) ctx.getSystemService(Context.LAUNCHER_APPS_SERVICE);
            if (la != null) {
                List<android.content.pm.LauncherActivityInfo> acts = la.getActivityList(parsed.rawPackageName, targetUser);
                if (acts != null && !acts.isEmpty()) {
                    la.startMainActivity(acts.get(0).getComponentName(), targetUser, sourceBounds, optsBundle);
                    call.resolve();
                    return;
                }
            }

            if (parsed.isClone) {
                call.reject("Cloned app profile unavailable for: " + packageId);
                return;
            }

            PackageManager pm = ctx.getPackageManager();
            Intent intent = pm.getLaunchIntentForPackage(parsed.rawPackageName);
            if (intent != null) {
                if (optsBundle != null && getActivity() != null) {
                    try {
                        getActivity().startActivity(intent, optsBundle);
                        call.resolve();
                        return;
                    } catch (Exception ignored) {}
                }
                if (getActivity() != null) {
                    getActivity().startActivity(intent);
                } else {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                }
                call.resolve();
            } else {
                call.reject("Failed to locate launch intent for package: " + packageId);
            }
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to launch app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getAppShortcuts(PluginCall call) {
        String packageId = call.getString("packageId", "");
        Context ctx = getContext();
        networkExecutor.execute(() -> {
            JSArray list = new JSArray();
            try {
                android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) ctx.getSystemService(Context.LAUNCHER_APPS_SERVICE);
                if (!packageId.isEmpty() && la != null && la.hasShortcutHostPermission()) {
                    AppProfileKey.Parsed parsed = parseTargetApp(ctx, packageId);
                    android.content.pm.LauncherApps.ShortcutQuery query = new android.content.pm.LauncherApps.ShortcutQuery();
                    query.setPackage(parsed.rawPackageName);
                    query.setQueryFlags(android.content.pm.LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST
                            | android.content.pm.LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC);
                    List<android.content.pm.ShortcutInfo> found = la.getShortcuts(query, resolveTargetUserHandle(ctx, parsed));
                    if (found != null) {
                        List<android.content.pm.ShortcutInfo> sorted = new java.util.ArrayList<>(found);
                        sorted.sort((a, b) -> a.isDeclaredInManifest() != b.isDeclaredInManifest()
                                ? (a.isDeclaredInManifest() ? -1 : 1)
                                : Integer.compare(a.getRank(), b.getRank()));
                        int density = ctx.getResources().getDisplayMetrics().densityDpi;
                        for (android.content.pm.ShortcutInfo info : sorted) {
                            if (!info.isEnabled()) continue;
                            CharSequence label = info.getLongLabel();
                            if (label == null || label.length() == 0 || label.length() > 32) label = info.getShortLabel();
                            if (label == null || label.length() == 0) continue;
                            JSObject item = new JSObject();
                            item.put("id", info.getId());
                            item.put("label", label.toString());
                            item.put("icon", drawableToBase64(la.getShortcutIconDrawable(info, density)));
                            list.put(item);
                            if (list.length() >= 5) break;
                        }
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "App shortcuts unavailable: " + e.getMessage());
            }
            JSObject ret = new JSObject();
            ret.put("shortcuts", list);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void launchAppShortcut(PluginCall call) {
        String packageId = call.getString("packageId", "");
        String shortcutId = call.getString("shortcutId", "");
        try {
            Context ctx = getContext();
            AppProfileKey.Parsed parsed = parseTargetApp(ctx, packageId);
            android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) ctx.getSystemService(Context.LAUNCHER_APPS_SERVICE);
            la.startShortcut(parsed.rawPackageName, shortcutId, null, null, resolveTargetUserHandle(ctx, parsed));
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open shortcut: " + e.getMessage());
        }
    }

    @PluginMethod
    public void uninstallApp(PluginCall call) {
        String packageId = call.getString("packageId");
        if (packageId == null) {
            call.reject("Missing packageId parameter");
            return;
        }

        try {
            Context ctx = getContext();
            AppProfileKey.Parsed parsed = parseTargetApp(ctx, packageId);
            android.os.UserHandle targetUser = resolveTargetUserHandle(ctx, parsed);
            Intent intent = new Intent(Intent.ACTION_DELETE);
            intent.setData(Uri.parse("package:" + parsed.rawPackageName));
            if (parsed.isClone) {
                intent.putExtra(Intent.EXTRA_USER, targetUser);
            }
            if (getActivity() != null) {
                getActivity().startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to trigger uninstall: " + e.getMessage());
        }
    }

    private void openAppDetailsInternal(String packageId, PluginCall call) {
        if (packageId == null || packageId.isEmpty()) {
            call.reject("Missing packageId parameter");
            return;
        }
        try {
            Context ctx = getContext();
            AppProfileKey.Parsed parsed = parseTargetApp(ctx, packageId);
            android.os.UserHandle targetUser = resolveTargetUserHandle(ctx, parsed);
            if (parsed.isClone) {
                android.content.pm.LauncherApps la = (android.content.pm.LauncherApps) ctx.getSystemService(Context.LAUNCHER_APPS_SERVICE);
                if (la != null) {
                    List<android.content.pm.LauncherActivityInfo> acts = la.getActivityList(parsed.rawPackageName, targetUser);
                    if (acts != null && !acts.isEmpty()) {
                        la.startAppDetailsActivity(acts.get(0).getComponentName(), targetUser, null, null);
                        call.resolve();
                        return;
                    }
                }
            }
            Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + parsed.rawPackageName));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to open app settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openAppDetailsInternal(call.getString("packageId"), call);
    }

    @PluginMethod
    public void requestDefaultLauncher(PluginCall call) {
        try {
            Intent intent = new Intent(android.provider.Settings.ACTION_HOME_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("alreadyDefault", false);
            call.resolve(ret);
        } catch (Exception e) {
            // Fallback if ACTION_HOME_SETTINGS is not available
            Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("alreadyDefault", false);
                call.resolve(ret);
            } catch (Exception e2) {
                call.reject("Failed to open default settings");
            }
        }
    }

    @PluginMethod
    public void setFullscreen(PluginCall call) {
        boolean enable = call.getBoolean("enable", false);
        getBridge().getActivity().runOnUiThread(new Runnable() {
            @Override
            public void run() {
                android.view.Window window = getBridge().getActivity().getWindow();
                if (enable) {
                    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN);
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                        try {
                            java.lang.reflect.Method getInsetsControllerMethod = window.getClass().getMethod("getInsetsController");
                            Object controller = getInsetsControllerMethod.invoke(window);
                            if (controller != null) {
                                java.lang.reflect.Method hideMethod = controller.getClass().getMethod("hide", int.class);
                                hideMethod.invoke(controller, 7); // 7 = WindowInsets.Type.systemBars()
                                
                                java.lang.reflect.Method setSystemBarsBehaviorMethod = controller.getClass().getMethod("setSystemBarsBehavior", int.class);
                                setSystemBarsBehaviorMethod.invoke(controller, 2); // 2 = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                            }
                        } catch (Exception e) {
                            e.printStackTrace();
                        }
                    }
                } else {
                    window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN);
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                        try {
                            java.lang.reflect.Method getInsetsControllerMethod = window.getClass().getMethod("getInsetsController");
                            Object controller = getInsetsControllerMethod.invoke(window);
                            if (controller != null) {
                                java.lang.reflect.Method showMethod = controller.getClass().getMethod("show", int.class);
                                showMethod.invoke(controller, 7); // 7 = WindowInsets.Type.systemBars()
                            }
                        } catch (Exception e) {
                            e.printStackTrace();
                        }
                    }
                }
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void toggleFlashlight(PluginCall call) {
        try {
            android.hardware.camera2.CameraManager camManager = (android.hardware.camera2.CameraManager) getContext().getSystemService(android.content.Context.CAMERA_SERVICE);
            if (camManager != null) {
                String cameraId = camManager.getCameraIdList()[0];
                flashlightOn = !flashlightOn;
                camManager.setTorchMode(cameraId, flashlightOn);
                JSObject ret = new JSObject();
                ret.put("status", flashlightOn);
                call.resolve(ret);
                return;
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        call.reject("Flashlight control failed");
    }

    @PluginMethod
    public void setFlashlight(PluginCall call) {
        boolean enable = call.getBoolean("enable", true);
        try {
            android.hardware.camera2.CameraManager camManager = (android.hardware.camera2.CameraManager) getContext().getSystemService(android.content.Context.CAMERA_SERVICE);
            if (camManager != null) {
                String cameraId = camManager.getCameraIdList()[0];
                flashlightOn = enable;
                camManager.setTorchMode(cameraId, enable);
                JSObject ret = new JSObject();
                ret.put("status", flashlightOn);
                call.resolve(ret);
                return;
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        call.reject("Flashlight control failed");
    }

    private boolean tryStartComponent(String pkg, String cls) {
        try {
            Intent i = new Intent();
            i.setClassName(pkg, cls);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean tryStartAction(String action) {
        try {
            Intent i = new Intent(action);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void openSystemSettings(PluginCall call) {
        String setting = call.getString("setting", call.getString("type", "wifi")).toLowerCase().trim();
        String brand = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase();
        try {
            if ("wifi_panel".equals(setting) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                if (tryStartAction("android.settings.panel.action.INTERNET_CONNECTIVITY")) {
                    call.resolve();
                    return;
                }
            }
            if ("volume_panel".equals(setting) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                if (tryStartAction("android.settings.panel.action.VOLUME")) {
                    call.resolve();
                    return;
                }
            }
            if ("nfc".equals(setting)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && tryStartAction("android.settings.panel.action.NFC")) {
                    call.resolve();
                    return;
                }
                if (tryStartAction(android.provider.Settings.ACTION_NFC_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }
            if ("hotspot".equals(setting) || "tethering".equals(setting)) {
                if (tryStartComponent("com.android.settings", "com.android.settings.TetherSettings")
                        || tryStartComponent("com.android.settings", "com.android.settings.Settings$TetherSettingsActivity")
                        || tryStartAction("android.settings.TETHER_SETTINGS")
                        || tryStartAction(android.provider.Settings.ACTION_WIRELESS_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }
            if ("autostart".equals(setting) || "background_apps".equals(setting)) {
                if (brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco")) {
                    if (tryStartComponent("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")) {
                        call.resolve();
                        return;
                    }
                } else if (brand.contains("samsung")) {
                    if (tryStartComponent("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")
                            || tryStartComponent("com.samsung.android.sm", "com.samsung.android.sm.ui.battery.BatteryActivity")) {
                        call.resolve();
                        return;
                    }
                } else if (brand.contains("oneplus") || brand.contains("oppo") || brand.contains("realme")) {
                    if (tryStartComponent("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")
                            || tryStartComponent("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity")) {
                        call.resolve();
                        return;
                    }
                } else if (brand.contains("vivo") || brand.contains("iqoo")) {
                    if (tryStartComponent("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")) {
                        call.resolve();
                        return;
                    }
                }
                if (tryStartAction(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }
            if ("data_usage".equals(setting)) {
                if (tryStartAction("android.settings.DATA_USAGE_SETTINGS")
                        || tryStartAction(android.provider.Settings.ACTION_WIRELESS_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }
            if ("connected_devices".equals(setting) || "cast".equals(setting)) {
                if (tryStartAction(android.provider.Settings.ACTION_CAST_SETTINGS)
                        || tryStartAction(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }
            if ("refresh_rate".equals(setting) || "eye_comfort".equals(setting) || "dark_mode".equals(setting)) {
                if (tryStartAction(android.provider.Settings.ACTION_DISPLAY_SETTINGS)) {
                    call.resolve();
                    return;
                }
            }

            Intent intent;
            switch (setting) {
                case "wifi":
                    intent = new Intent(android.provider.Settings.ACTION_WIFI_SETTINGS);
                    break;
                case "bluetooth":
                    intent = new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS);
                    break;
                case "airplane":
                    intent = new Intent(android.provider.Settings.ACTION_AIRPLANE_MODE_SETTINGS);
                    break;
                case "sound":
                    intent = new Intent(android.provider.Settings.ACTION_SOUND_SETTINGS);
                    break;
                case "display":
                    intent = new Intent(android.provider.Settings.ACTION_DISPLAY_SETTINGS);
                    break;
                case "battery":
                case "battery_saver":
                    intent = new Intent(android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS);
                    break;
                case "storage":
                    intent = new Intent(android.provider.Settings.ACTION_INTERNAL_STORAGE_SETTINGS);
                    break;
                case "apps":
                    intent = new Intent(android.provider.Settings.ACTION_APPLICATION_SETTINGS);
                    break;
                case "location":
                    intent = new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                    break;
                case "security":
                    intent = new Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS);
                    break;
                case "developer":
                    intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
                    break;
                case "accessibility":
                    intent = new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS);
                    break;
                case "voice_input":
                case "assistant":
                    intent = new Intent(android.provider.Settings.ACTION_VOICE_INPUT_SETTINGS);
                    break;
                case "notifications":
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        intent = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        intent.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                    } else {
                        intent = new Intent(android.provider.Settings.ACTION_SETTINGS);
                    }
                    break;
                case "app":
                    String pkg = call.getString("package", getContext().getPackageName());
                    intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + pkg));
                    break;
                default:
                    intent = new Intent(android.provider.Settings.ACTION_SETTINGS);
                    break;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(android.provider.Settings.ACTION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve();
            } catch (Exception e2) {
                call.reject("Failed to open settings: " + e.getMessage());
            }
        }
    }

    @PluginMethod
    public void getRingerMode(PluginCall call) {
        try {
            android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
            JSObject ret = new JSObject();
            if (audioManager != null) {
                int ringer = audioManager.getRingerMode();
                String mode = ringer == android.media.AudioManager.RINGER_MODE_SILENT
                        ? "silent"
                        : ringer == android.media.AudioManager.RINGER_MODE_VIBRATE ? "vibrate" : "normal";
                ret.put("mode", mode);
            } else {
                ret.put("mode", "normal");
            }
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to get ringer mode: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cycleRingerMode(PluginCall call) {
        try {
            android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
            JSObject ret = new JSObject();
            if (audioManager != null) {
                int ringer = audioManager.getRingerMode();
                String nextMode;
                if (ringer == android.media.AudioManager.RINGER_MODE_NORMAL) {
                    audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_VIBRATE);
                    nextMode = "vibrate";
                } else if (ringer == android.media.AudioManager.RINGER_MODE_VIBRATE) {
                    try {
                        audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_SILENT);
                        nextMode = "silent";
                    } catch (SecurityException se) {
                        audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_NORMAL);
                        nextMode = "normal";
                    }
                } else {
                    audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_NORMAL);
                    nextMode = "normal";
                }
                ret.put("mode", nextMode);
            } else {
                ret.put("mode", "normal");
            }
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to cycle ringer mode: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getScreenTimeStats(PluginCall call) {
        new Thread(() -> {
            JSObject ret = new JSObject();
            try {
                boolean enabled = PermissionManager.getInstance(getContext()).isUsageStatsEnabled();
                ret.put("granted", enabled);
                if (!enabled) {
                    ret.put("totalScreenTimeMs", 0);
                    ret.put("apps", new JSArray());
                    call.resolve(ret);
                    return;
                }

                android.app.usage.UsageStatsManager usm = (android.app.usage.UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
                if (usm == null) {
                    ret.put("totalScreenTimeMs", 0);
                    ret.put("apps", new JSArray());
                    call.resolve(ret);
                    return;
                }

                java.util.Calendar cal = java.util.Calendar.getInstance();
                long now = System.currentTimeMillis();
                cal.set(java.util.Calendar.HOUR_OF_DAY, 0);
                cal.set(java.util.Calendar.MINUTE, 0);
                cal.set(java.util.Calendar.SECOND, 0);
                cal.set(java.util.Calendar.MILLISECOND, 0);
                long startOfDay = cal.getTimeInMillis();

                java.util.Map<String, android.app.usage.UsageStats> statsMap = usm.queryAndAggregateUsageStats(startOfDay, now);
                if (statsMap == null || statsMap.isEmpty()) {
                    statsMap = usm.queryAndAggregateUsageStats(now - 24 * 60 * 60 * 1000L, now);
                }

                PackageManager pm = getContext().getPackageManager();
                String selfPkg = getContext().getPackageName();
                java.util.List<org.json.JSONObject> entries = new java.util.ArrayList<>();
                long totalMs = 0L;

                if (statsMap != null) {
                    for (java.util.Map.Entry<String, android.app.usage.UsageStats> entry : statsMap.entrySet()) {
                        String pkg = entry.getKey();
                        android.app.usage.UsageStats us = entry.getValue();
                        if (pkg == null || us == null) continue;
                        if (pkg.equals(selfPkg) || pkg.equals("com.android.systemui") || pkg.equals("android")) continue;
                        long fgMs = us.getTotalTimeInForeground();
                        if (fgMs < 60000L) continue;
                        if (pm.getLaunchIntentForPackage(pkg) == null) continue;

                        String label = pkg;
                        try {
                            android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                            CharSequence cs = pm.getApplicationLabel(ai);
                            if (cs != null) label = cs.toString();
                        } catch (Exception ignored) {}

                        totalMs += fgMs;
                        org.json.JSONObject item = new org.json.JSONObject();
                        item.put("packageId", pkg);
                        item.put("label", label);
                        item.put("usageMs", fgMs);
                        item.put("minutes", Math.round(fgMs / 60000f));
                        item.put("icon", "https://localhost/__iris_icon__/" + pkg);
                        entries.add(item);
                    }
                }

                java.util.Collections.sort(entries, (a, b) -> Long.compare(b.optLong("usageMs", 0L), a.optLong("usageMs", 0L)));

                JSArray topApps = new JSArray();
                long safeTotal = Math.max(1L, totalMs);
                for (int i = 0; i < Math.min(6, entries.size()); i++) {
                    org.json.JSONObject obj = entries.get(i);
                    int pct = (int) Math.min(100L, Math.round((obj.optLong("usageMs", 0L) * 100.0) / safeTotal));
                    JSObject jsItem = new JSObject(obj.toString());
                    jsItem.put("percentage", pct);
                    topApps.put(jsItem);
                }

                ret.put("totalScreenTimeMs", totalMs);
                ret.put("apps", topApps);
                call.resolve(ret);
            } catch (Exception e) {
                Log.e(TAG, "Error fetching screen time stats", e);
                ret.put("granted", false);
                ret.put("totalScreenTimeMs", 0);
                ret.put("apps", new JSArray());
                call.resolve(ret);
            }
        }).start();
    }

    @PluginMethod
    public void setSoundMode(PluginCall call) {
        String mode = call.getString("mode", "normal");
        try {
            android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
            if (audioManager != null) {
                switch (mode) {
                    case "mute":
                        audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_SILENT);
                        break;
                    case "vibrate":
                        audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_VIBRATE);
                        break;
                    case "normal":
                        audioManager.setRingerMode(android.media.AudioManager.RINGER_MODE_NORMAL);
                        break;
                }
                call.resolve();
            } else {
                call.reject("AudioManager not available");
            }
        } catch (Exception e) {
            call.reject("Failed to set sound mode: " + e.getMessage());
        }
    }

    @PluginMethod
    public void makeCall(PluginCall call) {
        String phoneNumber = call.getString("number");
        Boolean speaker = call.getBoolean("speaker", false);
        if (phoneNumber == null) {
            call.reject("Missing number parameter");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_DIAL);
            intent.setData(Uri.parse("tel:" + phoneNumber));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);

            if (speaker) {
                // Speakerphone requires a short delay for the telecom service to open the audio route
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    try {
                        android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
                        if (audioManager != null) {
                            audioManager.setMode(android.media.AudioManager.MODE_IN_CALL);
                            audioManager.setSpeakerphoneOn(true);
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                }, 1500);
            }
            call.resolve();
        } catch (SecurityException e) {
            call.reject("Missing CALL_PHONE permission");
        } catch (Exception e) {
            call.reject("Failed to make call: " + e.getMessage());
        }
    }

    @PluginMethod
    public void dialNumber(PluginCall call) {
        String phoneNumber = call.getString("number");
        if (phoneNumber == null) {
            call.reject("Missing number parameter");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL);
            intent.setData(Uri.parse("tel:" + phoneNumber));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open dialer: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        Integer hour = call.getInt("hour");
        Integer minutes = call.getInt("minutes");
        String message = call.getString("message", "IRIS AI Assistant");

        if (hour == null || minutes == null) {
            call.reject("Missing hour or minutes parameter");
            return;
        }

        Intent intent = new Intent(android.provider.AlarmClock.ACTION_SET_ALARM)
            .putExtra(android.provider.AlarmClock.EXTRA_HOUR, hour)
            .putExtra(android.provider.AlarmClock.EXTRA_MINUTES, minutes)
            .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, message)
            .putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI, false);

        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No clock app could set the alarm: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setTimer(PluginCall call) {
        Integer lengthSeconds = call.getInt("seconds");
        String message = call.getString("message", "IRIS Timer");
        if (lengthSeconds == null) {
            call.reject("Missing seconds parameter");
            return;
        }
        try {
            Intent intent = new Intent(android.provider.AlarmClock.ACTION_SET_TIMER)
                .putExtra(android.provider.AlarmClock.EXTRA_LENGTH, lengthSeconds)
                .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, message)
                .putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI, false);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot open timer app");
        }
    }

    @PluginMethod
    public void openAppInfo(PluginCall call) {
        openAppDetailsInternal(call.getString("packageId"), call);
    }

    @PluginMethod
    public void optimizeMemory(PluginCall call) {
        new Thread(() -> {
            try {
                android.app.ActivityManager am = (android.app.ActivityManager) getContext().getSystemService(android.content.Context.ACTIVITY_SERVICE);
                long beforeAvail = 0L;
                int killedCount = 0;
                if (am != null) {
                    android.app.ActivityManager.MemoryInfo miBefore = new android.app.ActivityManager.MemoryInfo();
                    am.getMemoryInfo(miBefore);
                    beforeAvail = miBefore.availMem;

                    android.content.pm.PackageManager pm = getContext().getPackageManager();
                    Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> resolvedInfos = pm.queryIntentActivities(mainIntent, 0);
                    String selfPkg = getContext().getPackageName();
                    for (ResolveInfo info : resolvedInfos) {
                        String pkg = info.activityInfo.packageName;
                        if (pkg != null && !pkg.equals(selfPkg)) {
                            try {
                                am.killBackgroundProcesses(pkg);
                                killedCount++;
                            } catch (Exception ignored) {}
                        }
                    }
                }
                trimMemoryCaches();
                Runtime.getRuntime().gc();
                System.runFinalization();
                try {
                    Thread.sleep(150);
                } catch (InterruptedException ignored) {}

                long freedMb = 0L;
                if (am != null) {
                    android.app.ActivityManager.MemoryInfo miAfter = new android.app.ActivityManager.MemoryInfo();
                    am.getMemoryInfo(miAfter);
                    long diff = miAfter.availMem - beforeAvail;
                    freedMb = diff > 0 ? Math.round(diff / (1024.0 * 1024.0)) : 0L;
                }
                JSObject ret = new JSObject();
                ret.put("freedMb", freedMb);
                ret.put("killedPackages", killedCount);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to optimize memory: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void setDoNotDisturb(PluginCall call) {
        boolean enable = call.getBoolean("enable", true);
        try {
            android.app.NotificationManager notificationManager = (android.app.NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                if (notificationManager.isNotificationPolicyAccessGranted()) {
                    notificationManager.setInterruptionFilter(enable ? 
                        android.app.NotificationManager.INTERRUPTION_FILTER_NONE : 
                        android.app.NotificationManager.INTERRUPTION_FILTER_ALL);
                    call.resolve();
                } else {
                    Intent intent = new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                    call.reject("Permission required for DND");
                }
            } else {
                call.reject("Not supported on this Android version");
            }
        } catch (Exception e) {
            call.reject("Failed to set DND: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openCamera(PluginCall call) {
        Boolean selfie = call.getBoolean("selfie", false);
        try {
            Intent intent = new Intent(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA);
            if (selfie != null && selfie) {
                intent.putExtra("android.intent.extras.CAMERA_FACING", 1);
                intent.putExtra("android.intent.extras.LENS_FACING_FRONT", 1);
                intent.putExtra("android.intent.extra.USE_FRONT_CAMERA", true);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open camera: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pickAndHideVaultMedia(PluginCall call) {
        if (!isVaultSessionActive()) {
            call.reject("Vault session unauthorized. Unlock Private Vault first.");
            return;
        }
        suppressNextStopVaultRevoke = true;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(call, intent, "handlePickVaultMediaResult");
        } catch (Exception e) {
            suppressNextStopVaultRevoke = false;
            call.reject("No file picker is available: " + e.getMessage());
        }
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void handlePickVaultMediaResult(PluginCall call, androidx.activity.result.ActivityResult result) {
        suppressNextStopVaultRevoke = false;
        vaultAuthTimestamp = System.currentTimeMillis();
        if (currentVaultToken == null) {
            currentVaultToken = java.util.UUID.randomUUID().toString();
        }
        if (call == null) return;
        if (result == null || result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("hiddenCount", 0);
            ret.put("removedCount", 0);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Intent data = result.getData();
        java.util.List<Uri> pickedUris = new java.util.ArrayList<>();
        if (data.getClipData() != null) {
            android.content.ClipData cd = data.getClipData();
            for (int i = 0; i < cd.getItemCount(); i++) {
                Uri u = cd.getItemAt(i).getUri();
                if (u != null) pickedUris.add(u);
            }
        } else if (data.getData() != null) {
            pickedUris.add(data.getData());
        }

        if (pickedUris.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("hiddenCount", 0);
            ret.put("removedCount", 0);
            call.resolve(ret);
            return;
        }

        Context ctx = getContext();
        new Thread(() -> {
            android.content.ContentResolver cr = ctx.getContentResolver();
            int hiddenCount = 0;
            int removedCount = 0;
            JSArray savedFiles = new JSArray();
            java.util.List<Uri> pendingGalleryDeletes = new java.util.ArrayList<>();
            long now = System.currentTimeMillis();

            for (int i = 0; i < pickedUris.size(); i++) {
                Uri uri = pickedUris.get(i);
                String displayName = resolveDocumentDisplayName(cr, uri);
                if (displayName.isEmpty()) {
                    String mime = cr.getType(uri);
                    String ext = (mime != null && mime.startsWith("video/")) ? ".mp4" : ".jpg";
                    displayName = "media" + ext;
                }
                String safeName = displayName.replaceAll("[^a-zA-Z0-9._-]+", "_");
                String outName = "vault_" + now + "_" + i + "_" + safeName;

                File stored = null;
                try (java.io.PushbackInputStream is = openNonEmptyStream(cr, uri)) {
                    stored = VaultMedia.store(ctx, is, outName);
                } catch (Exception e) {
                    Log.e(TAG, "Media could not be added to the vault, original kept", e);
                }

                if (stored != null) {
                    hiddenCount++;
                    savedFiles.put(stored.getName());
                    boolean deletedDirect = false;
                    try {
                        deletedDirect = android.provider.DocumentsContract.deleteDocument(cr, uri);
                    } catch (Exception ignored) {}
                    if (deletedDirect) {
                        removedCount++;
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        try {
                            Uri mediaUri = android.provider.MediaStore.getMediaUri(ctx, uri);
                            if (mediaUri != null) {
                                pendingGalleryDeletes.add(mediaUri);
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }

            boolean deletePromptShown = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !pendingGalleryDeletes.isEmpty() && getActivity() != null) {
                try {
                    suppressNextStopVaultRevoke = true;
                    android.app.PendingIntent pi = android.provider.MediaStore.createDeleteRequest(cr, pendingGalleryDeletes);
                    getActivity().runOnUiThread(() -> {
                        try {
                            getActivity().startIntentSenderForResult(pi.getIntentSender(), 9411, null, 0, 0, 0);
                        } catch (Exception ignored) {
                            suppressNextStopVaultRevoke = false;
                        }
                    });
                    deletePromptShown = true;
                } catch (Exception ignored) {
                    suppressNextStopVaultRevoke = false;
                }
            }

            JSObject ret = new JSObject();
            ret.put("hiddenCount", hiddenCount);
            ret.put("failedCount", pickedUris.size() - hiddenCount);
            ret.put("removedCount", removedCount);
            ret.put("deletePromptShown", deletePromptShown);
            ret.put("files", savedFiles);
            call.resolve(ret);
        }).start();
    }

    private java.io.PushbackInputStream openNonEmptyStream(android.content.ContentResolver cr, Uri uri) throws java.io.IOException {
        java.io.InputStream raw = cr.openInputStream(uri);
        if (raw == null) throw new java.io.IOException("File could not be opened");
        java.io.PushbackInputStream stream = new java.io.PushbackInputStream(raw);
        int first = stream.read();
        if (first == -1) {
            stream.close();
            throw new java.io.IOException("File is empty");
        }
        stream.unread(first);
        return stream;
    }

    @PluginMethod
    public void encryptVaultMedia(PluginCall call) {
        new Thread(() -> {
            try {
                VaultMedia.protectExisting(getContext());
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to protect vault media: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void readVaultPhoto(PluginCall call) {
        vaultReadExecutor.execute(() -> {
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                VaultMedia.write(VaultMedia.resolve(getContext(), call.getString("folder"), call.getString("fileName")), out);
                JSObject ret = new JSObject();
                ret.put("data", android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP));
                call.resolve(ret);
            } catch (Exception | OutOfMemoryError e) {
                call.reject("Photo could not be opened: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void openVaultMedia(PluginCall call) {
        new Thread(() -> {
            try {
                File file = VaultMedia.openPlayback(getContext(), VaultMedia.resolve(getContext(), call.getString("folder"), call.getString("fileName")));
                JSObject ret = new JSObject();
                ret.put("uri", Uri.fromFile(file).toString());
                ret.put("session", file.getParentFile().getName());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Media could not be opened: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void closeVaultMedia(PluginCall call) {
        VaultMedia.closePlayback(getContext(), call.getString("session"));
        call.resolve();
    }

    private String resolveDocumentDisplayName(android.content.ContentResolver cr, Uri uri) {
        try (android.database.Cursor c = cr.query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = c.getString(idx);
                    if (name != null) return name.trim();
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    @PluginMethod
    public void restoreVaultFileToGallery(PluginCall call) {
        String folder = call.getString("folder", "private_vault");
        Context ctx = getContext();
        final File srcFile;
        try {
            srcFile = VaultMedia.resolve(ctx, folder, call.getString("fileName"));
        } catch (java.io.IOException e) {
            call.reject(e.getMessage());
            return;
        }
        String fileName = VaultMedia.originalName(srcFile.getName());

        new Thread(() -> {
            Uri inserted = null;
            android.content.ContentResolver cr = ctx.getContentResolver();
            try {
                String lower = fileName.toLowerCase(java.util.Locale.ROOT);
                boolean isVideo = lower.endsWith(".mp4") || lower.endsWith(".webm") || lower.endsWith(".mov");
                boolean isAudio = lower.endsWith(".m4a") || lower.endsWith(".aac") || lower.endsWith(".mp3") || lower.endsWith(".wav");
                String mime = lower.endsWith(".png") ? "image/png"
                        : lower.endsWith(".webp") ? "image/webp"
                        : lower.endsWith(".heic") ? "image/heic"
                        : lower.endsWith(".mp4") ? "video/mp4"
                        : lower.endsWith(".webm") ? "video/webm"
                        : lower.endsWith(".mov") ? "video/quicktime"
                        : isAudio ? "audio/mp4"
                        : "image/jpeg";

                String displayName = "IRIS_" + fileName;
                android.content.ContentValues values = new android.content.ContentValues();
                values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, displayName);
                values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    String relDir = isVideo
                            ? android.os.Environment.DIRECTORY_MOVIES + "/IRIS Restored"
                            : isAudio
                            ? android.os.Environment.DIRECTORY_MUSIC + "/IRIS Restored"
                            : android.os.Environment.DIRECTORY_PICTURES + "/IRIS Restored";
                    values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, relDir);
                    values.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                }

                Uri table = isVideo
                        ? android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                        : isAudio
                        ? android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                        : android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                inserted = cr.insert(table, values);
                if (inserted == null) {
                    call.reject("Failed to create Gallery entry");
                    return;
                }
                try (java.io.OutputStream os = cr.openOutputStream(inserted)) {
                    if (os == null) throw new java.io.IOException("Gallery is not writable");
                    VaultMedia.write(srcFile, os);
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    android.content.ContentValues doneVals = new android.content.ContentValues();
                    doneVals.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(inserted, doneVals, null, null);
                }
                JSObject ret = new JSObject();
                ret.put("restored", true);
                ret.put("displayName", displayName);
                call.resolve(ret);
            } catch (Exception e) {
                if (inserted != null) {
                    try { cr.delete(inserted, null, null); } catch (Exception ignored) {}
                }
                call.reject("Restore failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void getDeviceSecurityPosture(PluginCall call) {
        try {
            JSObject ret = new JSObject();
            Context ctx = getContext();

            // 1. Screen Lock & Biometrics
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            boolean isDeviceSecure = false;
            if (km != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    isDeviceSecure = km.isDeviceSecure();
                } else {
                    isDeviceSecure = km.isKeyguardSecure();
                }
            }
            ret.put("isScreenLockSecure", isDeviceSecure);

            // 2. Storage Encryption
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            int encStatus = dpm != null ? dpm.getStorageEncryptionStatus() : DevicePolicyManager.ENCRYPTION_STATUS_UNSUPPORTED;
            boolean isEncrypted = (encStatus == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE || 
                                   encStatus == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_DEFAULT_KEY ||
                                   encStatus == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_PER_USER);
            ret.put("isStorageEncrypted", isEncrypted);

            // 3. Developer Options
            int devOpt = Settings.Global.getInt(ctx.getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0);
            ret.put("isDevOptionsEnabled", devOpt == 1);

            // 4. USB Debugging / ADB & Wireless Debugging
            int adb = Settings.Global.getInt(ctx.getContentResolver(), Settings.Global.ADB_ENABLED, 0);
            ret.put("isAdbEnabled", adb == 1);
            int wirelessAdb = 0;
            try {
                wirelessAdb = Settings.Global.getInt(ctx.getContentResolver(), "adb_wifi_enabled", 0);
            } catch (Exception ignored) {}
            ret.put("isWirelessAdbEnabled", wirelessAdb == 1);
            ret.put("isDeveloperDebugActive", isDeveloperDebugActive());
            ret.put("developerDebugRemainingSec", isDeveloperDebugActive() ? Math.max(0L, (developerDebugUntilMs - System.currentTimeMillis()) / 1000L) : 0L);

            // 5. Root / SU Binary Check
            boolean isRooted = false;
            String[] paths = {
                "/system/app/Superuser.apk", "/sbin/su", "/system/bin/su",
                "/system/xbin/su", "/data/local/xbin/su", "/data/local/bin/su",
                "/system/sd/xbin/su", "/system/bin/failsafe/su", "/data/local/su"
            };
            for (String p : paths) {
                if (new File(p).exists()) {
                    isRooted = true;
                    break;
                }
            }
            ret.put("isRootDetected", isRooted);

            // 6. OS & Security Patch Details
            ret.put("androidVersion", Build.VERSION.RELEASE);
            ret.put("sdkInt", Build.VERSION.SDK_INT);
            ret.put("securityPatch", Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? Build.VERSION.SECURITY_PATCH : "Unknown");
            ret.put("deviceModel", Build.MANUFACTURER + " " + Build.MODEL);
            ret.put("brand", Build.BRAND);

            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to retrieve security posture", e);
        }
    }

    @PluginMethod
    public void setDeveloperDebugMode(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enable", false));
        int minutes = Math.max(1, Math.min(30, call.getInt("minutes", 15)));
        if (developerDebugAutoOffRunnable != null) {
            recognitionHandler.removeCallbacks(developerDebugAutoOffRunnable);
            developerDebugAutoOffRunnable = null;
        }
        if (enable) {
            boolean isDebuggable = getContext() != null
                    && (getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            if (!isDebuggable) {
                call.reject("WebView debugging is disabled in release builds.");
                return;
            }
            developerDebugUntilMs = System.currentTimeMillis() + (minutes * 60 * 1000L);
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        android.webkit.WebView.setWebContentsDebuggingEnabled(true);
                    } catch (Exception ignored) {}
                });
            }
            developerDebugAutoOffRunnable = () -> {
                developerDebugUntilMs = 0L;
                try {
                    android.webkit.WebView.setWebContentsDebuggingEnabled(false);
                } catch (Exception ignored) {}
                JSObject evt = new JSObject();
                evt.put("active", false);
                evt.put("remainingSec", 0);
                notifyListeners("onDeveloperDebugChanged", evt);
            };
            recognitionHandler.postDelayed(developerDebugAutoOffRunnable, minutes * 60 * 1000L);
        } else {
            developerDebugUntilMs = 0L;
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        android.webkit.WebView.setWebContentsDebuggingEnabled(false);
                    } catch (Exception ignored) {}
                });
            }
        }
        JSObject ret = new JSObject();
        ret.put("active", isDeveloperDebugActive());
        ret.put("remainingSec", isDeveloperDebugActive() ? Math.max(0L, (developerDebugUntilMs - System.currentTimeMillis()) / 1000L) : 0L);
        call.resolve(ret);
    }

    @PluginMethod
    public void getDeveloperDebugStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("active", isDeveloperDebugActive());
        ret.put("remainingSec", isDeveloperDebugActive() ? Math.max(0L, (developerDebugUntilMs - System.currentTimeMillis()) / 1000L) : 0L);
        call.resolve(ret);
    }

    @PluginMethod
    public void startScreenShare(PluginCall call) {
        call.reject("Screen share is currently managed via Accessibility service screenshots.");
    }

    @PluginMethod
    public void stopScreenShare(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void updateOverlayText(PluginCall call) {
        // Overlay removed for stealth mode
        call.resolve();
    }

    @PluginMethod
    public void toggleDND(PluginCall call) {
        Boolean enable = call.getBoolean("enable", true);
        android.app.NotificationManager mNotificationManager = (android.app.NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
        if (mNotificationManager != null) {
            if (mNotificationManager.isNotificationPolicyAccessGranted()) {
                mNotificationManager.setInterruptionFilter(enable != null && enable ? android.app.NotificationManager.INTERRUPTION_FILTER_NONE : android.app.NotificationManager.INTERRUPTION_FILTER_ALL);
                call.resolve();
            } else {
                Intent intent = new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    getContext().startActivity(intent);
                    call.resolve(new JSObject().put("message", "Requires DND permissions"));
                } catch (Exception e) {
                    call.reject("Do Not Disturb settings are not available: " + e.getMessage());
                }
            }
        } else {
            call.reject("No Notification Manager");
        }
    }

    @PluginMethod
    public void sendSMS(PluginCall call) {
        String number = call.getString("number", "");
        String message = call.getString("message", "");
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.fromParts("sms", number, null));
            intent.putExtra("sms_body", message);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open SMS app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        Integer brightness = call.getInt("level", 50);
        try {
            if (android.provider.Settings.System.canWrite(getContext())) {
                int mappedValue = (int) (brightness / 100.0f * 255);
                android.provider.Settings.System.putInt(getContext().getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, mappedValue);
                call.resolve();
            } else {
                Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_WRITE_SETTINGS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve(new JSObject().put("message", "Requires write settings permission"));
            }
        } catch (Exception e) {
            call.reject("Failed to set brightness");
        }
    }

    @PluginMethod
    public void getBatteryLevel(PluginCall call) {
        android.os.BatteryManager bm = (android.os.BatteryManager) getContext().getSystemService(android.content.Context.BATTERY_SERVICE);
        if (bm != null) {
            int batLevel = bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
            JSObject ret = new JSObject();
            ret.put("level", batLevel);
            call.resolve(ret);
        } else {
            call.reject("BatteryManager not found");
        }
    }

    @PluginMethod
    public void setAudioVolume(PluginCall call) {
        String direction = call.getString("direction", "up");
        android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
        if (audioManager != null) {
            try {
                if ("up".equals(direction) || "increase".equals(direction)) {
                    audioManager.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC, android.media.AudioManager.ADJUST_RAISE, android.media.AudioManager.FLAG_SHOW_UI);
                } else if ("down".equals(direction) || "decrease".equals(direction)) {
                    audioManager.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC, android.media.AudioManager.ADJUST_LOWER, android.media.AudioManager.FLAG_SHOW_UI);
                } else if ("mute".equals(direction)) {
                    audioManager.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC, android.media.AudioManager.ADJUST_MUTE, android.media.AudioManager.FLAG_SHOW_UI);
                } else if ("unmute".equals(direction)) {
                    audioManager.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC, android.media.AudioManager.ADJUST_UNMUTE, android.media.AudioManager.FLAG_SHOW_UI);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Volume cannot be changed right now: " + e.getMessage());
            }
        } else {
            call.reject("AudioManager not found");
        }
    }

    @PluginMethod
    public void dispatchMediaKey(PluginCall call) {
        String key = call.getString("key", "play_pause");
        if ("launch_default".equals(key)) {
            try {
                Intent intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
                return;
            } catch (Exception e) {
                call.reject("No default music player found: " + e.getMessage());
                return;
            }
        }

        IrisNotificationListenerService service = IrisNotificationListenerService.getInstance();
        if (service != null && service.dispatchActiveMediaTransport(key)) {
            call.resolve();
            return;
        }

        android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
        if (audioManager != null) {
            int keyCode = android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
            if ("next".equals(key)) {
                keyCode = android.view.KeyEvent.KEYCODE_MEDIA_NEXT;
            } else if ("previous".equals(key)) {
                keyCode = android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS;
            }
            
            audioManager.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, keyCode));
            audioManager.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, keyCode));
            call.resolve();
        } else {
            call.reject("AudioManager not found");
        }
    }

    @PluginMethod
    public void getActiveMediaSession(PluginCall call) {
        JSObject ret = new JSObject();
        boolean musicActive = false;
        try {
            android.media.AudioManager audioManager = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
            if (audioManager != null) {
                musicActive = audioManager.isMusicActive();
            }
        } catch (Exception ignored) {}
        ret.put("isMusicActive", musicActive);

        IrisNotificationListenerService service = IrisNotificationListenerService.getInstance();
        if (service != null) {
            try {
                org.json.JSONObject mediaInfo = service.getActiveMediaInfo();
                if (mediaInfo != null) {
                    String pkg = mediaInfo.optString("packageId", "");
                    String title = mediaInfo.optString("title", "");
                    String artist = mediaInfo.optString("artist", "");
                    String album = mediaInfo.optString("album", "");
                    boolean isPlaying = mediaInfo.optBoolean("isPlaying", musicActive);
                    if (!pkg.isEmpty()) ret.put("packageId", pkg);
                    if (!title.isEmpty()) ret.put("title", title);
                    if (!artist.isEmpty()) ret.put("artist", artist);
                    if (!album.isEmpty()) ret.put("album", album);
                    ret.put("isPlaying", isPlaying || musicActive);
                }
            } catch (Exception ignored) {}
        } else {
            ret.put("isPlaying", musicActive);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void lookupContact(PluginCall call) {
        String nameQuery = call.getString("name");
        if (nameQuery == null) {
            call.reject("Missing name parameter");
            return;
        }

        if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Missing READ_CONTACTS permission");
            return;
        }

        try {
            android.net.Uri uri = android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI;
            String[] projection = new String[] {
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            
            // Try exact match first
            String selection = android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " = ?";
            String[] selectionArgs = new String[] { nameQuery };
            
            android.database.Cursor cursor = getContext().getContentResolver().query(uri, projection, selection, selectionArgs, null);
            
            // Fall back to fuzzy match if no exact match
            if (cursor == null || !cursor.moveToFirst()) {
                if (cursor != null) cursor.close();
                selection = android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?";
                selectionArgs = new String[] { "%" + nameQuery + "%" };
                cursor = getContext().getContentResolver().query(uri, projection, selection, selectionArgs, null);
            }
            
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(cursor.getColumnIndexOrThrow(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME));
                String number = cursor.getString(cursor.getColumnIndexOrThrow(android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER));
                cursor.close();
                
                JSObject ret = new JSObject();
                ret.put("name", name);
                ret.put("number", number);
                call.resolve(ret);
            } else {
                if (cursor != null) cursor.close();
                call.reject("Contact not found");
            }
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to lookup contact: " + e.getMessage());
        }
    }

    @PluginMethod
    public void lookupContactMultiple(PluginCall call) {
        String nameQuery = call.getString("name");
        if (nameQuery == null) {
            call.reject("Missing name parameter");
            return;
        }

        if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Missing READ_CONTACTS permission");
            return;
        }

        try {
            android.net.Uri uri = android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI;
            String[] projection = new String[] {
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            
            // Fuzzy match: find all contacts containing the query
            String selection = android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?";
            String[] selectionArgs = new String[] { "%" + nameQuery + "%" };
            android.database.Cursor cursor = getContext().getContentResolver().query(uri, projection, selection, selectionArgs, android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC");
            
            JSObject ret = new JSObject();
            org.json.JSONArray arr = new org.json.JSONArray();
            
            if (cursor != null) {
                int count = 0;
                while (cursor.moveToNext() && count < 3) {
                    String name = cursor.getString(cursor.getColumnIndexOrThrow(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME));
                    String number = cursor.getString(cursor.getColumnIndexOrThrow(android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER));
                    JSObject contact = new JSObject();
                    contact.put("name", name);
                    contact.put("number", number);
                    arr.put(contact);
                    count++;
                }
                cursor.close();
            }
            
            ret.put("contacts", arr.toString());
            ret.put("count", arr.length());
            call.resolve(ret);
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to lookup contacts: " + e.getMessage());
        }
    }

    @PluginMethod
    public void sendMessage(PluginCall call) {
        String app = call.getString("app", "whatsapp");
        String text = call.getString("text", "");

        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, text);

        if ("whatsapp".equalsIgnoreCase(app)) {
            intent.setPackage("com.whatsapp");
        } else if ("messenger".equalsIgnoreCase(app)) {
            intent.setPackage("com.facebook.orca");
        }

        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Application is not installed or launch failed: " + app);
        }
    }

    @PluginMethod
    public void speakText(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }

        if (!isTtsReady && tts != null) {
            int retries = 0;
            while (!isTtsReady && retries < 15) {
                try { Thread.sleep(100); } catch (Exception ignored) {}
                retries++;
            }
        }

        if (isTtsReady && tts != null) {
            if (currentSpeechCall != null) {
                try { currentSpeechCall.resolve(); } catch (Exception ignored) {}
            }
            currentSpeechCall = call;
            call.setKeepAlive(true);
            String uttId = "iris_speech_" + ttsUtteranceSeq.incrementAndGet();
            activeUtteranceId = uttId;
            android.os.Bundle params = new android.os.Bundle();
            params.putString(android.speech.tts.TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, uttId);
            params.putInt(android.speech.tts.TextToSpeech.Engine.KEY_PARAM_STREAM, android.media.AudioManager.STREAM_MUSIC);
            int result = tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, params, uttId);
            if (result == android.speech.tts.TextToSpeech.ERROR) {
                currentSpeechCall = null;
                call.resolve();
            }
        } else {
            call.resolve();
        }
    }

    @PluginMethod
    public void stopSpeakingNative(PluginCall call) {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) {}
        }
        if (currentSpeechCall != null) {
            currentSpeechCall.resolve();
            currentSpeechCall = null;
        }
        call.resolve();
    }

    @PluginMethod
    public void setVoiceSettings(PluginCall call) {
        if (tts != null) {
            float pitch = call.getFloat("pitch", 1.0f);
            float rate = call.getFloat("rate", 1.0f);
            String voiceTimbre = call.getString("voiceTimbre", "natural_female");

            float pitchMod = 1.0f;
            if ("narrator".equalsIgnoreCase(voiceTimbre)) {
                pitchMod = 0.70f;
            } else if ("natural_male".equalsIgnoreCase(voiceTimbre)) {
                pitchMod = 0.82f;
            } else if ("british_male".equalsIgnoreCase(voiceTimbre)) {
                pitchMod = 0.85f;
            } else if ("british_female".equalsIgnoreCase(voiceTimbre)) {
                pitchMod = 1.05f;
            }

            float effectivePitch = Math.max(0.2f, Math.min(2.0f, pitch * pitchMod));

            try {
                tts.setPitch(effectivePitch);
                tts.setSpeechRate(rate);

                if (voiceTimbre != null && (voiceTimbre.contains("british") || voiceTimbre.contains("uk"))) {
                    tts.setLanguage(java.util.Locale.UK);
                } else {
                    tts.setLanguage(java.util.Locale.US);
                }

                Set<android.speech.tts.Voice> voices = tts.getVoices();
                if (voices != null && !voices.isEmpty()) {
                    boolean isBritish = voiceTimbre != null && (voiceTimbre.contains("british") || voiceTimbre.contains("uk"));
                    TtsVoiceGender wanted = TtsVoiceGender.ofTimbre(voiceTimbre);

                    android.speech.tts.Voice bestMatch = null;
                    int bestScore = -1;
                    for (android.speech.tts.Voice v : voices) {
                        if (v.getLocale() == null) continue;
                        String lang = v.getLocale().getLanguage();
                        String country = v.getLocale().getCountry();
                        String name = v.getName().toLowerCase();

                        if ("en".equalsIgnoreCase(lang)) {
                            if (isBritish && !"GB".equalsIgnoreCase(country) && !name.contains("gb") && !name.contains("en-gb")) continue;
                            if (!isBritish && "GB".equalsIgnoreCase(country) && !name.contains("us")) continue;

                            int score = (TtsVoiceGender.ofVoiceName(name) == wanted ? 2 : 0) + (v.isNetworkConnectionRequired() ? 0 : 1);
                            if (score > bestScore) {
                                bestScore = score;
                                bestMatch = v;
                            }
                        }
                    }
                    if (bestMatch != null) {
                        tts.setVoice(bestMatch);
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed setting native voice timbre: " + voiceTimbre, e);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void requestNotificationAccess(PluginCall call) {
        Intent intent = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Notification access settings are not available: " + e.getMessage());
        }
    }

    @PluginMethod
    public void isNotificationAccessGranted(PluginCall call) {
        try {
            String flat = android.provider.Settings.Secure.getString(
                getContext().getContentResolver(),
                "enabled_notification_listeners"
            );
            boolean enabled = flat != null && flat.contains(getContext().getPackageName());
            JSObject ret = new JSObject();
            ret.put("granted", enabled);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getActiveNotifications(PluginCall call) {
        IrisNotificationListenerService service = IrisNotificationListenerService.getInstance();
        if (service != null) {
            try {
                org.json.JSONArray notifs = service.getActiveNotificationsJson();
                JSObject result = new JSObject();
                result.put("notifications", notifs.toString());
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Failed to parse notifications");
            }
        } else {
            call.reject("NotificationListenerService is not running or lacks permission");
        }
    }

    @PluginMethod
    public void getArchivedNotifications(PluginCall call) {
        try {
            org.json.JSONArray archive = IrisNotificationListenerService.getArchivedNotificationsJson(getContext());
            JSObject result = new JSObject();
            result.put("notifications", new com.getcapacitor.JSArray(archive.toString()));
            call.resolve(result);
        } catch (Exception e) {
            JSObject result = new JSObject();
            result.put("notifications", new com.getcapacitor.JSArray());
            call.resolve(result);
        }
    }

    @PluginMethod
    public void clearArchivedNotifications(PluginCall call) {
        IrisNotificationListenerService.clearNativeArchive(getContext());
        call.resolve();
    }

    @PluginMethod
    public void deleteArchivedNotification(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.isEmpty()) {
            IrisNotificationListenerService.deleteFromNativeArchive(getContext(), id);
        }
        call.resolve();
    }

    @PluginMethod
    public void dismissNotification(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("Missing key parameter");
            return;
        }
        IrisNotificationListenerService service = IrisNotificationListenerService.getInstance();
        if (service != null) {
            service.dismissNotification(key);
            call.resolve();
        } else {
            call.reject("NotificationListenerService is not running");
        }
    }

    @PluginMethod
    public void replyToNotification(PluginCall call) {
        String key = call.getString("key", "");
        String text = call.getString("text", "");
        if (key.isEmpty() || text.trim().isEmpty()) {
            call.reject("Missing key or text");
            return;
        }
        boolean sent = IrisNotificationListenerService.sendInlineReply(getContext(), key, text);
        JSObject ret = new JSObject();
        ret.put("success", sent);
        call.resolve(ret);
    }

    @PluginMethod
    public void performAccessibilityAction(PluginCall call) {
        String action = call.getString("action", "lock_screen");
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        JSObject ret = new JSObject();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }
        if (!"lock_screen".equals(action) && IrisFloatingCopilot.isScreenLocked(getContext())) {
            ret.put("success", false);
            ret.put("error", "Device is locked");
            call.resolve(ret);
            return;
        }
        boolean ok = false;
        try {
            switch (action) {
                case "lock_screen":
                    service.stopContinuousScroll();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN);
                    }
                    break;
                case "screenshot":
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT);
                    }
                    break;
                case "recents":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS);
                    break;
                case "back":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK);
                    break;
                case "home":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
                    break;
                case "split_screen":
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN);
                    }
                    break;
                case "notifications":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS);
                    break;
                case "quick_settings":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS);
                    break;
                case "power_dialog":
                    ok = service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_POWER_DIALOG);
                    break;
                case "scroll_down":
                    ok = service.performScrollStep("down");
                    break;
                case "scroll_up":
                    ok = service.performScrollStep("up");
                    break;
                case "auto_scroll_down":
                    service.startContinuousScroll("down", 2400);
                    ok = true;
                    break;
                case "auto_scroll_up":
                    service.startContinuousScroll("up", 2400);
                    ok = true;
                    break;
                case "auto_scroll_fast":
                    service.startContinuousScroll("down", 1350);
                    ok = true;
                    break;
                case "auto_scroll_slow":
                    service.startContinuousScroll("down", 3800);
                    ok = true;
                    break;
                case "stop_scroll":
                    service.stopContinuousScroll();
                    ok = true;
                    break;
            }
        } catch (Exception e) {
            Log.e(TAG, "Error performing accessibility action: " + action, e);
        }
        ret.put("success", ok);
        ret.put("needsPermission", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void toggleQuickSetting(PluginCall call) {
        String tile = call.getString("tile", "").toLowerCase().trim();
        JSObject ret = new JSObject();
        if (IrisFloatingCopilot.isScreenLocked(getContext())) {
            ret.put("success", false);
            ret.put("error", "Device is locked");
            call.resolve(ret);
            return;
        }
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }
        String[] candidates;
        switch (tile) {
            case "hotspot":
                candidates = new String[] { "Mobile Hotspot", "Hotspot", "Personal hotspot", "Wi-Fi hotspot" };
                break;
            case "autorotate":
            case "rotation":
                candidates = new String[] { "Auto-rotate", "Auto rotate", "Portrait", "Landscape" };
                break;
            case "location":
            case "gps":
                candidates = new String[] { "Location", "GPS" };
                break;
            case "battery_saver":
            case "power_saving":
                candidates = new String[] { "Power saving", "Battery Saver", "Battery saver", "Ultra battery saver" };
                break;
            case "dark_mode":
            case "dark_theme":
                candidates = new String[] { "Dark mode", "Dark theme" };
                break;
            case "eye_comfort":
            case "night_light":
                candidates = new String[] { "Eye comfort shield", "Night Light", "Eye comfort", "Reading mode", "Eye care" };
                break;
            case "nfc":
                candidates = new String[] { "NFC" };
                break;
            case "bluetooth":
                candidates = new String[] { "Bluetooth" };
                break;
            case "wifi":
                candidates = new String[] { "Wi-Fi", "WiFi", "Internet" };
                break;
            case "airplane":
                candidates = new String[] { "Airplane mode", "Flight mode" };
                break;
            default:
                candidates = new String[] { tile };
                break;
        }
        service.toggleQuickSettingsTile(candidates, (matched) -> {
            ret.put("success", matched != null);
            ret.put("matchedTile", matched != null ? matched : "");
            ret.put("needsPermission", false);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void launchSplitScreenPair(PluginCall call) {
        String firstPkg = call.getString("firstPackage", "").trim();
        String secondPkg = call.getString("secondPackage", "").trim();
        JSObject ret = new JSObject();
        if (IrisFloatingCopilot.isScreenLocked(getContext())) {
            ret.put("success", false);
            ret.put("error", "Device is locked");
            call.resolve(ret);
            return;
        }
        if (firstPkg.isEmpty() || secondPkg.isEmpty()) {
            ret.put("success", false);
            ret.put("error", "Both firstPackage and secondPackage are required");
            call.resolve(ret);
            return;
        }
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent intentA = pm.getLaunchIntentForPackage(firstPkg);
            Intent intentB = pm.getLaunchIntentForPackage(secondPkg);
            if (intentA == null || intentB == null) {
                ret.put("success", false);
                ret.put("error", "Could not resolve launch intents for pair");
                call.resolve(ret);
                return;
            }
            intentA.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            getContext().startActivity(intentA);

            recognitionHandler.postDelayed(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN);
                    }
                } catch (Exception ignored) {}

                recognitionHandler.postDelayed(() -> {
                    try {
                        intentB.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                            intentB.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
                        }
                        getContext().startActivity(intentB);
                        ret.put("success", true);
                        ret.put("firstPackage", firstPkg);
                        ret.put("secondPackage", secondPkg);
                        call.resolve(ret);
                    } catch (Exception e2) {
                        ret.put("success", false);
                        ret.put("error", e2.getMessage());
                        call.resolve(ret);
                    }
                }, 720);
            }, 820);
        } catch (Exception e) {
            ret.put("success", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getUniversalDeviceProfile(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                JSObject ret = new JSObject();
                Context ctx = getContext();
                android.util.DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
                float density = dm.density > 0 ? dm.density : 2.75f;
                int screenWidthDp = Math.round(dm.widthPixels / density);
                int screenHeightDp = Math.round(dm.heightPixels / density);

                String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER : "Android";
                String brand = Build.BRAND != null ? Build.BRAND : "Android";
                String model = Build.MODEL != null ? Build.MODEL : "Phone";
                ret.put("manufacturer", manufacturer);
                ret.put("brand", brand);
                ret.put("model", model);
                ret.put("sdkInt", Build.VERSION.SDK_INT);
                ret.put("screenWidthDp", screenWidthDp);
                ret.put("screenHeightDp", screenHeightDp);

                float refreshRate = 60f;
                try {
                    android.view.Display display = getActivity().getWindowManager().getDefaultDisplay();
                    if (display != null) refreshRate = display.getRefreshRate();
                } catch (Exception ignored) {}
                ret.put("refreshRate", Math.round(refreshRate));

                String cutoutType = "CENTER_HOLE";
                int cutoutWidthDp = 42;
                int cutoutHeightDp = 28;
                int recommendedTopMarginDp = 6;
                int recommendedWidthDp = 212;
                int recommendedHeightDp = 35;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    android.view.WindowInsets insets = getActivity().getWindow().getDecorView().getRootWindowInsets();
                    if (insets != null && insets.getDisplayCutout() != null) {
                        android.view.DisplayCutout dc = insets.getDisplayCutout();
                        int safeTopDp = Math.round(dc.getSafeInsetTop() / density);
                        java.util.List<android.graphics.Rect> rects = dc.getBoundingRects();
                        if (rects != null && !rects.isEmpty()) {
                            android.graphics.Rect topRect = rects.get(0);
                            int cLeftDp = Math.round(topRect.left / density);
                            int cRightDp = Math.round(topRect.right / density);
                            int cTopDp = Math.round(topRect.top / density);
                            int cWidthDp = Math.max(24, cRightDp - cLeftDp);
                            int cHeightDp = Math.max(20, Math.round(topRect.height() / density));
                            int centerDiffDp = Math.abs(((cLeftDp + cRightDp) / 2) - (screenWidthDp / 2));

                            cutoutWidthDp = cWidthDp + 14;
                            cutoutHeightDp = cHeightDp;
                            recommendedTopMarginDp = Math.max(3, Math.min(12, cTopDp > 2 ? cTopDp - 1 : 5));
                            recommendedHeightDp = Math.max(34, Math.min(44, Math.max(cHeightDp + 6, safeTopDp > 0 ? safeTopDp - recommendedTopMarginDp + 2 : 35)));

                            if (centerDiffDp > 45) {
                                cutoutType = "CORNER_HOLE";
                                cutoutWidthDp = 16;
                                recommendedWidthDp = 210;
                            } else if (cWidthDp > 75) {
                                cutoutType = "WIDE_NOTCH";
                                recommendedWidthDp = Math.min(screenWidthDp - 36, cWidthDp + 150);
                            } else if (cWidthDp > 42) {
                                cutoutType = "WIDE_PILL";
                                recommendedWidthDp = Math.min(screenWidthDp - 40, cWidthDp + 164);
                            } else {
                                cutoutType = "CENTER_HOLE";
                                recommendedWidthDp = Math.max(204, Math.min(244, cWidthDp + 178));
                            }
                        }
                    } else {
                        cutoutType = "NO_CUTOUT";
                        cutoutWidthDp = 16;
                        recommendedTopMarginDp = 8;
                        recommendedWidthDp = 214;
                        recommendedHeightDp = 35;
                    }
                }

                ret.put("cutoutType", cutoutType);
                ret.put("cutoutGapWidthDp", cutoutWidthDp);
                ret.put("cutoutHeightDp", cutoutHeightDp);
                ret.put("recommendedWidthDp", recommendedWidthDp);
                ret.put("recommendedHeightDp", recommendedHeightDp);
                ret.put("recommendedTopMarginDp", recommendedTopMarginDp);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed probing device profile: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void clickScreenElement(PluginCall call) {
        String text = call.getString("text", "").trim();
        JSObject ret = new JSObject();
        if (IrisFloatingCopilot.isScreenLocked(getContext())) {
            ret.put("success", false);
            ret.put("error", "Device is locked");
            call.resolve(ret);
            return;
        }
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }
        String matched = service.clickElementByText(text);
        ret.put("success", matched != null);
        ret.put("matchedText", matched != null ? matched : "");
        ret.put("needsPermission", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void executeShellCommand(PluginCall call) {
        String command = call.getString("command", "").trim();
        if (command.isEmpty()) {
            call.reject("Empty shell command");
            return;
        }
        String lowerCmd = command.toLowerCase();
        if (lowerCmd.contains("/data/") || lowerCmd.contains("shared_prefs") || lowerCmd.contains("leveldb")
                || lowerCmd.contains("databases") || lowerCmd.contains("keystore") || lowerCmd.contains(";")
                || lowerCmd.contains("&") || lowerCmd.contains("|") || lowerCmd.contains("\n") || lowerCmd.contains("\r")
                || lowerCmd.contains("`") || lowerCmd.contains("$") || lowerCmd.contains(">")
                || lowerCmd.contains("<")) {
            JSObject blocked = new JSObject();
            blocked.put("output", "Blocked by IRIS Zero-Trust Sandbox: restricted path or shell operator.");
            blocked.put("exitCode", 126);
            blocked.put("durationMs", 0);
            call.resolve(blocked);
            return;
        }
        String[] tokens = command.split("\\s+");
        String firstToken = tokens[0].toLowerCase();
        java.util.Set<String> allowedBins = new java.util.HashSet<>(java.util.Arrays.asList(
                "ping", "uptime", "df", "free", "ip", "ifconfig", "netstat",
                "ps", "top", "getprop", "uname", "date", "id", "whoami", "dumpsys"
        ));
        if (!allowedBins.contains(firstToken)) {
            JSObject blocked = new JSObject();
            blocked.put("output", "Blocked by IRIS Zero-Trust Sandbox: command '" + firstToken + "' is not in diagnostic allowlist.");
            blocked.put("exitCode", 126);
            blocked.put("durationMs", 0);
            call.resolve(blocked);
            return;
        }
        new Thread(() -> {
            JSObject ret = new JSObject();
            long startMs = System.currentTimeMillis();
            try {
                Process process = new ProcessBuilder(java.util.Arrays.asList(tokens))
                        .redirectErrorStream(true)
                        .start();
                java.io.InputStream is = process.getInputStream();
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[4096];
                int nRead;
                int maxBytes = 32768;
                while ((nRead = is.read(chunk, 0, chunk.length)) != -1) {
                    if (buffer.size() < maxBytes) {
                        buffer.write(chunk, 0, Math.min(nRead, maxBytes - buffer.size()));
                    } else {
                        break;
                    }
                }
                boolean finished = process.waitFor(5, TimeUnit.SECONDS);
                if (!finished) {
                    process.destroyForcibly();
                }
                int exitCode = finished ? process.exitValue() : -1;
                String output = buffer.toString("UTF-8");
                if (!finished) {
                    output += "\n[Timed out after 5s]";
                }
                ret.put("output", output);
                ret.put("exitCode", exitCode);
                ret.put("durationMs", System.currentTimeMillis() - startMs);
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("output", "Error: " + e.getMessage());
                ret.put("exitCode", -1);
                ret.put("durationMs", System.currentTimeMillis() - startMs);
                call.resolve(ret);
            }
        }).start();
    }

    @PluginMethod
    public void getScreenContext(PluginCall call) {
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        JSObject ret = new JSObject();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        IrisFloatingCopilot.ScreenContextData data = service.getCurrentScreenData();
        if (data == null) {
            ret.put("success", false);
            ret.put("error", "No active window found");
            call.resolve(ret);
            return;
        }

        ret.put("success", true);
        ret.put("packageName", data.packageName);
        ret.put("appName", data.appName);
        ret.put("currentDraft", data.currentDraft);
        ret.put("hasInput", data.hasInput);

        com.getcapacitor.JSArray textArr = new com.getcapacitor.JSArray();
        for (String t : data.texts) {
            textArr.put(t);
        }
        ret.put("texts", textArr);
        call.resolve(ret);
    }

    @PluginMethod
    public void injectTextToActiveInput(PluginCall call) {
        String text = call.getString("text", "");
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        JSObject ret = new JSObject();
        if (service == null) {
            ret.put("success", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        boolean injected = service.injectTextToInput(text);
        ret.put("success", true);
        ret.put("injected", injected);
        call.resolve(ret);
    }

    @PluginMethod
    public void toggleFloatingCopilot(PluginCall call) {
        boolean enable = call.getBoolean("enable", true);
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        JSObject ret = new JSObject();
        if (service != null) {
            service.setCopilotEnabled(enable);
            ret.put("enabled", enable);
        } else {
            // Persist preference directly
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("iris_copilot_prefs", android.content.Context.MODE_PRIVATE);
            prefs.edit().putBoolean("copilot_enabled", enable).apply();
            ret.put("enabled", enable);
            ret.put("needsAccessibility", true);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void isFloatingCopilotEnabled(PluginCall call) {
        IrisAccessibilityService service = IrisAccessibilityService.getInstance();
        JSObject ret = new JSObject();
        if (service != null) {
            ret.put("enabled", service.isCopilotEnabled());
            ret.put("serviceRunning", true);
        } else {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences(IrisFloatingCopilot.PREFS_NAME, android.content.Context.MODE_PRIVATE);
            ret.put("enabled", prefs.getBoolean(IrisFloatingCopilot.KEY_ENABLED, true));
            ret.put("serviceRunning", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getCopilotSettings(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(IrisFloatingCopilot.PREFS_NAME, android.content.Context.MODE_PRIVATE);
        JSObject ret = new JSObject();
        ret.put("enabled", prefs.getBoolean(IrisFloatingCopilot.KEY_ENABLED, true));
        ret.put("opacity", prefs.getInt(IrisFloatingCopilot.KEY_OPACITY, 55));
        ret.put("timeoutSec", prefs.getInt(IrisFloatingCopilot.KEY_TIMEOUT_SEC, 3));
        ret.put("showOnHome", prefs.getBoolean(IrisFloatingCopilot.KEY_SHOW_ON_HOME, false));
        ret.put("pillSize", prefs.getString(IrisFloatingCopilot.KEY_PILL_SIZE, "NORMAL"));
        ret.put("edgeSide", prefs.getString(IrisFloatingCopilot.KEY_EDGE_SIDE, "RIGHT"));
        ret.put("autoKeyboard", prefs.getBoolean(IrisFloatingCopilot.KEY_AUTO_KEYBOARD, true));
        ret.put("onlyWhenTyping", prefs.getBoolean(IrisFloatingCopilot.KEY_ONLY_TYPING, false));
        ret.put("userStyle", prefs.getString(IrisFloatingCopilot.KEY_USER_STYLE, "NATURAL"));
        ret.put("personaMode", prefs.getString(IrisFloatingCopilot.KEY_PERSONA_MODE, "AUTO"));
        ret.put("userBio", prefs.getString(IrisFloatingCopilot.KEY_USER_BIO, ""));
        ret.put("userName", prefs.getString(IrisFloatingCopilot.KEY_USER_NAME, ""));
        ret.put("clipboardTrigger", prefs.getBoolean(IrisFloatingCopilot.KEY_CLIPBOARD_TRIGGER, true));
        ret.put("autoReplies", prefs.getBoolean(IrisFloatingCopilot.KEY_AUTO_REPLIES, false));
        ret.put("copilotStyle", prefs.getString(IrisFloatingCopilot.KEY_COPILOT_STYLE, "KEYBOARD_BAR"));
        ret.put("serviceRunning", IrisAccessibilityService.getInstance() != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateCopilotSettings(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(IrisFloatingCopilot.PREFS_NAME, android.content.Context.MODE_PRIVATE);
        android.content.SharedPreferences.Editor editor = prefs.edit();
        if (call.hasOption("enabled")) editor.putBoolean(IrisFloatingCopilot.KEY_ENABLED, call.getBoolean("enabled", true));
        if (call.hasOption("opacity")) editor.putInt(IrisFloatingCopilot.KEY_OPACITY, call.getInt("opacity", 55));
        if (call.hasOption("timeoutSec")) editor.putInt(IrisFloatingCopilot.KEY_TIMEOUT_SEC, call.getInt("timeoutSec", 3));
        if (call.hasOption("showOnHome")) editor.putBoolean(IrisFloatingCopilot.KEY_SHOW_ON_HOME, call.getBoolean("showOnHome", true));
        if (call.hasOption("pillSize")) editor.putString(IrisFloatingCopilot.KEY_PILL_SIZE, call.getString("pillSize", "NORMAL"));
        if (call.hasOption("edgeSide")) editor.putString(IrisFloatingCopilot.KEY_EDGE_SIDE, call.getString("edgeSide", "RIGHT"));
        if (call.hasOption("autoKeyboard")) editor.putBoolean(IrisFloatingCopilot.KEY_AUTO_KEYBOARD, call.getBoolean("autoKeyboard", true));
        if (call.hasOption("onlyWhenTyping")) editor.putBoolean(IrisFloatingCopilot.KEY_ONLY_TYPING, call.getBoolean("onlyWhenTyping", false));
        if (call.hasOption("userStyle")) editor.putString(IrisFloatingCopilot.KEY_USER_STYLE, call.getString("userStyle", "NATURAL"));
        if (call.hasOption("personaMode")) editor.putString(IrisFloatingCopilot.KEY_PERSONA_MODE, call.getString("personaMode", "AUTO"));
        if (call.hasOption("userBio")) editor.putString(IrisFloatingCopilot.KEY_USER_BIO, call.getString("userBio", ""));
        if (call.hasOption("userName")) editor.putString(IrisFloatingCopilot.KEY_USER_NAME, call.getString("userName", ""));
        if (call.hasOption("clipboardTrigger")) editor.putBoolean(IrisFloatingCopilot.KEY_CLIPBOARD_TRIGGER, call.getBoolean("clipboardTrigger", true));
        if (call.hasOption("autoReplies")) editor.putBoolean(IrisFloatingCopilot.KEY_AUTO_REPLIES, call.getBoolean("autoReplies", false));
        if (call.hasOption("copilotStyle")) editor.putString(IrisFloatingCopilot.KEY_COPILOT_STYLE, call.getString("copilotStyle", "KEYBOARD_BAR"));
        editor.apply();

        IrisAccessibilityService svc = IrisAccessibilityService.getInstance();
        IrisFloatingCopilot copilot = IrisFloatingCopilot.getInstance();
        if (copilot == null && svc != null) {
            try {
                IrisFloatingCopilot.initialize(svc);
                copilot = IrisFloatingCopilot.getInstance();
            } catch (Exception ignored) {}
        }
        if (copilot != null) {
            copilot.reloadSettings();
            if (call.hasOption("copilotStyle")) {
                copilot.previewSelectedTrigger();
            }
        }

        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("serviceRunning", svc != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void previewCopilotTrigger(PluginCall call) {
        IrisAccessibilityService svc = IrisAccessibilityService.getInstance();
        IrisFloatingCopilot copilot = IrisFloatingCopilot.getInstance();
        if (copilot == null && svc != null) {
            try {
                IrisFloatingCopilot.initialize(svc);
                copilot = IrisFloatingCopilot.getInstance();
            } catch (Exception ignored) {}
        }
        if (copilot != null) {
            copilot.previewSelectedTrigger();
        }
        JSObject ret = new JSObject();
        ret.put("success", copilot != null);
        ret.put("serviceRunning", svc != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void fetchUrlJson(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        if (rawUrl == null || !rawUrl.startsWith("https://")) {
            call.reject("Only HTTPS URLs are permitted");
            return;
        }
        try {
            java.net.URI uri = new java.net.URI(rawUrl);
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(java.util.Locale.ROOT) : "";
            boolean allowed = host.endsWith("finance.yahoo.com")
                    || host.equals("api.binance.com")
                    || host.equals("api.open-meteo.com")
                    || host.equals("api.github.com");
            if (!allowed) {
                call.reject("Host not in native feed allowlist: " + host);
                return;
            }
        } catch (Exception e) {
            call.reject("Invalid URL");
            return;
        }

        new Thread(() -> {
            java.net.HttpURLConnection conn = null;
            try {
                java.net.URL url = new java.net.URL(rawUrl);
                conn = (java.net.HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Accept", "application/json");
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36");
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(7000);
                int status = conn.getResponseCode();
                java.io.InputStream is = status >= 200 && status < 300 ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(is, java.nio.charset.StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line);
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("body", sb.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Native fetch failed: " + e.getMessage());
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        }).start();
    }

    @PluginMethod
    public void consumeCopilotSavedItems(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(IrisFloatingCopilot.PREFS_NAME, android.content.Context.MODE_PRIVATE);
        String rawTasks = prefs.getString("copilot_saved_tasks", "[]");
        String rawNotes = prefs.getString("copilot_saved_notes", "[]");
        prefs.edit().putString("copilot_saved_tasks", "[]").putString("copilot_saved_notes", "[]").apply();
        JSObject ret = new JSObject();
        try {
            ret.put("tasks", new com.getcapacitor.JSArray(rawTasks));
            ret.put("notes", new com.getcapacitor.JSArray(rawNotes));
        } catch (Exception e) {
            ret.put("tasks", new com.getcapacitor.JSArray());
            ret.put("notes", new com.getcapacitor.JSArray());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void syncAIConfig(PluginCall call) {
        String backend = call.getString("backend", "GEMINI");
        String apiKey = call.getString("apiKey", "");
        String geminiKey = call.getString("geminiKey", "");
        String groqKey = call.getString("groqKey", "");
        String model = call.getString("model", "gemini-2.5-flash");
        String groqModel = call.getString("groqModel", "llama-3.3-70b-versatile");

        IrisFloatingCopilot.syncConfig(getContext(), backend, apiKey, geminiKey, groqKey, model, groqModel);
        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearAIKeys(PluginCall call) {
        IrisFloatingCopilot.clearKeys(getContext(), call.getBoolean("gemini", false), call.getBoolean("groq", false));
        call.resolve();
    }

    @PluginMethod
    public void getLastScreenOff(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("time", lastScreenOffMs);
        call.resolve(ret);
    }

    @PluginMethod
    public void getAIConfig(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(IrisFloatingCopilot.PREFS_NAME, android.content.Context.MODE_PRIVATE);
        String rawGemini = prefs.getString("copilot_gemini_key", "");
        String rawGroq = prefs.getString("copilot_groq_key", "");
        String rawApi = prefs.getString("copilot_api_key", "");
        if ((!rawGemini.isEmpty() && !rawGemini.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))
                || (!rawGroq.isEmpty() && !rawGroq.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))
                || (!rawApi.isEmpty() && !rawApi.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))) {
            android.content.SharedPreferences.Editor ed = prefs.edit();
            if (!rawGemini.isEmpty() && !rawGemini.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString("copilot_gemini_key", IrisKeystorePlugin.encryptNative(rawGemini));
            }
            if (!rawGroq.isEmpty() && !rawGroq.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString("copilot_groq_key", IrisKeystorePlugin.encryptNative(rawGroq));
            }
            if (!rawApi.isEmpty() && !rawApi.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString("copilot_api_key", IrisKeystorePlugin.encryptNative(rawApi));
            }
            ed.apply();
        }
        JSObject ret = new JSObject();
        ret.put("backend", prefs.getString("copilot_backend", "GEMINI"));
        ret.put("geminiKey", IrisKeystorePlugin.decryptNative(rawGemini));
        ret.put("groqKey", IrisKeystorePlugin.decryptNative(rawGroq));
        ret.put("apiKey", IrisKeystorePlugin.decryptNative(rawApi));
        ret.put("model", prefs.getString("copilot_model", "gemini-2.5-flash"));
        ret.put("groqModel", prefs.getString("copilot_groq_model", "llama-3.3-70b-versatile"));
        call.resolve(ret);
    }

    @PluginMethod
    public void expandNotificationPanel(PluginCall call) {
        try {
            Object statusBarService = getContext().getSystemService("statusbar");
            Class<?> statusBarManager = Class.forName("android.app.StatusBarManager");
            java.lang.reflect.Method expandPanel = null;
            
            if (android.os.Build.VERSION.SDK_INT >= 17) {
                expandPanel = statusBarManager.getMethod("expandNotificationsPanel");
            } else {
                expandPanel = statusBarManager.getMethod("expand");
            }
            expandPanel.invoke(statusBarService);
            call.resolve();
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to expand notification panel: " + e.getMessage());
        }
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                AppCompatActivity activity = (AppCompatActivity) getActivity();
                java.util.concurrent.Executor executor = ContextCompat.getMainExecutor(activity);
                
                BiometricPrompt biometricPrompt = new BiometricPrompt(activity, executor, new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        super.onAuthenticationError(errorCode, errString);
                        JSObject ret = new JSObject();
                        ret.put("success", false);
                        ret.put("error", errString.toString());
                        call.resolve(ret);
                    }

                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        super.onAuthenticationSucceeded(result);
                        JSObject ret = new JSObject();
                        ret.put("success", true);
                        call.resolve(ret);
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        super.onAuthenticationFailed();
                        // Do not resolve yet, the prompt stays open to let the user try again
                    }
                });

                BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle("Iris Vault Security")
                        .setSubtitle("Authenticate to access encrypted databanks")
                        .setNegativeButtonText("Use PIN code")
                        .setAllowedAuthenticators(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG | androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK)
                        .build();

                biometricPrompt.authenticate(promptInfo);
            } catch (Exception e) {
                e.printStackTrace();
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("error", e.getMessage());
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void startOfflineSpeech(PluginCall call) {
        if (IrisFloatingCopilot.isScreenLocked(getContext())) {
            call.reject("Device is locked");
            return;
        }
        android.app.Activity act = getActivity();
        if (act == null) {
            call.reject("Activity unavailable");
            return;
        }
        act.runOnUiThread(() -> {
            try {
                if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(getActivity(), new String[]{android.Manifest.permission.RECORD_AUDIO}, 7001);
                    call.reject("RECORD_AUDIO permission not granted yet");
                    return;
                }

                // Register call monitor if permissions were granted after initial load
                registerCallStateMonitor();

                // Cleanly settle any previous active recognition call so JS promises never hang
                if (recognitionTimeoutRunnable != null) {
                    recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
                    recognitionTimeoutRunnable = null;
                }
                if (currentRecognitionCall != null && currentRecognitionCall != call) {
                    try {
                        currentRecognitionCall.reject("Speech session superseded");
                    } catch (Exception ignored) {}
                    currentRecognitionCall = null;
                }
                if (currentRecognizer != null) {
                    destroyCurrentRecognizer();
                }

                currentRecognitionCall = call;

                android.content.ComponentName googleRecog = new android.content.ComponentName(
                    "com.google.android.tts",
                    "com.google.android.apps.speech.tts.googletts.service.GoogleTTSRecognitionService"
                );
                try {
                    PackageManager pm = getContext().getPackageManager();
                    if (pm.getServiceInfo(googleRecog, 0) != null) {
                        currentRecognizer = android.speech.SpeechRecognizer.createSpeechRecognizer(getContext(), googleRecog);
                    }
                } catch (Exception ignored) {}
                if (currentRecognizer == null) {
                    currentRecognizer = android.speech.SpeechRecognizer.createSpeechRecognizer(getContext());
                }
                Intent intent = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "en-US");
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 3500);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800);
                intent.putExtra("android.speech.extras.SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS", 1800);

                currentRecognizer.setRecognitionListener(new android.speech.RecognitionListener() {
                    private String lastPartial = null;
                    private boolean isResolving = false;

                    private void clearPendingTimeout() {
                        if (recognitionTimeoutRunnable != null) {
                            recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
                            recognitionTimeoutRunnable = null;
                        }
                    }

                    @Override
                    public void onReadyForSpeech(android.os.Bundle params) {
                        notifyListeners("onSpeechStatus", new JSObject().put("status", "listening"));
                    }
                    @Override
                    public void onBeginningOfSpeech() {}
                    @Override
                    public void onRmsChanged(float rmsdB) {}
                    @Override
                    public void onBufferReceived(byte[] buffer) {}
                    @Override
                    public void onEndOfSpeech() {
                        notifyListeners("onSpeechStatus", new JSObject().put("status", "processing"));
                        clearPendingTimeout();
                        recognitionTimeoutRunnable = () -> {
                            if (!isResolving) {
                                isResolving = true;
                                if (currentRecognitionCall == call) currentRecognitionCall = null;
                                destroyCurrentRecognizer();
                                if (lastPartial != null && !lastPartial.trim().isEmpty()) {
                                    JSObject ret = new JSObject();
                                    ret.put("text", lastPartial.trim());
                                    call.resolve(ret);
                                } else {
                                    call.reject("Speech recognizer timed out after end of speech");
                                }
                            }
                        };
                        recognitionHandler.postDelayed(recognitionTimeoutRunnable, 4000);
                    }
                    @Override
                    public void onError(int error) {
                        clearPendingTimeout();
                        if (isResolving) return;
                        isResolving = true;
                        if (currentRecognitionCall == call) currentRecognitionCall = null;
                        destroyCurrentRecognizer();

                        if (lastPartial != null && !lastPartial.trim().isEmpty()) {
                            JSObject ret = new JSObject();
                            ret.put("text", lastPartial.trim());
                            call.resolve(ret);
                        } else {
                            android.util.Log.d("IrisSpeech", "Speech error code: " + error);
                            call.reject("Speech error: " + error);
                        }
                    }
                    @Override
                    public void onResults(android.os.Bundle results) {
                        clearPendingTimeout();
                        if (isResolving) return;
                        isResolving = true;
                        if (currentRecognitionCall == call) currentRecognitionCall = null;
                        destroyCurrentRecognizer();
                        java.util.ArrayList<String> matches = results.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                        String bestMatch = null;
                        if (matches != null && !matches.isEmpty()) {
                            for (String m : matches) {
                                if (m != null && !m.trim().isEmpty()) {
                                    bestMatch = m.trim();
                                    break;
                                }
                            }
                        }
                        if (bestMatch != null) {
                            if (isDeveloperDebugActive()) {
                                android.util.Log.d("IrisSpeech", "Final speech matched: " + bestMatch);
                            } else {
                                android.util.Log.d("IrisSpeech", "Final speech matched [REDACTED len=" + bestMatch.length() + ", status=OK]");
                            }
                            JSObject ret = new JSObject();
                            ret.put("text", bestMatch);
                            call.resolve(ret);
                        } else if (lastPartial != null && !lastPartial.trim().isEmpty()) {
                            if (isDeveloperDebugActive()) {
                                android.util.Log.d("IrisSpeech", "Fallback partial speech matched: " + lastPartial);
                            } else {
                                android.util.Log.d("IrisSpeech", "Fallback partial speech matched [REDACTED len=" + lastPartial.trim().length() + ", status=OK]");
                            }
                            JSObject ret = new JSObject();
                            ret.put("text", lastPartial.trim());
                            call.resolve(ret);
                        } else {
                            call.reject("No speech matched");
                        }
                    }
                    @Override
                    public void onPartialResults(android.os.Bundle partialResults) {
                        java.util.ArrayList<String> matches = partialResults.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                        if (matches != null && !matches.isEmpty()) {
                            for (String m : matches) {
                                if (m != null && !m.trim().isEmpty()) {
                                    lastPartial = m.trim();
                                    if (isDeveloperDebugActive()) {
                                        android.util.Log.d("IrisSpeech", "Partial speech: " + lastPartial);
                                    }
                                    notifyListeners("onSpeechPartial", new JSObject().put("text", lastPartial));
                                    break;
                                }
                            }
                        }
                    }
                    @Override
                    public void onEvent(int eventType, android.os.Bundle params) {}
                });

                currentRecognizer.startListening(intent);
            } catch (Exception e) {
                if (currentRecognitionCall == call) currentRecognitionCall = null;
                call.reject("Failed to start speech recognition: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stopOfflineSpeech(PluginCall call) {
        android.app.Activity act = getActivity();
        if (act == null) {
            call.resolve();
            return;
        }
        act.runOnUiThread(() -> {
            try {
                if (recognitionTimeoutRunnable != null) {
                    recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
                    recognitionTimeoutRunnable = null;
                }
                destroyCurrentRecognizer();
                if (currentRecognitionCall != null) {
                    try {
                        currentRecognitionCall.reject("Speech stopped by caller");
                    } catch (Exception ignored) {}
                    currentRecognitionCall = null;
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to stop speech: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void resolveWithPartial(PluginCall call) {
        android.app.Activity act = getActivity();
        if (act == null) {
            call.resolve();
            return;
        }
        act.runOnUiThread(() -> {
            try {
                if (recognitionTimeoutRunnable != null) {
                    recognitionHandler.removeCallbacks(recognitionTimeoutRunnable);
                    recognitionTimeoutRunnable = null;
                }
                destroyCurrentRecognizer();
                String text = call.getString("text", "");
                if (text != null && !text.trim().isEmpty()) {
                    JSObject ret = new JSObject();
                    ret.put("text", text.trim());
                    if (currentRecognitionCall != null) {
                        try { currentRecognitionCall.resolve(ret); } catch (Exception ignored) {}
                        currentRecognitionCall = null;
                    }
                    call.resolve(ret);
                } else {
                    if (currentRecognitionCall != null) {
                        try { currentRecognitionCall.reject("No partial text available"); } catch (Exception ignored) {}
                        currentRecognitionCall = null;
                    }
                    call.reject("No partial text available");
                }
            } catch (Exception e) {
                call.reject("Failed to resolve with partial: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void playActivationTone(PluginCall call) {
        playAssistantChime();
        JSObject ret = new JSObject();
        ret.put("played", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void answerCall(PluginCall call) {
        boolean speaker = Boolean.TRUE.equals(call.getBoolean("speaker", false));
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{android.Manifest.permission.ANSWER_PHONE_CALLS, android.Manifest.permission.READ_PHONE_STATE},
                        7009
                    );
                    call.reject("ANSWER_PHONE_CALLS permission required");
                    return;
                }
                android.telecom.TelecomManager tm = (android.telecom.TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
                if (tm != null) {
                    tm.acceptRingingCall();
                    if (speaker) {
                        recognitionHandler.postDelayed(() -> {
                            try {
                                android.media.AudioManager am = (android.media.AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                                if (am != null) {
                                    am.setMode(android.media.AudioManager.MODE_IN_CALL);
                                    am.setSpeakerphoneOn(true);
                                }
                            } catch (Exception ignored) {}
                        }, 650);
                    }
                    JSObject ret = new JSObject();
                    ret.put("success", true);
                    ret.put("speaker", speaker);
                    call.resolve(ret);
                    return;
                }
            }
            call.reject("TelecomManager unavailable");
        } catch (Exception e) {
            call.reject("Failed to answer call: " + e.getMessage());
        }
    }

    @PluginMethod
    public void endCall(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{android.Manifest.permission.ANSWER_PHONE_CALLS, android.Manifest.permission.READ_PHONE_STATE},
                        7009
                    );
                    call.reject("ANSWER_PHONE_CALLS permission required");
                    return;
                }
                android.telecom.TelecomManager tm = (android.telecom.TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
                if (tm != null) {
                    boolean ended = tm.endCall();
                    JSObject ret = new JSObject();
                    ret.put("success", ended);
                    call.resolve(ret);
                    return;
                }
            }
            call.reject("TelecomManager unavailable");
        } catch (Exception e) {
            call.reject("Failed to end call: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setSpeakerphone(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enable", true));
        try {
            android.media.AudioManager am = (android.media.AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.setSpeakerphoneOn(enable);
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("speaker", enable);
                call.resolve(ret);
                return;
            }
            call.reject("AudioManager unavailable");
        } catch (Exception e) {
            call.reject("Failed to toggle speakerphone: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setVolumeLevel(PluginCall call) {
        int level = call.getInt("level", 50);
        String streamType = call.getString("stream", "music");
        try {
            android.media.AudioManager am = (android.media.AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int stream = android.media.AudioManager.STREAM_MUSIC;
                if ("ring".equalsIgnoreCase(streamType)) stream = android.media.AudioManager.STREAM_RING;
                else if ("alarm".equalsIgnoreCase(streamType)) stream = android.media.AudioManager.STREAM_ALARM;
                else if ("notification".equalsIgnoreCase(streamType)) stream = android.media.AudioManager.STREAM_NOTIFICATION;
                int max = am.getStreamMaxVolume(stream);
                int clamped = Math.max(0, Math.min(100, level));
                int targetVol = Math.round((clamped / 100.0f) * max);
                am.setStreamVolume(stream, targetVol, 0);
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("level", clamped);
                call.resolve(ret);
                return;
            }
            call.reject("AudioManager unavailable");
        } catch (Exception e) {
            call.reject("Failed to set volume level: " + e.getMessage());
        }
    }

    @PluginMethod
    public void executeSystemAction(PluginCall call) {
        String action = call.getString("action");
        String param = call.getString("param", "");
        Boolean speaker = call.getBoolean("speaker", false);

        try {
            if ("CALL".equals(action) && param != null) {
                if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) {
                    Intent intent = new Intent(Intent.ACTION_CALL);
                    intent.setData(Uri.parse("tel:" + param));
                    if (speaker != null && speaker) {
                        intent.putExtra("android.telecom.extra.START_CALL_WITH_SPEAKERPHONE", true);
                        intent.putExtra("com.android.phone.extra.USE_SPEAKER", true);
                        intent.putExtra("EXTRA_START_CALL_WITH_SPEAKERPHONE", true);
                    }
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                    call.resolve();
                } else {
                    // Fallback to DIAL if permission is missing (no permission needed)
                    Intent intent = new Intent(Intent.ACTION_DIAL);
                    intent.setData(Uri.parse("tel:" + param));
                    if (speaker != null && speaker) {
                        intent.putExtra("android.telecom.extra.START_CALL_WITH_SPEAKERPHONE", true);
                        intent.putExtra("com.android.phone.extra.USE_SPEAKER", true);
                        intent.putExtra("EXTRA_START_CALL_WITH_SPEAKERPHONE", true);
                    }
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                    call.resolve(new JSObject().put("message", "Permission missing, falling back to dialer"));
                }
            } else if ("WIFI".equals(action)) {
                boolean enable = call.getBoolean("enable", true);
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    Intent panelIntent = new Intent(android.provider.Settings.Panel.ACTION_WIFI);
                    panelIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(panelIntent);
                    call.resolve(new JSObject().put("message", "Opened Settings Panel"));
                } else {
                    android.net.wifi.WifiManager wifiManager = (android.net.wifi.WifiManager) getContext().getApplicationContext().getSystemService(android.content.Context.WIFI_SERVICE);
                    if (wifiManager != null) {
                        wifiManager.setWifiEnabled(enable);
                        call.resolve();
                    } else {
                        call.reject("WifiManager is null");
                    }
                }
            } else if ("BLUETOOTH".equals(action)) {
                boolean enable = call.getBoolean("enable", true);
                android.bluetooth.BluetoothAdapter bluetoothAdapter = android.bluetooth.BluetoothAdapter.getDefaultAdapter();
                if (bluetoothAdapter != null) {
                    if (ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED || android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.S) {
                        if (enable) {
                            bluetoothAdapter.enable();
                        } else {
                            bluetoothAdapter.disable();
                        }
                        call.resolve();
                    } else {
                        call.reject("Missing BLUETOOTH_CONNECT permission");
                    }
                } else {
                    call.reject("Bluetooth not supported");
                }
            } else {
                call.reject("Unknown action: " + action);
            }
        } catch(Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void requestStorageAccess(PluginCall call) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                if (android.os.Environment.isExternalStorageManager()) {
                    JSObject ret = new JSObject();
                    ret.put("granted", true);
                    call.resolve(ret);
                    return;
                }
                Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("granted", false);
                ret.put("prompted", true);
                call.resolve(ret);
            } else {
                String[] perms = {android.Manifest.permission.READ_EXTERNAL_STORAGE};
                if (getActivity() != null) {
                    androidx.core.app.ActivityCompat.requestPermissions(getActivity(), perms, 9116);
                }
                JSObject ret = new JSObject();
                ret.put("granted", false);
                call.resolve(ret);
            }
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to request storage access: " + e.getMessage());
        }
    }

    @PluginMethod
    public void isStorageAccessGranted(PluginCall call) {
        JSObject ret = new JSObject();
        boolean granted = false;
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            granted = android.os.Environment.isExternalStorageManager();
        } else {
            granted = androidx.core.content.ContextCompat.checkSelfPermission(getContext(), android.Manifest.permission.READ_EXTERNAL_STORAGE) == android.content.pm.PackageManager.PERMISSION_GRANTED;
        }
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void getSystemStats(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            // Memory stats
            android.app.ActivityManager activityManager = (android.app.ActivityManager) getContext().getSystemService(android.content.Context.ACTIVITY_SERVICE);
            android.app.ActivityManager.MemoryInfo memoryInfo = new android.app.ActivityManager.MemoryInfo();
            activityManager.getMemoryInfo(memoryInfo);
            long totalMem = memoryInfo.totalMem;
            long availMem = memoryInfo.availMem;
            long usedMem = totalMem - availMem;
            ret.put("memTotal", totalMem);
            ret.put("memUsed", usedMem);
            ret.put("memAvailable", availMem);

            // CPU Temp (try various common sysfs nodes)
            String[] tempFiles = {
                "/sys/class/thermal/thermal_zone0/temp",
                "/sys/class/thermal/thermal_zone1/temp",
                "/sys/devices/system/cpu/cpu0/cpufreq/cpu_temp",
                "/sys/class/hwmon/hwmon0/device/temp1_input",
                "/sys/class/hwmon/hwmon1/device/temp1_input",
                "/sys/class/hwmon/hwmon2/device/temp1_input"
            };
            double cpuTemp = -1;
            for (String file : tempFiles) {
                try {
                    java.io.BufferedReader br = new java.io.BufferedReader(new java.io.FileReader(file));
                    String line = br.readLine();
                    br.close();
                    if (line != null) {
                        long temp = Long.parseLong(line.trim());
                        double celsius = temp > 10000 ? temp / 1000.0 : temp > 1000 ? temp / 10.0 : temp;
                        if (celsius > 0 && celsius < 150) {
                            cpuTemp = celsius;
                            break;
                        }
                    }
                } catch (Exception e) {}
            }
            if (cpuTemp > 0) ret.put("cpuTemp", cpuTemp);
            
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to get system stats", e);
        }
    }

    @PluginMethod
    public void getDeviceOemInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("manufacturer", android.os.Build.MANUFACTURER);
        ret.put("model", android.os.Build.MODEL);
        ret.put("sdkVersion", android.os.Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(android.content.Context.POWER_SERVICE);
            if (pm != null && !pm.isIgnoringBatteryOptimizations(getContext().getPackageName())) {
                Intent intent = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("prompted", true);
                call.resolve(ret);
            } else {
                JSObject ret = new JSObject();
                ret.put("prompted", false);
                ret.put("alreadyIgnoring", true);
                call.resolve(ret);
            }
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to request battery optimization exemption: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openOemBatterySettings(PluginCall call) {
        String manufacturer = call.getString("manufacturer", "").toLowerCase().trim();
        Intent intent = null;

        try {
            switch (manufacturer) {
                case "samsung":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.samsung.android.lool",
                        "com.samsung.android.sm.battery.ui.BatteryActivity"
                    ));
                    break;
                case "xiaomi":
                case "redmi":
                case "poco":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.miui.powerkeeper",
                        "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"
                    ));
                    intent.putExtra("package_name", getContext().getPackageName());
                    intent.putExtra("package_label", "Iris Launcher");
                    break;
                case "huawei":
                case "honor":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.huawei.systemmanager",
                        "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"
                    ));
                    break;
                case "oppo":
                case "realme":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.coloros.oppoguardelf",
                        "com.coloros.powermanager.fuelgaue.PowerUsageModelActivity"
                    ));
                    break;
                case "vivo":
                case "iqoo":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.vivo.abe",
                        "com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity"
                    ));
                    break;
                case "oneplus":
                    intent = new Intent();
                    intent.setComponent(new android.content.ComponentName(
                        "com.oneplus.security",
                        "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"
                    ));
                    break;
                default:
                    // Fallback: open system battery optimization page
                    intent = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    break;
            }

            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            // OEM intent not found, fallback to generic battery settings
            try {
                Intent fallback = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve(new JSObject().put("fallback", true));
            } catch (Exception e2) {
                // Last resort: open general settings
                try {
                    Intent generalSettings = new Intent(android.provider.Settings.ACTION_SETTINGS);
                    generalSettings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(generalSettings);
                    call.resolve(new JSObject().put("fallback", true));
                } catch (Exception e3) {
                    call.reject("Could not open any battery settings page");
                }
            }
        }
    }

    @PluginMethod
    public void checkAndRequestPermission(PluginCall call) {
        String permission = call.getString("permission", "");
        JSObject ret = new JSObject();

        try {
            PermissionManager permManager = PermissionManager.getInstance(getContext());

            if (permManager.isPermissionGranted(permission)) {
                ret.put("granted", true);
                ret.put("sdkRequired", true);
                ret.put("message", permission + " already granted");
                call.resolve(ret);
                return;
            }

            // Handle special non-Activity permissions
            switch (permission) {
                case "BIND_ACCESSIBILITY_SERVICE":
                case "PACKAGE_USAGE_STATS":
                case "SYSTEM_ALERT_WINDOW":
                case "WRITE_SETTINGS":
                case "REQUEST_INSTALL_PACKAGES":
                case "ACCESS_NOTIFICATION_POLICY":
                    permManager.openPermissionSettings(permission);
                    ret.put("granted", false);
                    ret.put("sdkRequired", true);
                    ret.put("message", "Opening settings for " + permission);
                    call.resolve(ret);
                    return;
            }

            // For runtime permissions, use the standard request flow
            if (android.os.Build.VERSION.SDK_INT >= 23) {
                if (getActivity() != null && permissionLauncher != null) {
                    getActivity().runOnUiThread(() -> {
                        pendingPermissionCalls.add(call);
                        if (pendingPermissionCalls.size() == 1) launchNextPermissionRequest();
                    });
                    return;
                }
                ret.put("granted", false);
                ret.put("sdkRequired", true);
                ret.put("message", permManager.getRationale(permission));
            } else {
                ret.put("granted", ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED);
                ret.put("sdkRequired", false);
                ret.put("message", "SDK < 23, permission auto-granted");
            }
        } catch (Exception e) {
            ret.put("granted", false);
            ret.put("sdkRequired", true);
            ret.put("message", "Error checking permission: " + e.getMessage());
        }

        call.resolve(ret);
    }

    private void launchNextPermissionRequest() {
        PluginCall next = pendingPermissionCalls.peek();
        if (next == null) return;
        try {
            permissionLauncher.launch(getPermissionString(next.getString("permission", "")));
        } catch (Exception e) {
            Log.w(TAG, "Permission request failed: " + e.getMessage());
            onPermissionAnswered(false);
        }
    }

    private void onPermissionAnswered(boolean granted) {
        PluginCall answered = pendingPermissionCalls.poll();
        if (answered != null) {
            String permission = answered.getString("permission", "");
            JSObject ret = new JSObject();
            ret.put("granted", granted);
            ret.put("sdkRequired", true);
            ret.put("blocked", !granted && getActivity() != null
                    && !androidx.core.app.ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), getPermissionString(permission)));
            ret.put("message", PermissionManager.getInstance(getContext()).getRationale(permission));
            answered.resolve(ret);
        }
        launchNextPermissionRequest();
    }

    @PluginMethod
    public void batchCheckPermissions(PluginCall call) {
        JSArray permissionsArray = call.getArray("permissions", new JSArray());
        PermissionManager permManager = PermissionManager.getInstance(getContext());
        JSArray results = new JSArray();

        try {
            for (int i = 0; i < permissionsArray.length(); i++) {
                String perm = permissionsArray.getString(i);
                JSObject obj = new JSObject();
                obj.put("permission", perm);
                obj.put("granted", permManager.isPermissionGranted(perm));
                obj.put("rationale", permManager.getRationale(perm));
                obj.put("isRuntime", isRuntimePermission(perm));
                results.put(obj);
            }
        } catch (Exception e) {
            // Ignore parse errors
        }

        JSObject ret = new JSObject();
        ret.put("results", results);
        call.resolve(ret);
    }

    @PluginMethod
    public void batchRequestPermissions(PluginCall call) {
        JSArray permissionsArray = call.getArray("permissions", new JSArray());
        PermissionManager permManager = PermissionManager.getInstance(getContext());
        JSArray results = new JSArray();
        java.util.List<String> toRequest = new java.util.ArrayList<>();
        String firstSpecialToOpen = null;

        for (int i = 0; i < permissionsArray.length(); i++) {
            try {
                String perm = permissionsArray.getString(i);
                boolean granted = permManager.isPermissionGranted(perm);

                JSObject obj = new JSObject();
                obj.put("permission", perm);
                obj.put("granted", granted);
                results.put(obj);

                if (!granted) {
                    if (isRuntimePermission(perm)) {
                        toRequest.add(getPermissionString(perm));
                    } else if (firstSpecialToOpen == null) {
                        firstSpecialToOpen = perm;
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Error reading permission at index " + i, e);
            }
        }

        if (!toRequest.isEmpty() && getActivity() != null) {
            String[] perms = toRequest.toArray(new String[0]);
            androidx.core.app.ActivityCompat.requestPermissions(getActivity(), perms, 9000);
        } else if (firstSpecialToOpen != null) {
            permManager.openPermissionSettings(firstSpecialToOpen);
        }

        JSObject ret = new JSObject();
        ret.put("results", results);
        ret.put("requested", toRequest.size() + (firstSpecialToOpen != null ? 1 : 0));
        call.resolve(ret);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        String permission = call.getString("permission", "");
        PermissionManager permManager = PermissionManager.getInstance(getContext());
        permManager.openPermissionSettings(permission);
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPermissionStatusSummary(PluginCall call) {
        PermissionManager permManager = PermissionManager.getInstance(getContext());
        String[] allPerms = {
            "SET_WALLPAPER", "QUERY_ALL_PACKAGES", "REQUEST_INSTALL_PACKAGES",
            "BIND_ACCESSIBILITY_SERVICE", "PACKAGE_USAGE_STATS", "READ_CONTACTS",
            "CAMERA", "RECORD_AUDIO", "ACCESS_FINE_LOCATION",
            "ACCESS_COARSE_LOCATION", "READ_EXTERNAL_STORAGE", "READ_MEDIA_IMAGES",
            "POST_NOTIFICATIONS", "WRITE_SETTINGS", "SYSTEM_ALERT_WINDOW",
            "ACCESS_NOTIFICATION_POLICY", "USE_BIOMETRIC", "VIBRATE",
            "CHANGE_NETWORK_STATE"
        };

        JSObject ret = new JSObject();
        JSObject summary = new JSObject();
        int granted = 0;
        int total = allPerms.length;

        for (String perm : allPerms) {
            boolean isGranted = permManager.isPermissionGranted(perm);
            summary.put(perm, isGranted);
            if (isGranted) granted++;
        }

        ret.put("permissions", summary);
        ret.put("granted", granted);
        ret.put("total", total);
        call.resolve(ret);
    }

    private String getPermissionString(String permission) {
        switch (permission) {
            case "CAMERA": return android.Manifest.permission.CAMERA;
            case "RECORD_AUDIO": return android.Manifest.permission.RECORD_AUDIO;
            case "ACCESS_FINE_LOCATION": return android.Manifest.permission.ACCESS_FINE_LOCATION;
            case "ACCESS_COARSE_LOCATION": return android.Manifest.permission.ACCESS_COARSE_LOCATION;
            case "READ_CONTACTS": return android.Manifest.permission.READ_CONTACTS;
            case "POST_NOTIFICATIONS":
                if (android.os.Build.VERSION.SDK_INT >= 33) return android.Manifest.permission.POST_NOTIFICATIONS;
                return "android.permission.POST_NOTIFICATIONS";
            case "READ_EXTERNAL_STORAGE": return android.Manifest.permission.READ_EXTERNAL_STORAGE;
            case "READ_MEDIA_IMAGES":
                if (android.os.Build.VERSION.SDK_INT >= 33) return android.Manifest.permission.READ_MEDIA_IMAGES;
                return android.Manifest.permission.READ_EXTERNAL_STORAGE;
            case "VIBRATE": return android.Manifest.permission.VIBRATE;
            case "SET_WALLPAPER": return android.Manifest.permission.SET_WALLPAPER;
            default:
                return permission.startsWith("android.permission.") ? permission : "android.permission." + permission;
        }
    }

    private boolean isRuntimePermission(String permission) {
        switch (permission) {
            case "CAMERA":
            case "RECORD_AUDIO":
            case "ACCESS_FINE_LOCATION":
            case "ACCESS_COARSE_LOCATION":
            case "READ_CONTACTS":
            case "POST_NOTIFICATIONS":
            case "READ_EXTERNAL_STORAGE":
            case "READ_MEDIA_IMAGES":
                return true;
            default:
                return false;
        }
    }

    @PluginMethod
    public void playAudioBase64(PluginCall call) {
        String base64Data = call.getString("data");
        if (base64Data == null) {
            call.reject("Missing data parameter");
            return;
        }

        try {
            // Stop any existing playback
            if (mediaPlayer != null) {
                try { mediaPlayer.stop(); } catch (Exception e) {}
                try { mediaPlayer.release(); } catch (Exception e) {}
                mediaPlayer = null;
            }

            // Write base64 directly to a temp file in cache
            java.io.File tempFile = java.io.File.createTempFile("iris_tts_native", ".mp3", getContext().getCacheDir());
            byte[] audioBytes = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
            java.io.FileOutputStream fos = new java.io.FileOutputStream(tempFile);
            fos.write(audioBytes);
            fos.close();

            mediaPlayer = new android.media.MediaPlayer();
            java.io.FileInputStream fis = new java.io.FileInputStream(tempFile);
            mediaPlayer.setDataSource(fis.getFD());
            fis.close();
            
            mediaPlayer.setOnCompletionListener(mp -> {
                JSObject ret2 = new JSObject();
                ret2.put("status", "completed");
                notifyListeners("onAudioPlaybackFinished", ret2);
                try { mp.release(); } catch (Exception e) {}
                mediaPlayer = null;
                try { tempFile.delete(); } catch (Exception e) {}
            });
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                JSObject ret2 = new JSObject();
                ret2.put("status", "error");
                ret2.put("error", "MediaPlayer error: " + what + "/" + extra);
                notifyListeners("onAudioPlaybackFinished", ret2);
                try { mp.release(); } catch (Exception e) {}
                mediaPlayer = null;
                try { tempFile.delete(); } catch (Exception e) {}
                return true;
            });
            mediaPlayer.prepare();
            mediaPlayer.start();
            call.resolve();
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to play audio base64: " + e.getMessage());
        }
    }





    @PluginMethod
    public void playAudioFile(PluginCall call) {
        String filePath = call.getString("path");
        if (filePath == null) {
            call.reject("Missing path parameter");
            return;
        }

        try {
            // Stop any existing playback
            if (mediaPlayer != null) {
                try { mediaPlayer.stop(); } catch (Exception e) {}
                try { mediaPlayer.release(); } catch (Exception e) {}
                mediaPlayer = null;
            }

            mediaPlayer = new android.media.MediaPlayer();
            
            // For internal storage files, use FileDescriptor instead of string path
            java.io.File file = new java.io.File(filePath);
            java.io.FileInputStream fis = new java.io.FileInputStream(file);
            mediaPlayer.setDataSource(fis.getFD());
            fis.close();
            
            mediaPlayer.setOnCompletionListener(mp -> {
                JSObject ret2 = new JSObject();
                ret2.put("status", "completed");
                notifyListeners("onAudioPlaybackFinished", ret2);
                try { mp.release(); } catch (Exception e) {}
                mediaPlayer = null;
            });
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                JSObject ret2 = new JSObject();
                ret2.put("status", "error");
                ret2.put("error", "MediaPlayer error: " + what + "/" + extra);
                notifyListeners("onAudioPlaybackFinished", ret2);
                try { mp.release(); } catch (Exception e) {}
                mediaPlayer = null;
                return true;
            });
            mediaPlayer.prepare();
            mediaPlayer.start();
            call.resolve();
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to play audio: " + e.getMessage());
        }
    }



    @PluginMethod
    public void getInstalledApkSha256(PluginCall call) {
        new Thread(() -> {
            try (java.io.InputStream in = new java.io.FileInputStream(getContext().getApplicationInfo().sourceDir)) {
                java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[65536];
                int read;
                while ((read = in.read(buffer)) != -1) digest.update(buffer, 0, read);
                StringBuilder hex = new StringBuilder();
                for (byte b : digest.digest()) hex.append(String.format(java.util.Locale.US, "%02x", b));
                JSObject ret = new JSObject();
                ret.put("sha256", hex.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Installed APK could not be read: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndInstallUpdate(PluginCall call) {
        String url = call.getString("url", "").trim();
        if (!(url.startsWith("https://github.com/OmVK/Iris-ai-launcher/")
                || url.startsWith("https://objects.githubusercontent.com/")
                || url.startsWith("https://release-assets.githubusercontent.com/"))) {
            call.reject("Invalid update download URL");
            return;
        }
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent permIntent = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                permIntent.setData(Uri.parse("package:" + ctx.getPackageName()));
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(permIntent);
            } catch (Exception ignored) {}
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("permissionRequired", true);
            call.resolve(ret);
            return;
        }

        new Thread(() -> {
            java.io.File updateDir = new java.io.File(ctx.getCacheDir(), "updates");
            if (!updateDir.exists()) updateDir.mkdirs();
            java.io.File outFile = new java.io.File(updateDir, "iris-update.apk");
            if (outFile.exists()) outFile.delete();

            java.net.HttpURLConnection conn = null;
            try {
                java.net.URL dlUrl = new java.net.URL(url);
                conn = (java.net.HttpURLConnection) dlUrl.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setRequestProperty("User-Agent", "IrisLauncher");

                int responseCode = conn.getResponseCode();
                if (responseCode != 200) {
                    call.reject("HTTP " + responseCode);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                try (java.io.InputStream is = conn.getInputStream();
                     java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile)) {
                    byte[] buffer = new byte[65536];
                    long downloaded = 0L;
                    int read;
                    int lastPercent = -1;
                    while ((read = is.read(buffer)) != -1) {
                        fos.write(buffer, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int percent = (int) ((downloaded * 100L) / totalBytes);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject prog = new JSObject();
                                prog.put("progress", percent);
                                notifyListeners("onUpdateDownloadProgress", prog);
                            }
                        }
                    }
                }

                Uri apkUri = androidx.core.content.FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                ctx.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("permissionRequired", false);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Update download failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        String url = call.getString("url", "");
        String filename = call.getString("filename", "");

        if (url.isEmpty() || filename.isEmpty()) {
            call.reject("Missing url or filename parameter");
            return;
        }

        call.setKeepAlive(true);

        new Thread(() -> {
            java.io.File modelsDir = new java.io.File(getContext().getFilesDir(), "models");
            if (!modelsDir.exists()) {
                modelsDir.mkdirs();
            }

            java.io.File outFile = new java.io.File(modelsDir, filename);

            java.net.HttpURLConnection conn = null;
            java.io.FileOutputStream fos = null;
            java.io.InputStream is = null;
            try {
                java.net.URL dlUrl = new java.net.URL(url);
                conn = (java.net.HttpURLConnection) dlUrl.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setRequestProperty("User-Agent", "IrisLauncher/4.5");

                int responseCode = conn.getResponseCode();
                if (responseCode != 200) {
                    call.reject("HTTP " + responseCode);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                is = conn.getInputStream();
                fos = new java.io.FileOutputStream(outFile);

                byte[] buffer = new byte[65536];
                long downloaded = 0;
                int read;
                int lastPercent = -1;

                while ((read = is.read(buffer)) != -1) {
                    fos.write(buffer, 0, read);
                    downloaded += read;

                    if (totalBytes > 0) {
                        int percent = (int) ((downloaded * 100) / totalBytes);
                        if (percent != lastPercent) {
                            lastPercent = percent;
                            JSObject progress = new JSObject();
                            progress.put("loaded", downloaded);
                            progress.put("total", totalBytes);
                            progress.put("percent", percent);
                            notifyListeners("onModelDownloadProgress", progress);
                        }
                    }
                }

                fos.flush();
                fos.close();
                is.close();
                conn.disconnect();

                JSObject result = new JSObject();
                result.put("success", true);
                result.put("path", outFile.getAbsolutePath());
                result.put("size", outFile.length());
                call.resolve(result);

            } catch (Exception e) {
                try { if (fos != null) fos.close(); } catch (Exception ignored) {}
                try { if (is != null) is.close(); } catch (Exception ignored) {}
                if (conn != null) conn.disconnect();
                if (outFile.exists()) outFile.delete();
                call.reject("Download failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void restartKeepAlive(PluginCall call) {
        try {
            Intent keepAlive = new Intent(getContext(), IrisKeepAliveService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(keepAlive);
            } else {
                getContext().startService(keepAlive);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to restart keep-alive: " + e.getMessage());
        }
    }

    @PluginMethod
    public void execCommand(PluginCall call) {
        String command = call.getString("command", "").trim();
        if (command.isEmpty()) {
            call.reject("No command provided");
            return;
        }

        // Only allow: am start -a android.intent.action.VIEW -d <url> (executed safely via native Intent, never sh -c)
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("^am\\s+start\\s+-a\\s+android\\.intent\\.action\\.VIEW\\s+-d\\s+\"?(https?://[^\\s\"'`$;|&]+)\"?$")
                .matcher(command);
        if (!m.matches()) {
            call.reject("Only 'am start -a VIEW -d <url>' is allowed");
            return;
        }

        String safeUrl = m.group(1);
        try {
            Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl));
            viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(viewIntent);

            JSObject result = new JSObject();
            result.put("output", "Launched " + safeUrl);
            result.put("error", "");
            result.put("exitCode", 0);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Command failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getSystemInfo(PluginCall call) {
        try {
            JSObject info = new JSObject();

            // Memory info
            android.app.ActivityManager am = (android.app.ActivityManager) getContext().getSystemService(android.content.Context.ACTIVITY_SERVICE);
            android.app.ActivityManager.MemoryInfo memInfo = new android.app.ActivityManager.MemoryInfo();
            am.getMemoryInfo(memInfo);
            info.put("memTotal", memInfo.totalMem / 1024 / 1024);
            info.put("memAvail", memInfo.availMem / 1024 / 1024);
            info.put("memUsed", (memInfo.totalMem - memInfo.availMem) / 1024 / 1024);
            info.put("lowMemory", memInfo.lowMemory);

            // CPU info from /proc/stat
            try {
                java.io.BufferedReader br = new java.io.BufferedReader(new InputStreamReader(new java.io.FileInputStream("/proc/stat")));
                String cpuLine = br.readLine();
                br.close();
                if (cpuLine != null) {
                    String[] parts = cpuLine.split("\\s+");
                    if (parts.length >= 5) {
                        long user = Long.parseLong(parts[1]);
                        long nice = Long.parseLong(parts[2]);
                        long system = Long.parseLong(parts[3]);
                        long idle = Long.parseLong(parts[4]);
                        long total = user + nice + system + idle;
                        long used = user + nice + system;
                        info.put("cpuUsage", total > 0 ? (used * 100 / total) : 0);
                        info.put("cpuCores", Runtime.getRuntime().availableProcessors());
                    }
                }
            } catch (Exception e) {
                info.put("cpuUsage", -1);
                info.put("cpuCores", Runtime.getRuntime().availableProcessors());
            }

            // Battery info
            android.content.IntentFilter batteryFilter = new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED);
            android.content.Intent batteryStatus = getContext().registerReceiver(null, batteryFilter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra("level", -1);
                int scale = batteryStatus.getIntExtra("scale", -1);
                int temperature = batteryStatus.getIntExtra("temperature", 0);
                int voltage = batteryStatus.getIntExtra("voltage", 0);
                int status = batteryStatus.getIntExtra("status", -1);
                info.put("batteryLevel", scale > 0 ? (level * 100 / scale) : -1);
                info.put("batteryTemp", temperature / 10.0);
                info.put("batteryVoltage", voltage);
                info.put("batteryStatus", status == 2 ? "CHARGING" : status == 5 ? "FULL" : "DISCHARGING");
            }

            // Storage info
            android.os.StatFs stat = new android.os.StatFs(android.os.Environment.getDataDirectory().getPath());
            long blockSize = stat.getBlockSizeLong();
            long totalBlocks = stat.getBlockCountLong();
            long availableBlocks = stat.getAvailableBlocksLong();
            info.put("storageTotal", totalBlocks * blockSize / 1024 / 1024 / 1024);
            info.put("storageAvail", availableBlocks * blockSize / 1024 / 1024 / 1024);
            info.put("storageUsed", (totalBlocks - availableBlocks) * blockSize / 1024 / 1024 / 1024);

            // Device info
            info.put("model", android.os.Build.MODEL);
            info.put("manufacturer", android.os.Build.MANUFACTURER);
            info.put("sdkVersion", Build.VERSION.SDK_INT);
            info.put("androidVersion", Build.VERSION.RELEASE);
            info.put("kernelVersion", System.getProperty("os.version"));

            call.resolve(info);
        } catch (Exception e) {
            call.reject("Failed to get system info: " + e.getMessage());
        }
    }

    private static volatile byte[] cachedWallpaperBytes = null;

    public static byte[] getWallpaperBytes(Context ctx) {
        if (cachedWallpaperBytes != null && cachedWallpaperBytes.length > 0) {
            return cachedWallpaperBytes;
        }
        if (ctx == null) return null;
        try {
            java.io.File wpFile = new java.io.File(ctx.getFilesDir(), "iris_wallpaper.jpg");
            if (wpFile.exists() && wpFile.length() > 0) {
                java.io.FileInputStream fis = new java.io.FileInputStream(wpFile);
                ByteArrayOutputStream baos = new ByteArrayOutputStream((int) wpFile.length());
                byte[] buf = new byte[8192];
                int r;
                while ((r = fis.read(buf)) != -1) baos.write(buf, 0, r);
                fis.close();
                cachedWallpaperBytes = baos.toByteArray();
                return cachedWallpaperBytes;
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static void saveWallpaperBytesToDisk(Context ctx, byte[] jpegBytes) {
        if (ctx == null || jpegBytes == null || jpegBytes.length == 0) return;
        cachedWallpaperBytes = jpegBytes;
        try {
            java.io.File wpFile = new java.io.File(ctx.getFilesDir(), "iris_wallpaper.jpg");
            java.io.FileOutputStream fos = new java.io.FileOutputStream(wpFile);
            fos.write(jpegBytes);
            fos.close();
        } catch (Exception ignored) {}
    }

    private static java.io.File systemWallpaperFile(Context ctx) {
        return new java.io.File(ctx.getFilesDir(), "iris_system_wallpaper.jpg");
    }

    private static void saveSystemWallpaperBytes(Context ctx, byte[] jpegBytes) throws java.io.IOException {
        try (java.io.FileOutputStream fos = new java.io.FileOutputStream(systemWallpaperFile(ctx))) {
            fos.write(jpegBytes);
        }
    }

    static java.io.InputStream openSystemWallpaper(Context ctx) {
        try {
            return new java.io.FileInputStream(systemWallpaperFile(ctx));
        } catch (java.io.FileNotFoundException e) {
            return null;
        }
    }

    @PluginMethod
    public void saveCustomWallpaperNative(PluginCall call) {
        String dataUri = call.getString("dataUri", "");
        if (dataUri.isEmpty()) {
            call.reject("Missing dataUri");
            return;
        }
        new Thread(() -> {
            try {
                String cleanBase64 = dataUri.contains(",") ? dataUri.substring(dataUri.indexOf(",") + 1) : dataUri;
                byte[] rawBytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                Bitmap bmp = android.graphics.BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length);
                byte[] outBytes = rawBytes;
                if (bmp != null) {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 85, baos);
                    bmp.recycle();
                    outBytes = baos.toByteArray();
                }
                saveWallpaperBytesToDisk(getContext(), outBytes);
                JSObject ret = new JSObject();
                ret.put("url", "https://localhost/__iris_wallpaper__?t=" + System.currentTimeMillis());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to save custom wallpaper: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void getSystemWallpaper(PluginCall call) {
        try {
            android.app.WallpaperManager wm = android.app.WallpaperManager.getInstance(getContext());
            Drawable wallpaperDrawable = wm.getDrawable();
            if (wallpaperDrawable == null) {
                try { wallpaperDrawable = wm.getBuiltInDrawable(); } catch (Exception e) {}
            }
            if (wallpaperDrawable == null) {
                call.reject("No system wallpaper found");
                return;
            }
            android.util.DisplayMetrics metrics = getContext().getResources().getDisplayMetrics();
            int width = wallpaperDrawable.getIntrinsicWidth();
            int height = wallpaperDrawable.getIntrinsicHeight();
            if (width <= 0 || height <= 0) {
                width = metrics.widthPixels > 0 ? metrics.widthPixels : 1080;
                height = metrics.heightPixels > 0 ? metrics.heightPixels : 1920;
            }
            // Limit max dimensions for mobile webview performance
            if (width > 1440 || height > 2560) {
                width = width / 2;
                height = height / 2;
            }
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            wallpaperDrawable.setBounds(0, 0, width, height);
            wallpaperDrawable.draw(canvas);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, baos);
            bitmap.recycle();
            byte[] jpegBytes = baos.toByteArray();
            saveSystemWallpaperBytes(getContext(), jpegBytes);
            String streamUrl = "https://localhost/__iris_system_wallpaper__?t=" + System.currentTimeMillis();
            JSObject result = new JSObject();
            result.put("wallpaper", streamUrl);
            result.put("width", width);
            result.put("height", height);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to get system wallpaper: " + e.getMessage());
        }
    }

    @PluginMethod
    public void listProcesses(PluginCall call) {
        try {
            String sortBy = call.getString("sort", "cpu");
            JSArray processes = new JSArray();

            // Read from /proc to get process info
            java.io.File procDir = new java.io.File("/proc");
            java.io.File[] dirs = procDir.listFiles();
            if (dirs != null) {
                for (java.io.File dir : dirs) {
                    if (!dir.isDirectory()) continue;
                    try {
                        int pid = Integer.parseInt(dir.getName());
                        if (pid <= 0) continue;

                        String cmdline = "";
                        try {
                            java.io.BufferedReader cmdBr = new java.io.BufferedReader(
                                new InputStreamReader(new java.io.FileInputStream(dir + "/cmdline")));
                            cmdline = cmdBr.readLine();
                            cmdBr.close();
                            if (cmdline != null) cmdline = cmdline.trim().replace("\0", " ");
                        } catch (Exception e) {}

                        String status = "";
                        long rss = 0;
                        try {
                            java.io.BufferedReader statBr = new java.io.BufferedReader(
                                new InputStreamReader(new java.io.FileInputStream(dir + "/status")));
                            String sLine;
                            while ((sLine = statBr.readLine()) != null) {
                                if (sLine.startsWith("Name:")) status = sLine.substring(5).trim();
                                if (sLine.startsWith("VmRSS:")) {
                                    String rssStr = sLine.replaceAll("[^0-9]", "");
                                    rss = Long.parseLong(rssStr);
                                }
                            }
                            statBr.close();
                        } catch (Exception e) {}

                        if (!cmdline.isEmpty() || !status.isEmpty()) {
                            JSObject proc = new JSObject();
                            proc.put("pid", pid);
                            proc.put("name", status.isEmpty() ? cmdline : status);
                            proc.put("cmdline", cmdline);
                            proc.put("rss", rss);
                            processes.put(proc);
                        }
                    } catch (NumberFormatException e) {
                        // Not a PID directory
                    }
                }
            }

            // Sort by RSS (memory usage) descending
            JSArray sorted = new JSArray();
            java.util.List<JSObject> procList = new java.util.ArrayList<>();
            for (int i = 0; i < processes.length(); i++) {
                procList.add((JSObject) processes.getJSONObject(i));
            }
            procList.sort((a, b) -> Long.compare(b.optLong("rss", 0), a.optLong("rss", 0)));
            for (JSObject p : procList) {
                sorted.put(p);
            }

            JSObject result = new JSObject();
            result.put("processes", sorted);
            result.put("count", sorted.length());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to list processes: " + e.getMessage());
        }
    }

    @PluginMethod
    public void portScan(PluginCall call) {
        String host = call.getString("host", "");
        int startPort = call.getInt("startPort", 1);
        int endPort = call.getInt("endPort", 1024);
        int timeout = call.getInt("timeout", 1500);

        if (host.isEmpty()) {
            call.reject("No host provided");
            return;
        }

        startPort = Math.max(1, Math.min(65535, startPort));
        endPort = Math.max(1, Math.min(65535, endPort));
        if (endPort < startPort) {
            call.reject("Invalid port range: endPort must be >= startPort");
            return;
        }
        // Cap port range to prevent abuse
        if (endPort - startPort > 1000) {
            endPort = startPort + 1000;
        }

        final int fStart = startPort;
        final int fEnd = endPort;
        final int fTimeout = timeout;

        new Thread(() -> {
            try {
                InetAddress address = InetAddress.getByName(host);
                String ip = address.getHostAddress();
                ConcurrentLinkedQueue<JSObject> openPorts = new ConcurrentLinkedQueue<>();
                AtomicInteger scanned = new AtomicInteger(0);
                int totalPorts = fEnd - fStart + 1;
                int threadCount = Math.min(16, Math.max(1, totalPorts));
                ExecutorService executor = Executors.newFixedThreadPool(threadCount);
                CountDownLatch latch = new CountDownLatch(totalPorts);

                try {
                    for (int port = fStart; port <= fEnd; port++) {
                        final int p = port;
                        executor.submit(() -> {
                            try (Socket socket = new Socket()) {
                                socket.connect(new InetSocketAddress(address, p), fTimeout);
                                socket.setSoTimeout(500);
                                int banner = -1;
                                try { banner = socket.getInputStream().read(); } catch (Exception ignored) {}

                                JSObject portInfo = new JSObject();
                                portInfo.put("port", p);
                                portInfo.put("state", "open");
                                portInfo.put("service", getServiceName(p));
                                if (banner > 0) {
                                    portInfo.put("banner", String.valueOf((char) banner));
                                }
                                openPorts.add(portInfo);
                            } catch (Exception e) {
                                // Port closed or filtered
                            } finally {
                                scanned.incrementAndGet();
                                latch.countDown();
                            }
                        });
                    }

                    latch.await(Math.max(fTimeout * 3L, 30000), TimeUnit.MILLISECONDS);
                } finally {
                    executor.shutdownNow();
                }

                JSArray openArray = new JSArray();
                for (JSObject po : openPorts) openArray.put(po);

                JSObject result = new JSObject();
                result.put("host", host);
                result.put("ip", ip);
                result.put("openPorts", openArray);
                result.put("scanned", scanned.get());
                result.put("startPort", fStart);
                result.put("endPort", fEnd);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Scan failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void dnsLookup(PluginCall call) {
        String host = call.getString("host", "");
        if (host.isEmpty()) {
            call.reject("No host provided");
            return;
        }

        new Thread(() -> {
            try {
                InetAddress[] addresses = InetAddress.getAllByName(host);
                JSArray results = new JSArray();

                for (InetAddress addr : addresses) {
                    JSObject record = new JSObject();
                    record.put("address", addr.getHostAddress());
                    record.put("hostname", host);
                    record.put("isLoopback", addr.isLoopbackAddress());
                    record.put("isAnyLocal", addr.isAnyLocalAddress());
                    results.put(record);
                }

                boolean isIP = host.matches("\\d+\\.\\d+\\.\\d+\\.\\d+");

                JSObject result = new JSObject();
                result.put("host", host);
                result.put("isIP", isIP);
                result.put("records", results);
                result.put("count", results.length());
                call.resolve(result);
            } catch (Exception e) {
                call.reject("DNS lookup failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void whoisLookup(PluginCall call) {
        String domain = call.getString("domain", "");
        if (domain.isEmpty()) {
            call.reject("No domain provided");
            return;
        }

        new Thread(() -> {
            try {
                // Use RDAP (Registration Data Access Protocol) - the modern WHOIS
                String rdapUrl = "https://rdap.org/domain/" + domain;
                URL url = new URL(rdapUrl);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Accept", "application/json");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);

                int responseCode = conn.getResponseCode();
                if (responseCode == 200) {
                    BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder response = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {
                        response.append(line);
                    }
                    reader.close();

                    String json = response.toString();
                    JSObject result = new JSObject();
                    result.put("domain", domain);
                    result.put("status", extractJsonString(json, "status"));
                    result.put("ldhName", extractJsonString(json, "ldhName"));
                    result.put("unicodeName", extractJsonString(json, "unicodeName"));
                    result.put("rawJson", json.length() > 5000 ? json.substring(0, 5000) + "..." : json);
                    conn.disconnect();
                    call.resolve(result);
                } else {
                    conn.disconnect();
                    // Fallback to DNS-over-HTTPS
                    fallbackDnsLookup(domain, call);
                }
            } catch (Exception e) {
                fallbackDnsLookup(domain, call);
            }
        }).start();
    }

    private void fallbackDnsLookup(String domain, PluginCall call) {
        try {
            String dohUrl = "https://dns.google/resolve?name=" + domain + "&type=A";
            URL url = new URL(dohUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);

            if (conn.getResponseCode() == 200) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    response.append(line);
                }
                reader.close();

                JSObject result = new JSObject();
                result.put("domain", domain);
                result.put("dnsResponse", response.toString());
                result.put("source", "dns.google");
                conn.disconnect();
                call.resolve(result);
            } else {
                conn.disconnect();
                call.reject("All lookup methods failed for: " + domain);
            }
        } catch (Exception e2) {
            call.reject("All lookup methods failed: " + e2.getMessage());
        }
    }

    @PluginMethod
    public void traceroute(PluginCall call) {
        String host = call.getString("host", "");
        int maxHops = call.getInt("maxHops", 15);
        int timeoutMs = call.getInt("timeout", 3000);

        if (host.isEmpty()) {
            call.reject("No host provided");
            return;
        }

        new Thread(() -> {
            try {
                InetAddress target = InetAddress.getByName(host);
                JSArray hops = new JSArray();

                // TCP-based traceroute: try connecting through increasing TTL
                for (int ttl = 1; ttl <= maxHops; ttl++) {
                    JSObject hop = new JSObject();
                    hop.put("ttl", ttl);

                    try {
                        long start = System.currentTimeMillis();
                        Socket socket = new Socket();
                        socket.connect(new InetSocketAddress(target, 80), timeoutMs);
                        long rtt = System.currentTimeMillis() - start;
                        socket.close();

                        hop.put("ip", target.getHostAddress());
                        hop.put("hostname", host);
                        hop.put("rtt", rtt);
                        hop.put("status", "reachable");
                        hops.put(hop);
                        break; // Reached destination
                    } catch (Exception e) {
                        hop.put("ip", "*");
                        hop.put("rtt", -1);
                        hop.put("status", "timeout");
                        hops.put(hop);
                    }
                }

                JSObject result = new JSObject();
                result.put("host", host);
                result.put("targetIp", target.getHostAddress());
                result.put("hops", hops);
                result.put("hopCount", hops.length());
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Traceroute failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void sqlmapCheck(PluginCall call) {
        String url = call.getString("url", "");
        if (url.isEmpty()) {
            call.reject("No URL provided");
            return;
        }

        try {
            JSArray vulnerabilities = new JSArray();

            // Common SQL injection test payloads
            String[] payloads = {
                "' OR '1'='1",
                "' OR '1'='1' --",
                "' OR '1'='1' /*",
                "1' OR 1=1 --",
                "' UNION SELECT NULL--",
                "1; DROP TABLE--",
                "' AND 1=1--",
                "' AND 1=2--",
                "admin'--",
                "' WAITFOR DELAY '0:0:5'--"
            };

            // Common SQL error patterns
            String[] errorPatterns = {
                "sql syntax",
                "mysql",
                "sqlite",
                "postgresql",
                "ORA-",
                "Microsoft OLE DB",
                "ODBC SQL Server",
                "unclosed quotation mark",
                "quoted string not properly terminated",
                "You have an error in your SQL",
                "Warning.*mysql",
                "valid MySQL result",
                "pg_query",
                "SQLite/JDBCDriver",
                "SQLITE_ERROR",
                "JET Database Engine",
                "Microsoft Access",
                "SQL Server"
            };

            String originalResponse = makeHttpRequest(url);
            boolean originalHadError = false;
            for (String pattern : errorPatterns) {
                if (originalResponse.toLowerCase().contains(pattern.toLowerCase())) {
                    originalHadError = true;
                    break;
                }
            }

            for (String payload : payloads) {
                try {
                    String testUrl = url.contains("?") ? url + "&test=" + encodeUrl(payload) : url + "?test=" + encodeUrl(payload);
                    String response = makeHttpRequest(testUrl);

                    boolean hasError = false;
                    String errorType = "";
                    for (String pattern : errorPatterns) {
                        if (response.toLowerCase().contains(pattern.toLowerCase())) {
                            hasError = true;
                            errorType = pattern;
                            break;
                        }
                    }

                    // Check for SQL error in response but not in original
                    if (hasError && !originalHadError) {
                        JSObject vuln = new JSObject();
                        vuln.put("payload", payload);
                        vuln.put("evidence", errorType);
                        vuln.put("url", testUrl);
                        vuln.put("severity", "HIGH");
                        vulnerabilities.put(vuln);
                    }

                    // Check for boolean-based blind injection
                    String trueUrl = url.contains("?") ? url + "&id=1' OR '1'='1" : url + "?id=1' OR '1'='1";
                    String falseUrl = url.contains("?") ? url + "&id=1' OR '1'='2" : url + "?id=1' OR '1'='2";
                    String trueResp = makeHttpRequest(trueUrl);
                    String falseResp = makeHttpRequest(falseUrl);

                    if (!trueResp.equals(falseResp) && Math.abs(trueResp.length() - falseResp.length()) > 10) {
                        JSObject vuln = new JSObject();
                        vuln.put("payload", "Boolean-based blind");
                        vuln.put("evidence", "Response length differs: " + trueResp.length() + " vs " + falseResp.length());
                        vuln.put("severity", "MEDIUM");
                        vulnerabilities.put(vuln);
                        break; // Don't repeat for each payload
                    }
                } catch (Exception e) {
                    // Skip failed requests
                }
            }

            JSObject result = new JSObject();
            result.put("url", url);
            result.put("vulnerabilities", vulnerabilities);
            result.put("vulnCount", vulnerabilities.length());
            result.put("tested", payloads.length);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("SQLmap check failed: " + e.getMessage());
        }
    }

    // Helper: get common service name for port
    private String getServiceName(int port) {
        switch (port) {
            case 21: return "FTP";
            case 22: return "SSH";
            case 23: return "Telnet";
            case 25: return "SMTP";
            case 53: return "DNS";
            case 80: return "HTTP";
            case 110: return "POP3";
            case 111: return "RPC";
            case 135: return "MSRPC";
            case 139: return "NetBIOS";
            case 143: return "IMAP";
            case 443: return "HTTPS";
            case 445: return "SMB";
            case 993: return "IMAPS";
            case 995: return "POP3S";
            case 1433: return "MSSQL";
            case 1521: return "Oracle";
            case 3306: return "MySQL";
            case 3389: return "RDP";
            case 5432: return "PostgreSQL";
            case 5900: return "VNC";
            case 6379: return "Redis";
            case 8080: return "HTTP-Proxy";
            case 8443: return "HTTPS-Alt";
            case 27017: return "MongoDB";
            default: return "unknown";
        }
    }

    // Helper: simple HTTP GET request
    private String makeHttpRequest(String urlString) throws Exception {
        URL url = new URL(urlString);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);
        conn.setRequestProperty("User-Agent", "Mozilla/5.0");

        int code = conn.getResponseCode();
        BufferedReader reader;
        if (code >= 200 && code < 400) {
            reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
        } else {
            reader = new BufferedReader(new InputStreamReader(conn.getErrorStream()));
        }

        StringBuilder response = new StringBuilder();
        String line;
        int maxLines = 200;
        while ((line = reader.readLine()) != null && maxLines-- > 0) {
            response.append(line).append("\n");
        }
        reader.close();
        conn.disconnect();
        return response.toString();
    }

    // Helper: extract string from JSON (simple parser)
    private String extractJsonString(String json, String key) {
        try {
            String search = "\"" + key + "\"";
            int idx = json.indexOf(search);
            if (idx < 0) return "";
            int colonIdx = json.indexOf(":", idx + search.length());
            int startQuote = json.indexOf("\"", colonIdx + 1);
            int endQuote = json.indexOf("\"", startQuote + 1);
            return json.substring(startQuote + 1, endQuote);
        } catch (Exception e) {
            return "";
        }
    }

    private String drawableToBase64(Drawable iconDrawable) {
        if (iconDrawable == null) return null;
        try {
            int width = iconDrawable.getIntrinsicWidth() > 0 ? iconDrawable.getIntrinsicWidth() : 96;
            int height = iconDrawable.getIntrinsicHeight() > 0 ? iconDrawable.getIntrinsicHeight() : 96;
            if (width > 256 || height > 256) {
                width = 256;
                height = 256;
            }
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            iconDrawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
            iconDrawable.draw(canvas);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 85, baos);
            byte[] byteArray = baos.toByteArray();
            return "data:image/png;base64," + android.util.Base64.encodeToString(byteArray, android.util.Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void getInstalledIconPacks(PluginCall call) {
        new Thread(() -> {
            JSArray list = new JSArray();
            try {
                PackageManager pm = getContext().getPackageManager();
                String[] themeActions = {
                    "org.adw.launcher.THEMES",
                    "com.novalauncher.THEME",
                    "com.gau.go.launcherex.theme",
                    "com.dlto.atom.launcher.THEME",
                    "com.fede.launcher.THEME_ICONPACK"
                };
                Set<String> addedPacks = new HashSet<>();

                for (String action : themeActions) {
                    Intent intent = new Intent(action);
                    List<ResolveInfo> riList = pm.queryIntentActivities(intent, 0);
                    for (ResolveInfo ri : riList) {
                        String pkg = ri.activityInfo.packageName;
                        if (addedPacks.contains(pkg)) continue;
                        addedPacks.add(pkg);

                        CharSequence label = ri.loadLabel(pm);
                        Drawable iconDrawable = ri.loadIcon(pm);
                        String iconBase64 = drawableToBase64(iconDrawable);

                        JSObject packObj = new JSObject();
                        packObj.put("packageName", pkg);
                        packObj.put("label", label != null ? label.toString() : pkg);
                        packObj.put("icon", iconBase64);
                        list.put(packObj);
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Error fetching installed icon packs", e);
            }
            JSObject ret = new JSObject();
            ret.put("iconPacks", list);
            call.resolve(ret);
        }).start();
    }

    @PluginMethod
    public void loadIconPackFilter(PluginCall call) {
        new Thread(() -> {
            String iconPackPackage = call.getString("packageName");
            JSObject iconMap = new JSObject();
            if (iconPackPackage == null || iconPackPackage.isEmpty()) {
                JSObject ret = new JSObject();
                ret.put("iconMap", iconMap);
                call.resolve(ret);
                return;
            }

            try {
                PackageManager pm = getContext().getPackageManager();
                List<android.content.pm.PackageInfo> installedList = pm.getInstalledPackages(0);
                Set<String> installedSet = new HashSet<>();
                for (android.content.pm.PackageInfo pi : installedList) {
                    installedSet.add(pi.packageName);
                }

                android.content.Context iconPackContext = getContext().createPackageContext(iconPackPackage, android.content.Context.CONTEXT_IGNORE_SECURITY);
                android.content.res.Resources res = iconPackContext.getResources();

                org.xmlpull.v1.XmlPullParser parser = null;

                // Try 1: Open raw asset file assets/appfilter.xml
                try {
                    java.io.InputStream is = iconPackContext.getAssets().open("appfilter.xml");
                    org.xmlpull.v1.XmlPullParserFactory factory = org.xmlpull.v1.XmlPullParserFactory.newInstance();
                    factory.setNamespaceAware(true);
                    parser = factory.newPullParser();
                    parser.setInput(is, "UTF-8");
                } catch (Exception e1) {
                    // Try 2: Compiled res/xml/appfilter.xml
                    int appfilterId = res.getIdentifier("appfilter", "xml", iconPackPackage);
                    if (appfilterId != 0) {
                        parser = res.getXml(appfilterId);
                    }
                }

                if (parser != null) {
                    int eventType = parser.getEventType();
                    while (eventType != org.xmlpull.v1.XmlPullParser.END_DOCUMENT) {
                        if (eventType == org.xmlpull.v1.XmlPullParser.START_TAG) {
                            String tagName = parser.getName();
                            if ("item".equals(tagName)) {
                                String component = null;
                                String drawableName = null;

                                for (int i = 0; i < parser.getAttributeCount(); i++) {
                                    String attr = parser.getAttributeName(i);
                                    if ("component".equalsIgnoreCase(attr)) {
                                        component = parser.getAttributeValue(i);
                                    } else if ("drawable".equalsIgnoreCase(attr)) {
                                        drawableName = parser.getAttributeValue(i);
                                    }
                                }

                                if (component != null && drawableName != null) {
                                    String targetPackage = component;
                                    if (targetPackage.startsWith("ComponentInfo{")) {
                                        targetPackage = targetPackage.substring("ComponentInfo{".length());
                                    }
                                    if (targetPackage.endsWith("}")) {
                                        targetPackage = targetPackage.substring(0, targetPackage.length() - 1);
                                    }
                                    if (targetPackage.contains("/")) {
                                        targetPackage = targetPackage.split("/")[0].trim();
                                    }
                                    targetPackage = targetPackage.trim();

                                    if (!targetPackage.isEmpty() && installedSet.contains(targetPackage)) {
                                        int drawableId = res.getIdentifier(drawableName, "drawable", iconPackPackage);
                                        if (drawableId != 0) {
                                            try {
                                                Drawable d = res.getDrawable(drawableId, null);
                                                if (d != null) {
                                                    String b64 = drawableToBase64(d);
                                                    if (b64 != null && !b64.isEmpty()) {
                                                        iconMap.put(targetPackage, b64);
                                                    }
                                                }
                                            } catch (Exception ignored) {}
                                        }
                                    }
                                }
                            }
                        }
                        eventType = parser.next();
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Error loading icon pack filter for " + iconPackPackage, e);
            }

            JSObject ret = new JSObject();
            ret.put("iconMap", iconMap);
            call.resolve(ret);
        }).start();
    }

    @PluginMethod
    public void speakCartesiaNative(PluginCall call) {
        String text = call.getString("text", "");
        String voiceId = call.getString("voiceId", "694f9389-aac1-45b6-b726-9d9369183238");
        String apiKey = call.getString("apiKey", "");

        if (text.isEmpty() || apiKey.isEmpty()) {
            call.reject("Text or API key is empty");
            return;
        }

        final long gen = cartesiaPlaybackGen.incrementAndGet();
        networkExecutor.execute(() -> {
            javax.net.ssl.HttpsURLConnection conn = null;
            try {
                URL url = new URL("https://api.cartesia.ai/tts/bytes");
                conn = (javax.net.ssl.HttpsURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Cartesia-Version", "2024-06-10");
                conn.setRequestProperty("X-API-Key", apiKey.trim());
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setDoOutput(true);
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(20000);

                org.json.JSONObject voiceObj = new org.json.JSONObject();
                voiceObj.put("mode", "id");
                voiceObj.put("id", voiceId);

                org.json.JSONObject outputFormat = new org.json.JSONObject();
                outputFormat.put("container", "mp3");
                outputFormat.put("bit_rate", 128000);
                outputFormat.put("sample_rate", 44100);

                org.json.JSONObject body = new org.json.JSONObject();
                body.put("model_id", "sonic-3.5");
                body.put("transcript", text);
                body.put("voice", voiceObj);
                body.put("output_format", outputFormat);

                byte[] input = body.toString().getBytes("utf-8");
                try (java.io.OutputStream os = conn.getOutputStream()) {
                    os.write(input, 0, input.length);
                    os.flush();
                }

                int code = conn.getResponseCode();
                if (code == 200) {
                    if (cartesiaPlaybackGen.get() != gen) {
                        call.resolve();
                        return;
                    }
                    java.io.File tempAudio = new java.io.File(getContext().getCacheDir(), "cartesia_tts_" + gen + ".mp3");
                    try (java.io.InputStream is = conn.getInputStream();
                         java.io.FileOutputStream fos = new java.io.FileOutputStream(tempAudio)) {
                        byte[] buffer = new byte[8192];
                        int len;
                        while ((len = is.read(buffer)) != -1) {
                            fos.write(buffer, 0, len);
                        }
                    }

                    android.app.Activity act = getBridge() != null ? getBridge().getActivity() : getActivity();
                    if (act == null) {
                        tempAudio.delete();
                        call.reject("Activity unavailable");
                        return;
                    }
                    act.runOnUiThread(() -> {
                        if (cartesiaPlaybackGen.get() != gen) {
                            tempAudio.delete();
                            call.resolve();
                            return;
                        }
                        try {
                            if (mediaPlayer != null) {
                                try {
                                    if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                                    mediaPlayer.release();
                                } catch (Exception ignored) {}
                                mediaPlayer = null;
                            }
                            mediaPlayer = new android.media.MediaPlayer();
                            mediaPlayer.setDataSource(tempAudio.getAbsolutePath());
                            mediaPlayer.setOnCompletionListener(mp -> {
                                try { mp.release(); } catch (Exception ignored) {}
                                if (mediaPlayer == mp) mediaPlayer = null;
                                tempAudio.delete();
                                notifyListeners("onAudioFinished", new JSObject());
                                notifyListeners("onAudioPlaybackFinished", new JSObject());
                            });
                            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                                try { mp.release(); } catch (Exception ignored) {}
                                if (mediaPlayer == mp) mediaPlayer = null;
                                tempAudio.delete();
                                notifyListeners("onAudioFinished", new JSObject());
                                notifyListeners("onAudioPlaybackFinished", new JSObject());
                                return true;
                            });
                            mediaPlayer.prepare();
                            mediaPlayer.start();
                            call.resolve();
                        } catch (Exception e) {
                            tempAudio.delete();
                            Log.e(TAG, "MediaPlayer prepare/start failed", e);
                            notifyListeners("onAudioFinished", new JSObject());
                            call.reject("MediaPlayer failed: " + e.getMessage());
                        }
                    });
                } else {
                    String errText = "";
                    java.io.InputStream es = conn.getErrorStream();
                    if (es != null) {
                        try (BufferedReader reader = new BufferedReader(new InputStreamReader(es))) {
                            StringBuilder sb = new StringBuilder();
                            String line;
                            while ((line = reader.readLine()) != null) sb.append(line);
                            errText = sb.toString();
                        }
                    }
                    final String errMessage = errText;
                    Log.e(TAG, "Cartesia API Error (" + code + "): " + errText);
                    call.reject("Cartesia API Error (" + code + "): " + errMessage);
                }
            } catch (Exception e) {
                Log.e(TAG, "Cartesia Native Exception", e);
                call.reject("Cartesia Native Exception: " + e.getMessage());
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        });
    }

    @PluginMethod
    public void stopAudio(PluginCall call) {
        cartesiaPlaybackGen.incrementAndGet();
        android.app.Activity act = getActivity();
        Runnable stopTask = () -> {
            if (mediaPlayer != null) {
                try {
                    if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                    mediaPlayer.release();
                } catch (Exception ignored) {}
                mediaPlayer = null;
            }
            call.resolve();
        };
        if (act != null) act.runOnUiThread(stopTask);
        else stopTask.run();
    }

    @PluginMethod
    public void testCartesiaKeyNative(PluginCall call) {
        String apiKey = call.getString("apiKey", "");
        if (apiKey.isEmpty()) {
            call.reject("No API key provided");
            return;
        }

        networkExecutor.execute(() -> {
            javax.net.ssl.HttpsURLConnection conn = null;
            try {
                URL url = new URL("https://api.cartesia.ai/voices");
                conn = (javax.net.ssl.HttpsURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Cartesia-Version", "2024-06-10");
                conn.setRequestProperty("X-API-Key", apiKey.trim());
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);

                int code = conn.getResponseCode();
                if (code == 200) {
                    JSObject ret = new JSObject();
                    ret.put("success", true);
                    call.resolve(ret);
                } else {
                    call.reject("HTTP " + code + " Unauthorized");
                }
            } catch (Exception e) {
                call.reject("Connection error: " + e.getMessage());
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        });
    }

    @PluginMethod
    public void syncMemoryVault(PluginCall call) {
        try {
            String memoriesJson = call.getString("memoriesJson", null);
            String historyJson = call.getString("historyJson", null);
            IrisFloatingCopilot.syncMemoryState(getContext(), memoriesJson, historyJson);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to sync memory vault: " + e.getMessage());
        }
    }

    @PluginMethod
    public void executeAutonomousTask(PluginCall call) {
        try {
            String command = call.getString("command", "");
            String responseMsg = null;
            if (command != null && !command.trim().isEmpty()) {
                responseMsg = IrisFloatingCopilot.executeAutonomousCommandStatic(getContext(), command.trim());
            }
            JSObject ret = new JSObject();
            ret.put("handled", responseMsg != null);
            if (responseMsg != null) {
                ret.put("response", responseMsg);
            }
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed autonomous task: " + e.getMessage());
        }
    }

    @PluginMethod
    public void syncActivationConfig(PluginCall call) {
        try {
            String mode = call.getString("mode", "SYSTEM_ASSIST");
            String sensitivity = call.getString("shakeSensitivity", "NORMAL");
            IrisFloatingCopilot.syncActivationConfig(getContext(), mode, sensitivity);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to sync activation config: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setSoftInputMode(PluginCall call) {
        String mode = call.getString("mode", "adjustNothing");
        final int flag;
        final boolean allowImePad;
        if ("adjustPan".equals(mode)) {
            flag = android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN;
            allowImePad = true;
        } else if ("adjustResize".equals(mode)) {
            flag = android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
            allowImePad = true;
        } else {
            flag = android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING;
            allowImePad = false;
        }
        MainActivity.allowImeBottomPadding = allowImePad;
        android.app.Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                try {
                    activity.getWindow().setSoftInputMode(flag);
                    if (getBridge() != null && getBridge().getWebView() != null
                            && getBridge().getWebView().getParent() instanceof android.view.View) {
                        ((android.view.View) getBridge().getWebView().getParent()).requestApplyInsets();
                    }
                } catch (Exception ignored) {}
            });
        }
        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getAppsPermissionsAudit(PluginCall call) {
        networkExecutor.execute(() -> {
            try {
                Context ctx = getContext();
                if (ctx == null) {
                    call.reject("Context unavailable");
                    return;
                }
                PackageManager pm = ctx.getPackageManager();
                JSArray pkgInput = call.getArray("packages");
                java.util.List<String> targets = new java.util.ArrayList<>();
                if (pkgInput != null && pkgInput.length() > 0) {
                    for (int i = 0; i < pkgInput.length(); i++) {
                        String p = pkgInput.optString(i, "");
                        if (!p.isEmpty()) targets.add(p);
                    }
                } else {
                    for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(0)) {
                        if (ai != null && ai.packageName != null) targets.add(ai.packageName);
                    }
                }

                JSObject results = new JSObject();
                SpecialAccessReader specialAccess = new SpecialAccessReader(ctx);
                for (String pkgKey : targets) {
                    AppProfileKey.Parsed target = parseTargetApp(ctx, pkgKey);
                    if (target.isClone) continue;
                    String basePkg = target.rawPackageName;
                    try {
                        android.content.pm.PackageInfo pi = pm.getPackageInfo(basePkg, PackageManager.GET_PERMISSIONS);
                        JSArray granted = new JSArray();
                        java.util.Set<String> seen = new java.util.HashSet<>();
                        if (pi.requestedPermissions != null && pi.requestedPermissionsFlags != null) {
                            int len = Math.min(pi.requestedPermissions.length, pi.requestedPermissionsFlags.length);
                            for (int i = 0; i < len; i++) {
                                boolean isGranted = (pi.requestedPermissionsFlags[i] & android.content.pm.PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0;
                                if (!isGranted) continue;
                                String perm = pi.requestedPermissions[i];
                                String cat = null;
                                if (android.Manifest.permission.CAMERA.equals(perm)) cat = "camera";
                                else if (android.Manifest.permission.RECORD_AUDIO.equals(perm)) cat = "microphone";
                                else if (android.Manifest.permission.ACCESS_FINE_LOCATION.equals(perm)
                                        || android.Manifest.permission.ACCESS_COARSE_LOCATION.equals(perm)
                                        || "android.permission.ACCESS_BACKGROUND_LOCATION".equals(perm)) cat = "location";
                                else if (android.Manifest.permission.READ_CONTACTS.equals(perm)
                                        || android.Manifest.permission.WRITE_CONTACTS.equals(perm)) cat = "contacts";
                                else if (android.Manifest.permission.READ_EXTERNAL_STORAGE.equals(perm)
                                        || android.Manifest.permission.READ_MEDIA_IMAGES.equals(perm)
                                        || android.Manifest.permission.READ_MEDIA_VIDEO.equals(perm)
                                        || android.Manifest.permission.READ_MEDIA_AUDIO.equals(perm)) cat = "storage";
                                else if (android.Manifest.permission.READ_SMS.equals(perm)
                                        || android.Manifest.permission.SEND_SMS.equals(perm)
                                        || android.Manifest.permission.RECEIVE_SMS.equals(perm)) cat = "sms";
                                else if (android.Manifest.permission.CALL_PHONE.equals(perm)
                                        || android.Manifest.permission.READ_CALL_LOG.equals(perm)) cat = "phone";
                                if (cat != null && seen.add(cat)) {
                                    granted.put(cat);
                                }
                            }
                        }
                        for (String access : specialAccess.read(pi)) granted.put(access);
                        results.put(pkgKey, granted);
                    } catch (Exception ignored) {}
                }
                JSObject ret = new JSObject();
                ret.put("permissions", results);
                ret.put("auditedCount", targets.size());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Permission audit failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void pingHost(PluginCall call) {
        String host = call.getString("host", "");
        if (!PingOutputParser.isValidHost(host)) {
            call.reject("Invalid host");
            return;
        }
        networkExecutor.execute(() -> {
            try {
                call.resolve(NetworkDiagnosticsHelper.ping(host));
            } catch (Exception e) {
                call.reject("Ping failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void getWifiDiagnostics(PluginCall call) {
        networkExecutor.execute(() -> {
            try {
                Context ctx = getContext();
                if (ctx == null) {
                    call.reject("Context unavailable");
                    return;
                }
                call.resolve(NetworkDiagnosticsHelper.collectWifiDiagnostics(ctx));
            } catch (Exception e) {
                call.reject("Wi-Fi diagnostics failed: " + e.getMessage());
            }
        });
    }

    // Helper: URL encode string
    private String encodeUrl(String s) {
        try {
            return java.net.URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }
}
