package com.stitch.iris.launcher;

import android.accessibilityservice.AccessibilityService;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.SweepGradient;
import android.graphics.drawable.GradientDrawable;
import android.hardware.HardwareBuffer;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.TypedValue;
import android.view.Choreographer;
import android.view.Display;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class IrisFloatingCopilot {

    private static final String TAG = "IrisFloatingCopilot";
    public static final String PREFS_NAME = "iris_copilot_prefs";
    public static final String KEY_ENABLED = "copilot_enabled";
    public static final String KEY_OPACITY = "copilot_opacity";
    public static final String KEY_TIMEOUT_SEC = "copilot_timeout_sec";
    public static final String KEY_SHOW_ON_HOME = "copilot_show_on_home";
    public static final String KEY_PILL_SIZE = "copilot_pill_size";
    public static final String KEY_EDGE_SIDE = "copilot_edge_side";
    public static final String KEY_AUTO_KEYBOARD = "copilot_auto_keyboard";
    public static final String KEY_ONLY_TYPING = "copilot_only_typing";
    public static final String KEY_USER_STYLE = "copilot_user_style";
    public static final String KEY_PERSONA_MODE = "copilot_persona_mode";
    public static final String KEY_USER_BIO = "copilot_user_bio";
    public static final String KEY_CLIPBOARD_TRIGGER = "copilot_clipboard_trigger";
    public static final String KEY_AUTO_CHAT_SUGGEST = "copilot_auto_chat_suggest";
    private static final String KEY_BACKEND = "copilot_backend";
    private static final String KEY_API_KEY = "copilot_api_key";
    private static final String KEY_GEMINI_KEY = "copilot_gemini_key";
    private static final String KEY_GROQ_KEY = "copilot_groq_key";
    private static final String KEY_MODEL = "copilot_model";
    private static final String KEY_GROQ_MODEL = "copilot_groq_model";
    public static final String KEY_MEMORY_VAULT = "copilot_long_term_memory_v1";
    public static final String KEY_CONVERSATION_HISTORY = "copilot_conversation_history_v1";
    public static final String KEY_CONTACT_DOSSIERS = "copilot_contact_dossiers_v1";
    public static final String KEY_CONTACT_TONE_MAP = "copilot_contact_tone_map_v1";
    public static final String KEY_SAVED_TASKS = "copilot_extracted_tasks_v1";
    public static final String KEY_SAVED_NOTES = "copilot_saved_notes_v1";
    public static final String KEY_ACTIVATION_MODE = "copilot_activation_mode";
    public static final String KEY_SHAKE_SENSITIVITY = "copilot_shake_sensitivity";

    private static final Pattern TIME_MENTION_PATTERN = Pattern.compile("(?i)\\b(?:at\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b");

    private static final Pattern OTP_PATTERN = Pattern.compile("(?i)(?:otp|code|pin|verification|passcode|auth)[^0-9]{0,20}\\b(\\d{4,8})\\b|\\b(\\d{4,8})\\b[^0-9]{0,20}(?:is your|verification|otp|code)");
    private static final Pattern URL_PATTERN = Pattern.compile("https?://[^\\s\"<>()]+");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");
    private static final Pattern PHONE_PATTERN = Pattern.compile("(?:\\+\\d{1,3}[\\s-]?)?(?:\\(\\d{2,4}\\)|\\d{2,4})[\\s.-]?\\d{3,4}[\\s.-]?\\d{3,4}");
    private static final Pattern COMPOSE_INTENT_PATTERN = Pattern.compile("(?i)^(?:write|tell|reply|compose|draft|message|email|say|send|text|let\\s+\\w+\\s+know|ask\\s+\\w+\\s+to)\\b");
    private static final Pattern CHAT_TIMESTAMP_NOISE_PATTERN = Pattern.compile("(?i)^(?:\\d{1,2}:\\d{2}(?:\\s*[ap]m)?(?:\\s*[✓✔•editedreadseen]*)?|delivered|read|seen|sent|edited|typing\\.{0,3}|online|active\\s+now|last\\s+seen.*|tap\\s+here\\s+for\\s+contact\\s+info.*|end-to-end\\s+encrypted.*|message\\.{0,3}|type\\s+a\\s+message\\.{0,3}|write\\s+a\\s+message\\.{0,3}|reply\\.{0,3}|add\\s+a\\s+caption\\.{0,3}|back|navigate\\s+up|voice\\s+message|emoji|attach|camera|more\\s+options|call|video\\s+call|audio\\s+call|search|mute|pinned\\s+message)$");
    private static final Pattern CHAT_DATE_DIVIDER_PATTERN = Pattern.compile("(?i)^(?:today|yesterday|\\d+\\s+unread\\s+messages?|unread\\s+messages?|new\\s+messages?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+\\d{1,2}(?:,?\\s+\\d{4})?)$");
    private static final Pattern TOPIC_CLOSURE_PATTERN = Pattern.compile("(?i)^(?:ok(?:ay)?|k+|done|got\\s+it|noted|thanks(?:\\s+a\\s+lot|\\s+bro|\\s+man|\\s+yaar)?|thank\\s+you(?:\\s+so\\s+much)?|thx|tysm|sounds\\s+good|all\\s+good|cool|alright|perfect|great(?:\\s+thanks)?|awesome|nice|sure(?:\\s+thing)?|no\\s+problem|np|welcome|you're\\s+welcome|see\\s+ya|see\\s+you(?:\\s+soon|\\s+later|\\s+tomorrow)?|bye+|good\\s+night|gn|take\\s+care|tc|haan\\s+ok|theek\\s+hai|accha\\s+ok|👍+|🙏+|✅+|👌+|❤️+)[.!\\s👍🙏✅👌]*$");
    private static final Pattern NEW_TOPIC_OPENER_PATTERN = Pattern.compile("(?i)^(?:btw\\b|by\\s+the\\s+way\\b|also\\b|anyway\\b|on\\s+another\\s+note\\b|quick\\s+question\\b|one\\s+more\\s+thing\\b|hey\\b|hi\\b|hello\\b|yo\\b|listen\\b|sun\\b|suno\\b|bhai\\s+ek\\s+baat\\b|good\\s+morning\\b|good\\s+evening\\b|gm\\b|are\\s+you\\s+free\\b|what\\s+are\\s+you\\s+doing\\b|where\\s+are\\s+you\\b).*");
    private static final Pattern TRAILING_TIME_CLEANER = Pattern.compile("\\s+\\d{1,2}:\\d{2}(?:\\s*[aApP][mM])?(?:\\s*[✓✔]+)?$");

    private static IrisFloatingCopilot instance;
    private final AccessibilityService service;
    private final WindowManager windowManager;
    private final Handler mainHandler;
    private final ExecutorService executor;

    private boolean isEnabled = true;
    private int pillOpacity = 55;
    private int timeoutSec = 3;
    private boolean showOnHome = false;
    private String pillSize = "NORMAL";
    private String edgeSide = "RIGHT";
    private boolean autoKeyboard = true;
    private boolean onlyWhenTyping = false;
    private String userStyle = "NATURAL";
    private String personaMode = "AUTO";
    private String userBio = "";
    private boolean clipboardTrigger = true;
    private boolean autoChatSuggest = true;
    private boolean interviewListenTrigger = false;

    // Auto Side Chat Suggestion Box state
    private LinearLayout autoSuggestView;
    private LinearLayout autoSuggestExpandedWrap;
    private LinearLayout autoSuggestList;
    private LinearLayout autoSuggestActionsRow;
    private LinearLayout autoSuggestVibeRow;
    private TextView autoSuggestHeaderLabel;
    private TextView autoSuggestPeekTab;
    private TextView autoSuggestTuckBtn;
    private final Map<String, TextView> autoSuggestVibeBtns = new LinkedHashMap<>();
    private String autoSuggestVibe = "AUTO"; // AUTO, CHILL, PRO, WITTY
    private boolean isAutoSuggestCollapsed = false;
    private GradientDrawable autoSuggestBg;
    private WindowManager.LayoutParams autoSuggestParams;
    private boolean isAutoSuggestAttached = false;
    private boolean isAutoSuggestEvalScheduled = false;
    private boolean isAutoSuggestInFlight = false;
    private int autoSuggestNoInputCount = 0;
    private long lastAutoSuggestEvalMs = 0L;
    private String lastAutoSuggestKey = "";
    private String dismissedAutoSuggestKey = "";
    private final List<String> cachedAutoSuggestReplies = new ArrayList<>();
    private final java.util.concurrent.atomic.AtomicInteger autoSuggestSeq = new java.util.concurrent.atomic.AtomicInteger(0);
    private final Runnable autoSuggestCheckRunnable = () -> {
        isAutoSuggestEvalScheduled = false;
        evaluateAutoChatSuggestion();
    };

    private boolean isPillAttached = false;
    private boolean isCardAttached = false;
    private boolean hasActiveDraft = false;
    private String currentPackage = "";
    private String lastForegroundAppPackage = "";
    private long lastSystemUiOverlayTimestamp = 0L;
    private String currentAppLabel = "";
    private String currentScreenMode = "GENERAL";

    private View pillView;
    private TextView pillIconText;
    private GradientDrawable pillBgDrawable;
    private WindowManager.LayoutParams pillParams;
    private View cardView;
    private LinearLayout cardInnerLayout;
    private GradientDrawable cardBgDrawable;
    private WindowManager.LayoutParams cardParams;

    private final Runnable autoHideRunnable = () -> {
        if (!isCardAttached && isPillAttached) {
            hidePill();
        }
    };

    private TextView cardTitle;
    private TextView modeBadgeView;
    private TextView cardSubTitle;
    private TextView contextPreviewView;
    private HorizontalScrollView entitiesScroll;
    private LinearLayout entitiesBar;
    private LinearLayout quickActionsBar;
    private LinearLayout moreToolsGrid;
    private HorizontalScrollView replyFilterScroll;
    private LinearLayout replyFilterRow;
    private LinearLayout resultsContainer;
    private EditText customQuestionInput;
    private TextView voiceMicBtn;
    private String replyFilter = "AUTO";
    private String lastActiveAction = "REPLY";
    private final List<TextView> replyFilterChipViews = new ArrayList<>();
    private View loadingIndicator;

    private AccessibilityNodeInfo lastTargetInputNode;
    private AccessibilityNodeInfo lastSendButtonNode;
    private String lastExtractedContext = "";
    private String lastAiResponse = "";
    private String lastInternalClipboard = "";
    private String latestExternalClipboard = "";
    private final Set<String> deepScanBuffer = new LinkedHashSet<>();
    private SpeechRecognizer speechRecognizer;
    private boolean isVoiceListening = false;
    private android.content.BroadcastReceiver lockStateReceiver;

    // 120Hz In-App IRIS Top Bar (Dynamic Island Notch) Screen-Reading Assistant state
    private FrameLayout auroraOverlayRoot;
    private LinearLayout topIslandCard;
    private GradientDrawable topIslandBg;
    private LinearLayout topIslandBodyBay;
    private TextView topIslandClockText;
    private WindowManager.LayoutParams auroraParams;
    private boolean isAuroraAttached = false;
    private long lastAuroraShownAtMs = 0L;
    private int auroraModeState = 0; // 0 = LISTENING, 1 = THINKING, 2 = SPEAKING, 3 = IDLE
    private float auroraVoiceLevel = 0f;
    private TextView auroraStatusBadge;
    private TextView auroraUserTranscriptView;
    private TextView auroraAiResponseView;
    private TextView auroraMicButton;
    private TextView auroraInjectButton;
    private String lastAuroraDraftReply = "";
    private ScreenContextData lastAuroraScreenContext;
    private SpeechRecognizer auroraSpeechRecognizer;
    private boolean isAuroraListening = false;
    private TextToSpeech auroraTts;
    private boolean isAuroraTtsReady = false;
    private int auroraFollowupCount = 0;
    private Choreographer.FrameCallback topIslandSpringCallback = null;
    private float islandCurW = 204f;
    private float islandCurH = 36f;
    private float islandCurR = 20f;
    private float islandCurSx = 1f;
    private float islandCurSy = 1f;
    private float islandVelW = 0f;
    private float islandVelH = 0f;
    private float islandVelR = 0f;
    private float islandVelSx = 0f;
    private float islandVelSy = 0f;

    // System-Wide Wrist Shake Sensor state (works across all apps & IRIS Home)
    private volatile String activationMode = "SYSTEM_ASSIST";
    private volatile String shakeSensitivity = "NORMAL";
    private volatile boolean isDeviceLocked = false;
    private ClipboardManager.OnPrimaryClipChangedListener clipboardListener;
    private SensorManager sensorManager;
    private Sensor accelerometerSensor;
    private boolean isUsingLinearAcceleration = false;
    private boolean isShakeSensorRegistered = false;
    private float lastAccel = SensorManager.GRAVITY_EARTH;
    private float currentAccel = SensorManager.GRAVITY_EARTH;
    private float shakeFiltered = 0f;
    private int shakePeakCount = 0;
    private long firstShakePeakMs = 0L;
    private long lastShakeTriggerMs = 0L;

    private final SensorEventListener wristShakeListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent event) {
            if (event == null || event.values == null || event.values.length < 3) return;
            if (!"WRIST_SHAKE".equalsIgnoreCase(activationMode) || isDeviceLocked) return;

            float x = event.values[0];
            float y = event.values[1];
            float z = event.values[2];
            float mag = (float) Math.sqrt(x * x + y * y + z * z);
            if (isUsingLinearAcceleration) {
                shakeFiltered = shakeFiltered * 0.55f + mag * 0.45f;
            } else {
                lastAccel = currentAccel;
                currentAccel = mag;
                float delta = currentAccel - lastAccel;
                shakeFiltered = shakeFiltered * 0.82f + delta;
            }

            float threshold;
            int requiredPeaks;
            if ("LIGHT".equalsIgnoreCase(shakeSensitivity)) {
                threshold = isUsingLinearAcceleration ? 9.5f : 8.5f;
                requiredPeaks = 1;
            } else if ("FIRM".equalsIgnoreCase(shakeSensitivity)) {
                threshold = isUsingLinearAcceleration ? 16.0f : 14.5f;
                requiredPeaks = 2;
            } else {
                threshold = isUsingLinearAcceleration ? 12.2f : 11.2f;
                requiredPeaks = 2;
            }

            if (Math.abs(shakeFiltered) > threshold) {
                long now = System.currentTimeMillis();
                if (now - lastShakeTriggerMs < 1600L) return;
                if (now - firstShakePeakMs > 780L) {
                    shakePeakCount = 0;
                    firstShakePeakMs = now;
                }
                if (now - firstShakePeakMs == 0L || (now - firstShakePeakMs >= 90L)) {
                    shakePeakCount++;
                    firstShakePeakMs = now;
                }
                if (shakePeakCount >= requiredPeaks) {
                    shakePeakCount = 0;
                    shakeFiltered = 0f;
                    lastShakeTriggerMs = now;
                    triggerUniversalWristShakeAssistant();
                }
            }
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    public static boolean isScreenLocked(Context ctx) {
        if (ctx == null) return true;
        try {
            android.app.KeyguardManager km = (android.app.KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                if (km.isKeyguardLocked()) return true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1 && km.isDeviceLocked()) return true;
            }
            android.os.PowerManager pm = (android.os.PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) return true;
        } catch (Exception ignored) {}
        return false;
    }

    public static synchronized void initialize(AccessibilityService service) {
        if (instance != null && instance.service != service) {
            try {
                instance.cleanup();
            } catch (Exception ignored) {}
            instance = null;
        }
        if (instance == null) {
            instance = new IrisFloatingCopilot(service);
        }
    }

    public static IrisFloatingCopilot getInstance() {
        return instance;
    }

    public static synchronized void destroy() {
        if (instance != null) {
            instance.cleanup();
            instance = null;
        }
    }

    private IrisFloatingCopilot(AccessibilityService service) {
        this.service = service;
        this.windowManager = (WindowManager) service.getSystemService(Context.WINDOW_SERVICE);
        this.mainHandler = new Handler(Looper.getMainLooper());
        this.executor = Executors.newFixedThreadPool(2);
        this.isDeviceLocked = isScreenLocked(service);

        loadSettingsFromPrefs();
        createPillView();
        createCardView();
        createAutoSuggestView();
        createAuroraOverlayView();
        initAuroraTts();
        updateVisualStyles();
        registerClipboardTrigger();
        registerLockStateReceiver();
        updateWristShakeSensorState();
    }

    private void registerLockStateReceiver() {
        try {
            lockStateReceiver = new android.content.BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null || intent.getAction() == null) return;
                    String act = intent.getAction();
                    if (Intent.ACTION_SCREEN_OFF.equals(act) || isScreenLocked(service)) {
                        isDeviceLocked = true;
                        mainHandler.post(() -> {
                            hideAuroraScreenOverlay();
                            hideAutoSuggestBox();
                            hideCard();
                            hidePill();
                            unregisterWristShakeSensor();
                        });
                    } else if (Intent.ACTION_SCREEN_ON.equals(act) || Intent.ACTION_USER_PRESENT.equals(act)) {
                        isDeviceLocked = isScreenLocked(service);
                        mainHandler.post(IrisFloatingCopilot.this::updateWristShakeSensorState);
                    }
                }
            };
            android.content.IntentFilter filter = new android.content.IntentFilter();
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_SCREEN_ON);
            filter.addAction(Intent.ACTION_USER_PRESENT);
            androidx.core.content.ContextCompat.registerReceiver(
                    service,
                    lockStateReceiver,
                    filter,
                    androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED
            );
        } catch (Exception ignored) {}
    }

    private boolean isTransientSystemOrKeyboardPackage(String pkg) {
        if (pkg == null || pkg.isEmpty()) return true;
        String lower = pkg.toLowerCase();
        return lower.equals("com.android.systemui")
                || lower.contains("inputmethod")
                || lower.contains("honeyboard")
                || lower.contains("gboard")
                || lower.contains("swiftkey")
                || lower.contains("keyboard")
                || lower.contains("cocktailbarservice")
                || lower.contains("permissioncontroller")
                || lower.contains("packageinstaller")
                || lower.contains("biometrics")
                || lower.contains("security.enhancer")
                || lower.equals("android");
    }

    private boolean isBlockedNonCopilotApp(String pkg) {
        if (pkg == null || pkg.isEmpty()) return true;
        if (pkg.equals(service.getPackageName())) return true;
        String lower = pkg.toLowerCase();
        // Launchers & System Utilities
        if (lower.contains("launcher") || lower.contains("miui.home") || lower.contains("systemui")
                || lower.contains("settings") || lower.contains("vending") || lower.contains("galaxyapps")
                || lower.contains("camera") || lower.contains("gallery") || lower.contains("photos")
                || lower.contains("deskclock") || lower.contains(".clock") || lower.contains("calculator")
                || lower.contains("dialer") || lower.contains("incallui") || lower.contains("contacts")
                || lower.contains("myfiles") || lower.contains("filemanager") || lower.contains("weather")
                || lower.contains("authenticator")) {
            return true;
        }
        // Video, Music & Media Streaming Apps
        if (lower.contains("youtube") || lower.contains("spotify") || lower.contains("netflix")
                || lower.contains("avod") || lower.contains("primevideo") || lower.contains("hotstar")
                || lower.contains("jiocinema") || lower.contains("jiobeats") || lower.contains("jiosaavn")
                || lower.contains("gaana") || lower.contains("wynk") || lower.contains("soundcloud")
                || lower.contains("apple.android.music") || lower.contains("shazam") || lower.contains("vlc")
                || lower.contains("videoplayer") || lower.contains("mxtech") || lower.contains("plex")
                || lower.contains("twitch") || lower.contains("tiktok") || lower.contains("musically")) {
            return true;
        }
        // Shopping, E-Commerce, Food Delivery, Ride & Travel Apps
        if (lower.contains("amazon.mshop") || lower.contains("in.amazon") || lower.contains("windowshop")
                || lower.contains("flipkart") || lower.contains("myntra") || lower.contains("meesho")
                || lower.contains("ajio") || lower.contains("nykaa") || lower.contains("tatacliq")
                || lower.contains("ebay") || lower.contains("alibaba") || lower.contains("aliexpress")
                || lower.contains("shein") || lower.contains("temu") || lower.contains("swiggy")
                || lower.contains("zomato") || lower.contains("blinkit") || lower.contains("grofers")
                || lower.contains("zepto") || lower.contains("bigbasket") || lower.contains("dunzo")
                || lower.contains("ubercab") || lower.contains("olacabs") || lower.contains("rapido")
                || lower.contains("makemytrip") || lower.contains("goibibo") || lower.contains("irctc")
                || lower.contains("booking") || lower.contains("airbnb") || lower.contains("apps.maps")
                || lower.contains("waze")) {
            return true;
        }
        // Banking, UPI & Payment Apps
        if (lower.contains("paisa.user") || lower.contains("phonepe") || lower.contains("paytm")
                || lower.contains("bharatpe") || lower.contains("cred") || lower.contains("freecharge")
                || lower.contains("mobikwik") || lower.contains("paypal") || lower.contains("binance")
                || lower.contains("coinbase") || lower.contains("zerodha") || lower.contains("groww")
                || lower.contains("upstox") || lower.contains("bank") || lower.contains("upi")) {
            return true;
        }
        return false;
    }

    private boolean isCopilotTargetApp(String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        if (isTransientSystemOrKeyboardPackage(pkg)) return false;
        if (isBlockedNonCopilotApp(pkg)) return false;
        return true;
    }

    private void registerClipboardTrigger() {
        try {
            ClipboardManager cm = (ClipboardManager) service.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                if (clipboardListener != null) {
                    try { cm.removePrimaryClipChangedListener(clipboardListener); } catch (Exception ignored) {}
                }
                clipboardListener = () -> {
                    if (!isEnabled || !clipboardTrigger || isDeviceLocked || isScreenLocked(service)) return;
                    if (isForegroundIrisHome()) return;
                    try {
                        ClipData clip = cm.getPrimaryClip();
                        if (clip != null && clip.getItemCount() > 0) {
                            CharSequence cs = clip.getItemAt(0).getText();
                            String copied = cs != null ? cs.toString().trim() : "";
                            if (copied.length() > 3 && !copied.equals(lastInternalClipboard)) {
                                latestExternalClipboard = copied;
                                mainHandler.post(() -> showClipboardSuperPortal(copied));
                            }
                        }
                    } catch (Exception ignored) {}
                };
                cm.addPrimaryClipChangedListener(clipboardListener);
            }
        } catch (Exception ignored) {}
    }

    private void loadSettingsFromPrefs() {
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        this.isEnabled = prefs.getBoolean(KEY_ENABLED, true);
        this.pillOpacity = Math.max(15, Math.min(95, prefs.getInt(KEY_OPACITY, 55)));
        this.timeoutSec = Math.max(0, prefs.getInt(KEY_TIMEOUT_SEC, 3));
        this.showOnHome = false;
        this.pillSize = prefs.getString(KEY_PILL_SIZE, "NORMAL");
        this.edgeSide = prefs.getString(KEY_EDGE_SIDE, "RIGHT");
        this.autoKeyboard = prefs.getBoolean(KEY_AUTO_KEYBOARD, true);
        this.onlyWhenTyping = prefs.getBoolean(KEY_ONLY_TYPING, false);
        this.userStyle = prefs.getString(KEY_USER_STYLE, "NATURAL");
        this.personaMode = prefs.getString(KEY_PERSONA_MODE, "AUTO");
        this.userBio = prefs.getString(KEY_USER_BIO, "");
        this.clipboardTrigger = prefs.getBoolean(KEY_CLIPBOARD_TRIGGER, true);
        this.autoChatSuggest = prefs.getBoolean(KEY_AUTO_CHAT_SUGGEST, true);
        this.activationMode = prefs.getString(KEY_ACTIVATION_MODE, "SYSTEM_ASSIST");
        this.shakeSensitivity = prefs.getString(KEY_SHAKE_SENSITIVITY, "NORMAL");
    }

    public static void syncActivationConfig(Context context, String mode, String sensitivity) {
        if (context == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor ed = prefs.edit();
            if (mode != null && !mode.isEmpty()) ed.putString(KEY_ACTIVATION_MODE, mode);
            if (sensitivity != null && !sensitivity.isEmpty()) ed.putString(KEY_SHAKE_SENSITIVITY, sensitivity);
            ed.apply();
            IrisFloatingCopilot copilot = getInstance();
            if (copilot != null) {
                if (mode != null && !mode.isEmpty()) copilot.activationMode = mode;
                if (sensitivity != null && !sensitivity.isEmpty()) copilot.shakeSensitivity = sensitivity;
                copilot.mainHandler.post(copilot::updateWristShakeSensorState);
            }
        } catch (Exception ignored) {}
    }

    private void updateWristShakeSensorState() {
        if ("WRIST_SHAKE".equalsIgnoreCase(activationMode) && !isScreenLocked(service)) {
            registerWristShakeSensor();
        } else {
            unregisterWristShakeSensor();
        }
    }

    private void registerWristShakeSensor() {
        if (isShakeSensorRegistered) return;
        try {
            if (sensorManager == null) {
                sensorManager = (SensorManager) service.getSystemService(Context.SENSOR_SERVICE);
            }
            if (sensorManager != null && accelerometerSensor == null) {
                Sensor linAcc = sensorManager.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION);
                if (linAcc != null) {
                    accelerometerSensor = linAcc;
                    isUsingLinearAcceleration = true;
                } else {
                    accelerometerSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
                    isUsingLinearAcceleration = false;
                }
            }
            if (sensorManager != null && accelerometerSensor != null) {
                sensorManager.registerListener(wristShakeListener, accelerometerSensor, SensorManager.SENSOR_DELAY_NORMAL, 150_000);
                isShakeSensorRegistered = true;
            }
        } catch (Exception ignored) {}
    }

    private void unregisterWristShakeSensor() {
        if (!isShakeSensorRegistered) return;
        try {
            if (sensorManager != null) {
                sensorManager.unregisterListener(wristShakeListener);
            }
        } catch (Exception ignored) {
        } finally {
            isShakeSensorRegistered = false;
        }
    }

    private void triggerUniversalWristShakeAssistant() {
        mainHandler.post(() -> {
            if (isScreenLocked(service)) return;
            try {
                Vibrator vib = (Vibrator) service.getSystemService(Context.VIBRATOR_SERVICE);
                if (vib != null && vib.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vib.vibrate(VibrationEffect.createOneShot(45, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        vib.vibrate(45);
                    }
                }
            } catch (Exception ignored) {}

            if (isForegroundIrisHome()) {
                hideAuroraScreenOverlay();
                LauncherPlugin.onVoiceAssistTriggered();
            } else {
                showAuroraScreenOverlay();
            }
        });
    }

    public void reloadSettings() {
        mainHandler.post(() -> {
            loadSettingsFromPrefs();
            updateVisualStyles();
            if (!isEnabled) {
                hidePill();
                hideCard();
                hideAutoSuggestBox();
            } else {
                if (!autoChatSuggest) hideAutoSuggestBox();
                syncKeyboardState(null, false);
            }
        });
    }

    private int getPillWidthDp() {
        if ("COMPACT".equalsIgnoreCase(pillSize)) return 46;
        if ("LARGE".equalsIgnoreCase(pillSize)) return 64;
        return 54;
    }

    private int getPillHeightDp() {
        if ("COMPACT".equalsIgnoreCase(pillSize)) return 64;
        if ("LARGE".equalsIgnoreCase(pillSize)) return 88;
        return 76;
    }

    private void applyEdgeTabCornerRadii(boolean isLeft) {
        if (pillBgDrawable == null) return;
        pillBgDrawable.setColor(Color.TRANSPARENT);
        pillBgDrawable.setStroke(0, Color.TRANSPARENT);
    }

    private void updateVisualStyles() {
        boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        if (pillBgDrawable != null) {
            applyEdgeTabCornerRadii(isLeft);
        }
        int cardOpacity = Math.max(60, Math.min(95, pillOpacity + 28));
        int cardAlpha = (int) (cardOpacity / 100.0f * 255);
        if (cardBgDrawable != null) {
            cardBgDrawable.setColor(Color.argb(cardAlpha, 4, 8, 22));
            cardBgDrawable.setStroke(dpToPx(0.8f), Color.parseColor("#24FFFFFF"));
        }

        if (pillParams != null) {
            pillParams.width = dpToPx(getPillWidthDp());
            pillParams.height = dpToPx(getPillHeightDp());
            if (isLeft) {
                pillParams.gravity = Gravity.TOP | Gravity.START;
                pillParams.x = 0;
            } else {
                pillParams.gravity = Gravity.TOP | Gravity.END;
                pillParams.x = 0;
            }
            if (isPillAttached && pillView != null) {
                try {
                    windowManager.updateViewLayout(pillView, pillParams);
                } catch (Exception ignored) {}
            }
        }
        if (pillIconText != null) {
            pillIconText.setText(isLeft ? ">" : "<");
            pillIconText.setTextSize(TypedValue.COMPLEX_UNIT_SP, "COMPACT".equalsIgnoreCase(pillSize) ? 24 : "LARGE".equalsIgnoreCase(pillSize) ? 34 : 28);
        }
    }

    private void scheduleAutoHide() {
        mainHandler.removeCallbacks(autoHideRunnable);
    }

    private void cancelAutoHide() {
        mainHandler.removeCallbacks(autoHideRunnable);
    }

    private long lastEditableSignalMs = 0L;
    private long lastImeEventSignalMs = 0L;
    private boolean wasRealImeWindowOpen = false;

    private boolean isKeyboardIdentifier(String str) {
        if (str == null || str.isEmpty()) return false;
        String lower = str.toLowerCase();
        return lower.contains("inputmethod")
                || lower.contains("honeyboard")
                || lower.contains("gboard")
                || lower.contains("swiftkey")
                || lower.contains("keyboard")
                || lower.contains("touchpal")
                || lower.contains("fleksy")
                || lower.contains("kika")
                || lower.contains("latinime");
    }

    private final Runnable keyboardWatchRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isPillAttached && !isCardAttached && (System.currentTimeMillis() - lastEditableSignalMs > 2500L)) {
                return;
            }
            syncKeyboardState(null, false);
            if (isPillAttached || (System.currentTimeMillis() - lastEditableSignalMs <= 2500L)) {
                mainHandler.postDelayed(this, 320L);
            }
        }
    };

    private final Runnable followup120Runnable = () -> syncKeyboardState(null, false);
    private final Runnable followup280Runnable = () -> syncKeyboardState(null, false);
    private final Runnable followup550Runnable = () -> syncKeyboardState(null, false);
    private final Runnable followup950Runnable = () -> syncKeyboardState(null, false);

    private void scheduleFollowupSync() {
        mainHandler.removeCallbacks(followup120Runnable);
        mainHandler.removeCallbacks(followup280Runnable);
        mainHandler.removeCallbacks(followup550Runnable);
        mainHandler.removeCallbacks(followup950Runnable);
        mainHandler.postDelayed(followup120Runnable, 120L);
        mainHandler.postDelayed(followup280Runnable, 280L);
        mainHandler.postDelayed(followup550Runnable, 550L);
        mainHandler.postDelayed(followup950Runnable, 950L);
    }

    public void onAccessibilitySignal(int eventType, String evtPkg, boolean isEditableSignal) {
        long now = System.currentTimeMillis();
        if (evtPkg != null && !evtPkg.isEmpty()) {
            if (isKeyboardIdentifier(evtPkg)) {
                lastImeEventSignalMs = now;
            } else if (!isTransientSystemOrKeyboardPackage(evtPkg) && !evtPkg.equals(service.getPackageName())) {
                if (!evtPkg.equals(this.currentPackage)) {
                    deepScanBuffer.clear();
                }
                this.currentPackage = evtPkg;
                this.lastForegroundAppPackage = evtPkg;
            }
        }
        if (isEditableSignal) {
            lastEditableSignalMs = now;
        }
        syncKeyboardState(evtPkg, isEditableSignal);
        if (eventType != android.view.accessibility.AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED || isEditableSignal) {
            scheduleFollowupSync();
        }
    }

    public void syncKeyboardState(String hintPackage, boolean hasEditableFocusHint) {
        mainHandler.post(() -> {
            if (!isEnabled || isScreenLocked(service)) {
                hidePill();
                hideCard();
                return;
            }

            long now = System.currentTimeMillis();
            if (hasEditableFocusHint) {
                lastEditableSignalMs = now;
            }
            if (hintPackage != null && isKeyboardIdentifier(hintPackage)) {
                lastImeEventSignalMs = now;
            }

            DisplayMetrics dm = service.getResources().getDisplayMetrics();
            int screenHeight = dm.heightPixels > 0 ? dm.heightPixels : 2340;

            boolean realImeWindowOpen = false;
            boolean adjustedAppWindowForIme = false;
            boolean focusedEditableAboveIme = false;
            boolean notificationShadeOpen = false;
            String detectedAppPkg = "";
            Rect imeBounds = new Rect();
            Rect primaryAppBounds = new Rect();
            int appWindowCount = 0;

            if (hintPackage != null && !hintPackage.isEmpty()
                    && !isTransientSystemOrKeyboardPackage(hintPackage)
                    && !hintPackage.equals(service.getPackageName())) {
                detectedAppPkg = hintPackage;
            }

            try {
                List<AccessibilityWindowInfo> windows = service.getWindows();
                if (windows != null) {
                    for (AccessibilityWindowInfo w : windows) {
                        if (w == null) continue;
                        int type = w.getType();
                        Rect wb = new Rect();
                        w.getBoundsInScreen(wb);

                        // Sensor 1: TYPE_INPUT_METHOD window
                        if (type == AccessibilityWindowInfo.TYPE_INPUT_METHOD && wb.height() > dpToPx(50)) {
                            realImeWindowOpen = true;
                            imeBounds.set(wb);
                        }

                        // Sensor 2: Window title matches keyboard (works on API 24+ even when w.getRoot() is null)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                            CharSequence wTitle = w.getTitle();
                            if (wTitle != null && isKeyboardIdentifier(wTitle.toString()) && wb.height() > dpToPx(50)) {
                                realImeWindowOpen = true;
                                if (imeBounds.isEmpty()) imeBounds.set(wb);
                            }
                        }

                        AccessibilityNodeInfo wRoot = w.getRoot();
                        String wPkg = (wRoot != null && wRoot.getPackageName() != null)
                                ? wRoot.getPackageName().toString()
                                : "";
                        if (!wPkg.isEmpty()) {
                            String lowerWPkg = wPkg.toLowerCase();
                            if (isKeyboardIdentifier(lowerWPkg) && wb.height() > dpToPx(50)) {
                                realImeWindowOpen = true;
                                if (imeBounds.isEmpty()) imeBounds.set(wb);
                            } else if (lowerWPkg.equals("com.android.systemui")
                                    && w.isFocused() && w.isActive()
                                    && wb.top <= dpToPx(10) && wb.height() > (screenHeight * 3 / 4)) {
                                notificationShadeOpen = true;
                            } else if (type == AccessibilityWindowInfo.TYPE_APPLICATION
                                    && !isTransientSystemOrKeyboardPackage(wPkg)) {
                                appWindowCount++;
                                if (!wPkg.equals(service.getPackageName())) {
                                    if (detectedAppPkg.isEmpty() || w.isActive() || w.isFocused()) {
                                        detectedAppPkg = wPkg;
                                    }
                                    if (primaryAppBounds.isEmpty() || w.isActive()) {
                                        primaryAppBounds.set(wb);
                                    }
                                } else if (detectedAppPkg.isEmpty() && MainActivity.isIrisHomeResumed && (w.isActive() || w.isFocused())) {
                                    detectedAppPkg = wPkg;
                                }
                            }
                        } else if (type == AccessibilityWindowInfo.TYPE_APPLICATION && wb.height() > dpToPx(200)) {
                            appWindowCount++;
                            if (primaryAppBounds.isEmpty()) {
                                primaryAppBounds.set(wb);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}

            // Sensor 3: Application window bottom compressed by adjustResize keyboard
            if (!realImeWindowOpen && appWindowCount == 1 && !primaryAppBounds.isEmpty()) {
                int bottomGap = screenHeight - primaryAppBounds.bottom;
                if (primaryAppBounds.top < dpToPx(140) && bottomGap > dpToPx(170) && bottomGap < (screenHeight * 2 / 3)) {
                    adjustedAppWindowForIme = true;
                    if (imeBounds.isEmpty()) {
                        imeBounds.set(0, primaryAppBounds.bottom, dm.widthPixels, screenHeight);
                    }
                }
            }

            if (detectedAppPkg.isEmpty()) {
                try {
                    AccessibilityNodeInfo activeRoot = service.getRootInActiveWindow();
                    if (activeRoot != null && activeRoot.getPackageName() != null) {
                        String rootPkg = activeRoot.getPackageName().toString();
                        if (isKeyboardIdentifier(rootPkg)) {
                            realImeWindowOpen = true;
                        } else if (!isTransientSystemOrKeyboardPackage(rootPkg)) {
                            if (!rootPkg.equals(service.getPackageName()) || (MainActivity.isIrisHomeResumed && this.currentPackage.isEmpty())) {
                                detectedAppPkg = rootPkg;
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }

            // Sensor 4: Focused editable input node (O(1) framework lookup)
            Rect focusedEditBounds = new Rect();
            boolean hasFocusedEditableNode = false;
            try {
                AccessibilityNodeInfo focusedInput = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                if (focusedInput != null) {
                    CharSequence fCls = focusedInput.getClassName();
                    boolean isEdit = focusedInput.isEditable()
                            || (fCls != null && fCls.toString().toLowerCase().contains("edittext"));
                    if (isEdit && focusedInput.isVisibleToUser()) {
                        hasFocusedEditableNode = true;
                        focusedInput.getBoundsInScreen(focusedEditBounds);
                        if (focusedInput.getPackageName() != null) {
                            String fPkg = focusedInput.getPackageName().toString();
                            if (!isTransientSystemOrKeyboardPackage(fPkg) && !fPkg.equals(service.getPackageName())) {
                                detectedAppPkg = fPkg;
                            }
                        }
                        int editBottomGap = screenHeight - focusedEditBounds.bottom;
                        if (focusedEditBounds.bottom > dpToPx(120) && editBottomGap > dpToPx(165)) {
                            focusedEditableAboveIme = true;
                            if (imeBounds.isEmpty()) {
                                imeBounds.set(0, focusedEditBounds.bottom + dpToPx(8), dm.widthPixels, screenHeight);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}

            if (!detectedAppPkg.isEmpty()) {
                if (!detectedAppPkg.equals(this.currentPackage)) {
                    deepScanBuffer.clear();
                }
                this.currentPackage = detectedAppPkg;
                if (!detectedAppPkg.equals(service.getPackageName())) {
                    this.lastForegroundAppPackage = detectedAppPkg;
                }
            } else if ((realImeWindowOpen || hasFocusedEditableNode)
                    && this.currentPackage.equals(service.getPackageName())
                    && !this.lastForegroundAppPackage.isEmpty()) {
                this.currentPackage = this.lastForegroundAppPackage;
            }

            // Sensor 5: Detect transition when real IME window closes so pill hides immediately
            if (realImeWindowOpen) {
                wasRealImeWindowOpen = true;
            } else if (wasRealImeWindowOpen) {
                wasRealImeWindowOpen = false;
                lastEditableSignalMs = 0L;
                lastImeEventSignalMs = 0L;
            }

            boolean recentEditableOrImeSignal =
                    (hasFocusedEditableNode && (now - lastEditableSignalMs < 2200L))
                    || (now - lastImeEventSignalMs < 1400L);

            boolean keyboardActive = realImeWindowOpen
                    || adjustedAppWindowForIme
                    || focusedEditableAboveIme
                    || recentEditableOrImeSignal;

            if (keyboardActive) {
                notificationShadeOpen = false;
            }

            if (notificationShadeOpen || currentPackage.isEmpty() || !isCopilotTargetApp(currentPackage)) {
                hidePill();
                hideAutoSuggestBox();
                if (notificationShadeOpen || currentPackage.equals(service.getPackageName())) {
                    hideCard();
                }
                return;
            }

            if (autoChatSuggest && "CHAT".equals(detectScreenMode(currentPackage)) && !isCardAttached && !isAuroraAttached) {
                scheduleAutoSuggestEvaluation();
            } else {
                hideAutoSuggestBox();
            }

            if (keyboardActive) {
                // Dock pill 1 full inch (160dp) higher above the top edge of the open keyboard
                int refTop = imeBounds.top > dpToPx(160)
                        ? imeBounds.top
                        : (focusedEditBounds.top > dpToPx(160) ? focusedEditBounds.top : (screenHeight - dpToPx(310)));
                if (pillParams != null && refTop > dpToPx(160)) {
                    int targetY = Math.max(dpToPx(96), refTop - dpToPx(218));
                    if (Math.abs(pillParams.y - targetY) > dpToPx(8)) {
                        pillParams.y = targetY;
                        if (isPillAttached && pillView != null) {
                            try {
                                windowManager.updateViewLayout(pillView, pillParams);
                            } catch (Exception ignored) {}
                        }
                    }
                }
                showPill();
                mainHandler.removeCallbacks(keyboardWatchRunnable);
                mainHandler.postDelayed(keyboardWatchRunnable, 320L);
            } else {
                // Keyboard is closed: hide the pill immediately (keep card open if user already opened card)
                mainHandler.removeCallbacks(keyboardWatchRunnable);
                hidePill();
                if (hasEditableFocusHint) {
                    scheduleFollowupSync();
                }
            }
        });
    }

    public void onIrisHomeResumed() {
        this.currentPackage = service.getPackageName();
        mainHandler.post(() -> {
            if (System.currentTimeMillis() - lastAuroraShownAtMs > 800L) {
                hideAuroraScreenOverlay();
            }
            hidePill();
            hideCard();
            hideAutoSuggestBox();
        });
    }

    public void onPackageChanged(String newPackage) {
        if (newPackage == null || newPackage.isEmpty()) return;
        if (!isTransientSystemOrKeyboardPackage(newPackage)) {
            if (newPackage.equals(service.getPackageName())) {
                // Ignore window events from our own overlays / IrisAssistActivity unless MainActivity is truly resumed
                if (!MainActivity.isIrisHomeResumed) {
                    return;
                }
                this.currentPackage = newPackage;
                if (System.currentTimeMillis() - lastAuroraShownAtMs > 1200L) {
                    mainHandler.post(this::hideAuroraScreenOverlay);
                }
            } else {
                if (!newPackage.equals(this.currentPackage)) {
                    deepScanBuffer.clear();
                }
                this.currentPackage = newPackage;
                this.lastForegroundAppPackage = newPackage;
            }
        } else if (isKeyboardIdentifier(newPackage)) {
            lastImeEventSignalMs = System.currentTimeMillis();
        }
        syncKeyboardState(newPackage, false);
        scheduleFollowupSync();
    }

    public void onUserInputActive() {
        syncKeyboardState(null, true);
    }

    public void onUserInputActive(String eventPackage) {
        syncKeyboardState(eventPackage, true);
    }

    public void setEnabled(boolean enabled) {
        this.isEnabled = enabled;
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ENABLED, enabled).apply();
        mainHandler.post(() -> {
            if (!enabled) {
                hidePill();
                hideCard();
            } else {
                syncKeyboardState(null, false);
            }
        });
    }

    public boolean isEnabled() {
        return isEnabled;
    }

    public static void syncConfig(Context context, String backend, String apiKey, String model) {
        syncConfig(context, backend, apiKey, null, null, model, null);
    }

    public static void syncConfig(Context context, String backend, String apiKey, String geminiKey, String groqKey, String model) {
        syncConfig(context, backend, apiKey, geminiKey, groqKey, model, null);
    }

    public static void syncConfig(Context context, String backend, String apiKey, String geminiKey, String groqKey, String model, String groqModel) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        if (backend != null) editor.putString(KEY_BACKEND, backend);
        if (apiKey != null && !apiKey.isEmpty()) editor.putString(KEY_API_KEY, IrisKeystorePlugin.encryptNative(apiKey));
        if (geminiKey != null && !geminiKey.isEmpty()) editor.putString(KEY_GEMINI_KEY, IrisKeystorePlugin.encryptNative(geminiKey));
        if (groqKey != null && !groqKey.isEmpty()) editor.putString(KEY_GROQ_KEY, IrisKeystorePlugin.encryptNative(groqKey));
        if (model != null && !model.isEmpty()) editor.putString(KEY_MODEL, model);
        if (groqModel != null && !groqModel.isEmpty()) editor.putString(KEY_GROQ_MODEL, groqModel);
        editor.apply();
    }

    private int dpToPx(int dp) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, service.getResources().getDisplayMetrics());
    }

    private int dpToPx(float dp) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, service.getResources().getDisplayMetrics());
    }

    private void createPillView() {
        FrameLayout frame = new FrameLayout(service);
        frame.setClipChildren(false);
        frame.setClipToPadding(false);
        frame.setBackgroundColor(Color.TRANSPARENT);
        int wPx = dpToPx(getPillWidthDp());
        int hPx = dpToPx(getPillHeightDp());
        boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);

        pillBgDrawable = new GradientDrawable();
        applyEdgeTabCornerRadii(isLeft);

        pillIconText = new TextView(service);
        pillIconText.setText(isLeft ? ">" : "<");
        pillIconText.setTextColor(Color.parseColor("#00F2FF"));
        pillIconText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        pillIconText.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        pillIconText.setShadowLayer(dpToPx(9), 0, 0, Color.parseColor("#EE00F2FF"));
        pillIconText.setGravity(Gravity.CENTER);
        pillIconText.setBackgroundColor(Color.TRANSPARENT);
        FrameLayout.LayoutParams textParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        );
        frame.addView(pillIconText, textParams);

        pillParams = new WindowManager.LayoutParams(
                wPx, hPx,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
        );
        pillParams.gravity = isLeft ? (Gravity.TOP | Gravity.START) : (Gravity.TOP | Gravity.END);
        pillParams.x = 0;
        pillParams.y = dpToPx(180);

        frame.setOnTouchListener(new View.OnTouchListener() {
            private int initialX, initialY;
            private float initialTouchX, initialTouchY;
            private long touchStartTime;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        cancelAutoHide();
                        v.setAlpha(1f);
                        initialX = pillParams.x;
                        initialY = pillParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        touchStartTime = System.currentTimeMillis();
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (event.getRawX() - initialTouchX);
                        boolean leftSide = (pillParams.gravity & Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.START;
                        pillParams.x = Math.max(0, leftSide ? (initialX + dx) : (initialX - dx));
                        pillParams.y = initialY + (int) (event.getRawY() - initialTouchY);
                        if (isPillAttached) windowManager.updateViewLayout(pillView, pillParams);
                        return true;

                    case MotionEvent.ACTION_UP:
                        long duration = System.currentTimeMillis() - touchStartTime;
                        float diffX = Math.abs(event.getRawX() - initialTouchX);
                        float diffY = Math.abs(event.getRawY() - initialTouchY);

                        if (duration < 300 && diffX < 24 && diffY < 24) {
                            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                            toggleCard();
                        } else {
                            if (!"FREE".equalsIgnoreCase(edgeSide)) {
                                pillParams.x = 0;
                                if (isPillAttached) windowManager.updateViewLayout(pillView, pillParams);
                            }
                            scheduleAutoHide();
                        }
                        return true;
                }
                return false;
            }
        });

        this.pillView = frame;
    }

    private void createCardView() {
        LinearLayout layout = new LinearLayout(service);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dpToPx(14), dpToPx(8), dpToPx(14), dpToPx(12));

        cardBgDrawable = new GradientDrawable();
        cardBgDrawable.setShape(GradientDrawable.RECTANGLE);
        cardBgDrawable.setCornerRadius(dpToPx(22));
        int cardOpacity = Math.max(60, Math.min(95, pillOpacity + 28));
        cardBgDrawable.setColor(Color.argb((int) (cardOpacity / 100.0f * 255), 4, 8, 22));
        cardBgDrawable.setStroke(dpToPx(0.8f), Color.parseColor("#24FFFFFF"));
        layout.setBackground(cardBgDrawable);

        // Top Drag Handle Bar
        LinearLayout dragHandleContainer = new LinearLayout(service);
        dragHandleContainer.setOrientation(LinearLayout.VERTICAL);
        dragHandleContainer.setGravity(Gravity.CENTER_HORIZONTAL);
        dragHandleContainer.setPadding(0, dpToPx(2), 0, dpToPx(6));

        View dragPill = new View(service);
        GradientDrawable dragPillBg = new GradientDrawable();
        dragPillBg.setShape(GradientDrawable.RECTANGLE);
        dragPillBg.setCornerRadius(dpToPx(3));
        dragPillBg.setColor(Color.parseColor("#5500F2FF"));
        dragPill.setBackground(dragPillBg);
        LinearLayout.LayoutParams dragLp = new LinearLayout.LayoutParams(dpToPx(38), dpToPx(4));
        dragHandleContainer.addView(dragPill, dragLp);
        layout.addView(dragHandleContainer);

        // Header Row (Draggable)
        LinearLayout header = new LinearLayout(service);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        cardTitle = new TextView(service);
        cardTitle.setText("◈ IRIS COPILOT");
        cardTitle.setTextColor(Color.parseColor("#00F2FF"));
        cardTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        cardTitle.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        header.addView(cardTitle, titleLp);

        // Mode Badge Pill (Tap to cycle AUTO -> INTERVIEW -> STUDENT)
        modeBadgeView = new TextView(service);
        modeBadgeView.setText("⚡ AUTO");
        modeBadgeView.setTextColor(Color.BLACK);
        modeBadgeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 7.5f);
        modeBadgeView.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        modeBadgeView.setPadding(dpToPx(7), dpToPx(2.5f), dpToPx(7), dpToPx(2.5f));
        GradientDrawable modeBg = new GradientDrawable();
        modeBg.setShape(GradientDrawable.RECTANGLE);
        modeBg.setCornerRadius(dpToPx(6));
        modeBg.setColor(Color.parseColor("#00F2FF"));
        modeBadgeView.setBackground(modeBg);
        modeBadgeView.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            cyclePersonaMode();
        });
        header.addView(modeBadgeView);

        // Refresh / Rescan button
        TextView refreshBtn = new TextView(service);
        refreshBtn.setText("🔄");
        refreshBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        refreshBtn.setPadding(dpToPx(7), dpToPx(4), dpToPx(5), dpToPx(4));
        refreshBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            deepScanBuffer.clear();
            refreshContext();
            Toast.makeText(service, "Screen context resynced", Toast.LENGTH_SHORT).show();
        });
        header.addView(refreshBtn);

        // Close button
        TextView closeBtn = new TextView(service);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#88FFFFFF"));
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
        closeBtn.setPadding(dpToPx(5), dpToPx(4), dpToPx(4), dpToPx(4));
        closeBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            hideCard();
        });
        header.addView(closeBtn);
        layout.addView(header);

        // Attach Drag Listener
        View.OnTouchListener cardDragListener = new View.OnTouchListener() {
            private int initialX, initialY;
            private float initialTouchX, initialTouchY;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                if (cardParams == null) return false;
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialX = cardParams.x;
                        initialY = cardParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        cardParams.x = initialX + (int) (event.getRawX() - initialTouchX);
                        cardParams.y = initialY + (int) (event.getRawY() - initialTouchY);
                        if (isCardAttached && cardView != null) {
                            windowManager.updateViewLayout(cardView, cardParams);
                        }
                        return true;
                }
                return false;
            }
        };
        dragHandleContainer.setOnTouchListener(cardDragListener);
        cardTitle.setOnTouchListener(cardDragListener);

        // Context Subheader
        cardSubTitle = new TextView(service);
        cardSubTitle.setText("Analyzing active screen...");
        cardSubTitle.setTextColor(Color.parseColor("#88FFFFFF"));
        cardSubTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
        cardSubTitle.setTypeface(android.graphics.Typeface.MONOSPACE);
        cardSubTitle.setPadding(0, dpToPx(2), 0, dpToPx(6));
        cardSubTitle.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            if (contextPreviewView != null) {
                boolean show = contextPreviewView.getVisibility() != View.VISIBLE;
                contextPreviewView.setVisibility(show ? View.VISIBLE : View.GONE);
            }
        });
        layout.addView(cardSubTitle);

        // Collapsible Live Context Preview Box
        contextPreviewView = new TextView(service);
        contextPreviewView.setTextColor(Color.parseColor("#BB00F2FF"));
        contextPreviewView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
        contextPreviewView.setTypeface(android.graphics.Typeface.MONOSPACE);
        contextPreviewView.setPadding(dpToPx(8), dpToPx(6), dpToPx(8), dpToPx(6));
        contextPreviewView.setMaxLines(6);
        GradientDrawable previewBg = new GradientDrawable();
        previewBg.setShape(GradientDrawable.RECTANGLE);
        previewBg.setCornerRadius(dpToPx(8));
        previewBg.setColor(Color.parseColor("#1800F2FF"));
        previewBg.setStroke(dpToPx(1), Color.parseColor("#3300F2FF"));
        contextPreviewView.setBackground(previewBg);
        contextPreviewView.setVisibility(View.GONE);
        LinearLayout.LayoutParams prevLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        prevLp.setMargins(0, 0, 0, dpToPx(6));
        layout.addView(contextPreviewView, prevLp);

        // Smart Detected Entities + Clipboard Bar (Shown only when OTP/URL/Clipboard exists)
        entitiesScroll = new HorizontalScrollView(service);
        entitiesScroll.setHorizontalScrollBarEnabled(false);
        entitiesScroll.setVisibility(View.GONE);
        entitiesBar = new LinearLayout(service);
        entitiesBar.setOrientation(LinearLayout.HORIZONTAL);
        entitiesBar.setPadding(0, 0, 0, dpToPx(6));
        entitiesScroll.addView(entitiesBar);
        layout.addView(entitiesScroll);

        // Clean "Rule of 3" Top Action Bar (2 Primary Context Buttons + ➕ MORE ▾)
        quickActionsBar = new LinearLayout(service);
        quickActionsBar.setOrientation(LinearLayout.HORIZONTAL);
        quickActionsBar.setGravity(Gravity.CENTER_VERTICAL);
        layout.addView(quickActionsBar);

        // Expandable "➕ MORE TOOLS" 2-Column Drawer (Hidden until tapped)
        moreToolsGrid = new LinearLayout(service);
        moreToolsGrid.setOrientation(LinearLayout.VERTICAL);
        moreToolsGrid.setPadding(0, dpToPx(6), 0, dpToPx(2));
        moreToolsGrid.setVisibility(View.GONE);
        buildMoreToolsGrid();
        layout.addView(moreToolsGrid);

        // Single-Row Quick Filter Strip (Shown only when results are displayed)
        replyFilterScroll = new HorizontalScrollView(service);
        replyFilterScroll.setHorizontalScrollBarEnabled(false);
        replyFilterScroll.setPadding(0, dpToPx(6), 0, 0);
        replyFilterScroll.setVisibility(View.GONE);

        replyFilterRow = new LinearLayout(service);
        replyFilterRow.setOrientation(LinearLayout.HORIZONTAL);
        String[][] filters = new String[][]{
                {"AUTO", "✨ 3-Mix"},
                {"YES", "👍 Yes"},
                {"NO", "✋ No"},
                {"LATER", "⏳ Later"},
                {"POLITE", "👔 Polite"},
                {"CASUAL", "😎 Casual"},
                {"SHORT", "⚡ Short"},
                {"DETAILED", "📝 Detailed"}
        };
        replyFilterChipViews.clear();
        for (String[] f : filters) {
            final String fKey = f[0];
            TextView chip = new TextView(service);
            chip.setText(f[1]);
            chip.setTag(fKey);
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8f);
            chip.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
            chip.setPadding(dpToPx(8), dpToPx(3.5f), dpToPx(8), dpToPx(3.5f));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMargins(0, 0, dpToPx(5), 0);
            chip.setLayoutParams(lp);
            chip.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                replyFilter = fKey;
                refreshReplyFilterChips();
                executeAction(lastActiveAction);
            });
            replyFilterChipViews.add(chip);
            replyFilterRow.addView(chip);
        }
        refreshReplyFilterChips();
        replyFilterScroll.addView(replyFilterRow);
        layout.addView(replyFilterScroll);

        // Loading Indicator
        loadingIndicator = new TextView(service);
        ((TextView) loadingIndicator).setText("◈ Computing neural response...");
        ((TextView) loadingIndicator).setTextColor(Color.parseColor("#00F2FF"));
        ((TextView) loadingIndicator).setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        ((TextView) loadingIndicator).setTypeface(android.graphics.Typeface.MONOSPACE);
        loadingIndicator.setPadding(0, dpToPx(8), 0, dpToPx(4));
        loadingIndicator.setVisibility(View.GONE);
        layout.addView(loadingIndicator);

        // Results Container (capped at max 260dp height so card scrolls cleanly without overflowing screen)
        ScrollView resultsScroll = new ScrollView(service) {
            @Override
            protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
                int maxHeightPx = dpToPx(260);
                int cappedHeightSpec = MeasureSpec.makeMeasureSpec(maxHeightPx, MeasureSpec.AT_MOST);
                super.onMeasure(widthMeasureSpec, cappedHeightSpec);
            }
        };
        resultsScroll.setVerticalScrollBarEnabled(true);
        resultsContainer = new LinearLayout(service);
        resultsContainer.setOrientation(LinearLayout.VERTICAL);
        resultsContainer.setPadding(0, dpToPx(6), 0, 0);
        resultsScroll.addView(resultsContainer);

        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        layout.addView(resultsScroll, scrollLp);

        // Unified Bottom Input Bar: [ Write a message or ask anything... ] [🎙️] [📸] [➤]
        LinearLayout inputBar = new LinearLayout(service);
        inputBar.setOrientation(LinearLayout.HORIZONTAL);
        inputBar.setGravity(Gravity.CENTER_VERTICAL);
        inputBar.setPadding(dpToPx(8), dpToPx(4), dpToPx(6), dpToPx(4));
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setShape(GradientDrawable.RECTANGLE);
        inputBg.setCornerRadius(dpToPx(14));
        inputBg.setColor(Color.parseColor("#1AFFFFFF"));
        inputBg.setStroke(dpToPx(1), Color.parseColor("#3300F2FF"));
        inputBar.setBackground(inputBg);
        LinearLayout.LayoutParams inputBarLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        inputBarLp.setMargins(0, dpToPx(8), 0, 0);

        customQuestionInput = new EditText(service);
        customQuestionInput.setHint("Write message or ask AI...");
        customQuestionInput.setHintTextColor(Color.parseColor("#66FFFFFF"));
        customQuestionInput.setTextColor(Color.WHITE);
        customQuestionInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        customQuestionInput.setBackgroundColor(Color.TRANSPARENT);
        customQuestionInput.setPadding(dpToPx(4), dpToPx(5), dpToPx(4), dpToPx(5));
        customQuestionInput.setSingleLine(true);
        customQuestionInput.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_DOWN) {
                enableKeyboardFocus();
            }
            return false;
        });
        LinearLayout.LayoutParams editLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        inputBar.addView(customQuestionInput, editLp);

        // 🎙️ Voice Input Button
        voiceMicBtn = new TextView(service);
        voiceMicBtn.setText("🎙️");
        voiceMicBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        voiceMicBtn.setPadding(dpToPx(6), dpToPx(4), dpToPx(6), dpToPx(4));
        voiceMicBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            interviewListenTrigger = false;
            toggleVoiceComposeRecognition();
        });
        inputBar.addView(voiceMicBtn);

        // 📸 Vision Screenshot Scan Button
        TextView visionBtn = new TextView(service);
        visionBtn.setText("📸");
        visionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        visionBtn.setPadding(dpToPx(6), dpToPx(4), dpToPx(6), dpToPx(4));
        visionBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            String effMode = !"AUTO".equalsIgnoreCase(personaMode) ? personaMode.toUpperCase() : currentScreenMode;
            performVisionScan(effMode);
        });
        inputBar.addView(visionBtn);

        // ➤ Smart Submit Button (Auto-detects Compose vs Ask)
        TextView sendPromptBtn = new TextView(service);
        sendPromptBtn.setText("➤");
        sendPromptBtn.setTextColor(Color.BLACK);
        sendPromptBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        sendPromptBtn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        sendPromptBtn.setPadding(dpToPx(10), dpToPx(5), dpToPx(10), dpToPx(5));
        GradientDrawable sendBtnBg = new GradientDrawable();
        sendBtnBg.setShape(GradientDrawable.RECTANGLE);
        sendBtnBg.setCornerRadius(dpToPx(10));
        sendBtnBg.setColor(Color.parseColor("#00F2FF"));
        sendPromptBtn.setBackground(sendBtnBg);
        sendPromptBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            submitUnifiedInput();
        });
        inputBar.addView(sendPromptBtn);

        layout.addView(inputBar, inputBarLp);

        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int innerWidth = Math.min(dpToPx(348), dm.widthPixels - dpToPx(36));

        this.cardInnerLayout = layout;
        FrameLayout cardArena = new FrameLayout(service);
        cardArena.setClipChildren(false);
        cardArena.setClipToPadding(false);
        cardArena.setBackgroundColor(Color.TRANSPARENT);
        cardArena.setPadding(dpToPx(18), dpToPx(24), dpToPx(18), dpToPx(24));

        FrameLayout.LayoutParams innerLp = new FrameLayout.LayoutParams(
                innerWidth,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        );
        cardArena.addView(layout, innerLp);

        cardParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                        | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        cardParams.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN;
        cardParams.gravity = Gravity.CENTER;
        cardParams.x = 0;
        cardParams.y = 0;

        layout.setClickable(true);
        cardArena.setOnClickListener(v -> hideCard());
        cardArena.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_OUTSIDE) {
                hideCard();
                return true;
            }
            return false;
        });

        this.cardView = cardArena;
        rebuildActionPillsForMode("GENERAL");
    }

    private void buildMoreToolsGrid() {
        if (moreToolsGrid == null) return;
        moreToolsGrid.removeAllViews();

        String[][][] rows = new String[][][]{
                {{"🌐 Translate", "TRANSLATE"}, {"📌 Extract Data", "EXTRACT"}},
                {{"🔎 Fact Check", "FACT_CHECK"}, {"📜 Deep Scan", "DEEP_SCAN"}},
                {{"🧠 Solve / MCQ", "STUDENT_SOLVE"}, {"🃏 Flashcards", "STUDENT_FLASHCARDS"}},
                {{"💡 Simplify (ELI5)", "STUDENT_ELI5"}, {"⭐ STAR Story", "INTERVIEW_STAR"}},
                {{"💻 Code Solve", "INTERVIEW_CODE"}, {"✨ Polish Draft", "REWRITE"}}
        };

        for (String[][] rowDef : rows) {
            LinearLayout row = new LinearLayout(service);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, 0, 0, dpToPx(4));
            for (String[] item : rowDef) {
                final String label = item[0];
                final String act = item[1];
                TextView btn = new TextView(service);
                btn.setText(label);
                btn.setTextColor(Color.parseColor("#DDF2FF"));
                btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
                btn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
                btn.setGravity(Gravity.CENTER);
                btn.setPadding(dpToPx(8), dpToPx(6), dpToPx(8), dpToPx(6));

                GradientDrawable bg = new GradientDrawable();
                bg.setShape(GradientDrawable.RECTANGLE);
                bg.setCornerRadius(dpToPx(10));
                bg.setColor(Color.parseColor("#16FFFFFF"));
                bg.setStroke(dpToPx(1), Color.parseColor("#2800F2FF"));
                btn.setBackground(bg);

                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                lp.setMargins(dpToPx(2), 0, dpToPx(2), 0);
                btn.setLayoutParams(lp);
                btn.setOnClickListener(v -> {
                    v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    moreToolsGrid.setVisibility(View.GONE);
                    if ("DEEP_SCAN".equals(act)) {
                        performDeepScan();
                    } else {
                        executeAction(act);
                    }
                });
                row.addView(btn);
            }
            moreToolsGrid.addView(row);
        }
    }

    private boolean shouldRouteToCompose(String input) {
        if (input == null || input.trim().isEmpty()) return false;
        String q = input.trim();
        if (COMPOSE_INTENT_PATTERN.matcher(q).find()) return true;
        if ("CHAT".equals(currentScreenMode) || "EMAIL".equals(currentScreenMode)) {
            boolean isExplicitAnalysisQuestion = q.matches("(?i)^(?:what|why|how|who|when|where|which|explain|summarize|summary|translate|meaning|define|fact\\s*check|is\\s+this\\s+a?\\s*scam|analyze)\\b.*")
                    || q.endsWith("?");
            return !isExplicitAnalysisQuestion;
        }
        return false;
    }

    private void submitUnifiedInput() {
        if (customQuestionInput == null) return;
        String q = customQuestionInput.getText().toString().trim();
        if (q.isEmpty()) return;
        customQuestionInput.setText("");
        hideSoftKeyboard();
        restoreNotFocusable();

        if (shouldRouteToCompose(q)) {
            executeAction("COMPOSE:AUTO:" + q);
        } else {
            executeAction("ASK:" + q);
        }
    }

    private void enableKeyboardFocus() {
        if (cardParams == null || customQuestionInput == null) return;
        cardParams.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        if (isCardAttached && cardView != null) {
            try { windowManager.updateViewLayout(cardView, cardParams); } catch (Exception ignored) {}
        }
        customQuestionInput.requestFocus();
        if (autoKeyboard) {
            mainHandler.postDelayed(() -> {
                InputMethodManager imm = (InputMethodManager) service.getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) {
                    imm.showSoftInput(customQuestionInput, InputMethodManager.SHOW_IMPLICIT);
                }
            }, 80);
        }
    }

    private void cyclePersonaMode() {
        if ("AUTO".equalsIgnoreCase(personaMode)) {
            personaMode = "INTERVIEW";
        } else if ("INTERVIEW".equalsIgnoreCase(personaMode)) {
            personaMode = "STUDENT";
        } else {
            personaMode = "AUTO";
        }
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_PERSONA_MODE, personaMode).apply();

        if ("INTERVIEW".equalsIgnoreCase(personaMode) && cardParams != null) {
            cardParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            cardParams.x = 0;
            cardParams.y = dpToPx(28);
            if (isCardAttached && cardView != null) {
                try { windowManager.updateViewLayout(cardView, cardParams); } catch (Exception ignored) {}
            }
            Toast.makeText(service, "🎯 INTERVIEW WINGMAN (Camera Teleprompter)", Toast.LENGTH_SHORT).show();
        } else if ("STUDENT".equalsIgnoreCase(personaMode)) {
            Toast.makeText(service, "🎓 STUDENT STUDY & SOLVER MODE", Toast.LENGTH_SHORT).show();
        } else {
            Toast.makeText(service, "⚡ AUTO SMART MODE", Toast.LENGTH_SHORT).show();
        }
        updateModeBadgeAndActions();
    }

    private void updateModeBadgeAndActions() {
        String effectiveMode = !"AUTO".equalsIgnoreCase(personaMode) ? personaMode.toUpperCase() : currentScreenMode;
        if (modeBadgeView != null) {
            GradientDrawable modeBg = new GradientDrawable();
            modeBg.setShape(GradientDrawable.RECTANGLE);
            modeBg.setCornerRadius(dpToPx(6));
            if ("INTERVIEW".equals(effectiveMode)) {
                modeBadgeView.setText("🎯 INTERVIEW");
                modeBg.setColor(Color.parseColor("#10B981"));
            } else if ("STUDENT".equals(effectiveMode)) {
                modeBadgeView.setText("🎓 STUDENT");
                modeBg.setColor(Color.parseColor("#F59E0B"));
            } else {
                modeBadgeView.setText("⚡ " + effectiveMode);
                modeBg.setColor(Color.parseColor("#00F2FF"));
            }
            modeBadgeView.setBackground(modeBg);
        }
        rebuildActionPillsForMode(effectiveMode);
    }

    private void rebuildActionPillsForMode(String mode) {
        if (quickActionsBar == null) return;
        quickActionsBar.removeAllViews();

        if ("INTERVIEW".equals(mode)) {
            quickActionsBar.addView(createActionPill("🎙️ LISTEN Q", true, v -> startInterviewVoiceCatcher()));
            quickActionsBar.addView(createActionPill("🎯 TELEPROMPTER", true, v -> executeAction("INTERVIEW_ANSWER")));
        } else if ("STUDENT".equals(mode)) {
            quickActionsBar.addView(createActionPill("🧠 SOLVE / MCQ", true, v -> executeAction("STUDENT_SOLVE")));
            quickActionsBar.addView(createActionPill("🃏 FLASHCARDS", false, v -> executeAction("STUDENT_FLASHCARDS")));
        } else if ("BROWSER".equals(mode)) {
            quickActionsBar.addView(createActionPill("📝 SUMMARIZE", true, v -> executeAction("SUMMARIZE")));
            quickActionsBar.addView(createActionPill("🧠 SOLVE / EXPLAIN", false, v -> executeAction("STUDENT_SOLVE")));
        } else {
            // CHAT / EMAIL / GENERAL
            quickActionsBar.addView(createActionPill("⚡ SMART REPLY", true, v -> executeAction("REPLY")));
            if (hasActiveDraft) {
                quickActionsBar.addView(createActionPill("✨ POLISH DRAFT", false, v -> executeAction("REWRITE")));
            } else {
                quickActionsBar.addView(createActionPill("🌐 TRANSLATE", false, v -> executeAction("TRANSLATE")));
            }
        }

        // 3rd Button is always the clean ➕ MORE ▾ toggle
        quickActionsBar.addView(createActionPill("➕ MORE ▾", false, v -> {
            if (moreToolsGrid != null) {
                boolean show = moreToolsGrid.getVisibility() != View.VISIBLE;
                moreToolsGrid.setVisibility(show ? View.VISIBLE : View.GONE);
            }
        }));
    }

    private View createActionPill(String title, boolean primary, View.OnClickListener onClick) {
        TextView tv = new TextView(service);
        tv.setText(title);
        tv.setTextColor(primary ? Color.BLACK : Color.parseColor("#DDF2FF"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9f);
        tv.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(dpToPx(8), dpToPx(6.5f), dpToPx(8), dpToPx(6.5f));

        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setShape(GradientDrawable.RECTANGLE);
        pillBg.setCornerRadius(dpToPx(11));
        pillBg.setColor(Color.parseColor(primary ? "#00F2FF" : "#1800F2FF"));
        pillBg.setStroke(dpToPx(1), Color.parseColor(primary ? "#00F2FF" : "#4400F2FF"));
        tv.setBackground(pillBg);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.setMargins(dpToPx(2), 0, dpToPx(2), 0);
        tv.setLayoutParams(lp);
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            onClick.onClick(v);
        });
        return tv;
    }

    private void refreshReplyFilterChips() {
        for (TextView chip : replyFilterChipViews) {
            boolean active = replyFilter.equals(chip.getTag());
            GradientDrawable chipBg = new GradientDrawable();
            chipBg.setShape(GradientDrawable.RECTANGLE);
            chipBg.setCornerRadius(dpToPx(8));
            chipBg.setColor(active ? Color.parseColor("#3300F2FF") : Color.parseColor("#11FFFFFF"));
            chipBg.setStroke(dpToPx(1), active ? Color.parseColor("#00F2FF") : Color.parseColor("#33FFFFFF"));
            chip.setBackground(chipBg);
            chip.setTextColor(active ? Color.parseColor("#00F2FF") : Color.parseColor("#99FFFFFF"));
        }
    }

    private void startInterviewVoiceCatcher() {
        interviewListenTrigger = true;
        toggleVoiceComposeRecognition();
    }

    private void toggleVoiceComposeRecognition() {
        try {
            if (isVoiceListening && speechRecognizer != null) {
                speechRecognizer.stopListening();
                isVoiceListening = false;
                if (voiceMicBtn != null) voiceMicBtn.setText("🎙️");
                return;
            }
            if (!SpeechRecognizer.isRecognitionAvailable(service)) {
                Toast.makeText(service, "Voice recognition not available on this device", Toast.LENGTH_SHORT).show();
                return;
            }
            if (speechRecognizer == null) {
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(service);
                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {}
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {
                        isVoiceListening = false;
                        if (voiceMicBtn != null) voiceMicBtn.setText("🎙️");
                    }
                    @Override public void onError(int error) {
                        isVoiceListening = false;
                        interviewListenTrigger = false;
                        if (voiceMicBtn != null) voiceMicBtn.setText("🎙️");
                    }
                    @Override
                    public void onResults(Bundle results) {
                        isVoiceListening = false;
                        if (voiceMicBtn != null) voiceMicBtn.setText("🎙️");
                        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (matches != null && !matches.isEmpty()) {
                            String spoken = matches.get(0).trim();
                            if (!spoken.isEmpty()) {
                                if (interviewListenTrigger) {
                                    interviewListenTrigger = false;
                                    executeAction("INTERVIEW_LISTEN:" + spoken);
                                } else {
                                    hideSoftKeyboard();
                                    restoreNotFocusable();
                                    if (shouldRouteToCompose(spoken)) {
                                        executeAction("COMPOSE:AUTO:" + spoken);
                                    } else {
                                        executeAction("ASK:" + spoken);
                                    }
                                }
                            }
                        }
                    }
                    @Override public void onPartialResults(Bundle partialResults) {}
                    @Override public void onEvent(int eventType, Bundle params) {}
                });
            }
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            isVoiceListening = true;
            if (voiceMicBtn != null) voiceMicBtn.setText("🔴");
            Toast.makeText(service, interviewListenTrigger ? "🎙️ Listening to Interviewer's Question..." : "🎙️ Speak message to compose or question...", Toast.LENGTH_SHORT).show();
            speechRecognizer.startListening(intent);
        } catch (Exception e) {
            isVoiceListening = false;
            interviewListenTrigger = false;
            if (voiceMicBtn != null) voiceMicBtn.setText("🎙️");
            Toast.makeText(service, "Voice input unavailable", Toast.LENGTH_SHORT).show();
        }
    }

    private void hideSoftKeyboard() {
        if (customQuestionInput != null) {
            InputMethodManager imm = (InputMethodManager) service.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                imm.hideSoftInputFromWindow(customQuestionInput.getWindowToken(), 0);
            }
        }
    }

    private void restoreNotFocusable() {
        if (cardParams != null && (cardParams.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) == 0) {
            cardParams.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
            if (isCardAttached && cardView != null) {
                windowManager.updateViewLayout(cardView, cardParams);
            }
        }
    }

    private Choreographer.FrameCallback pillSpringCallback = null;
    private Choreographer.FrameCallback cardSpringCallback = null;
    private boolean isCardClosingSpring = false;

    private void stopPillSpring() {
        if (pillSpringCallback != null) {
            try { Choreographer.getInstance().removeFrameCallback(pillSpringCallback); } catch (Exception ignored) {}
            pillSpringCallback = null;
        }
    }

    private void stopCardSpring() {
        if (cardSpringCallback != null) {
            try { Choreographer.getInstance().removeFrameCallback(cardSpringCallback); } catch (Exception ignored) {}
            cardSpringCallback = null;
        }
        isCardClosingSpring = false;
    }

    private void runPillSpring(
            final float startTx, final float targetTx,
            final float startSx, final float targetSx,
            final float startSy, final float targetSy,
            final float initVTx, final float initVSx, final float initVSy
    ) {
        final View target = pillIconText != null ? pillIconText : pillView;
        if (target == null) return;
        stopPillSpring();

        final boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        target.setPivotX(isLeft ? dpToPx(8) : dpToPx(getPillWidthDp() - 8));
        target.setPivotY(dpToPx(getPillHeightDp()) * 0.5f);

        final float[] state = new float[]{
                startTx, targetTx, initVTx,
                startSx, targetSx, initVSx,
                startSy, targetSy, initVSy
        };
        final long[] lastNs = new long[]{0L};

        pillSpringCallback = new Choreographer.FrameCallback() {
            @Override
            public void doFrame(long frameTimeNanos) {
                if (target == null || !isPillAttached) {
                    pillSpringCallback = null;
                    return;
                }
                float dt = lastNs[0] == 0L ? (1f / 120f) : Math.min(0.032f, Math.max(0.001f, (frameTimeNanos - lastNs[0]) / 1_000_000_000f));
                lastNs[0] = frameTimeNanos;

                float step = 1f / 240f;
                float rem = dt;
                final float k = 285f;
                final float c = 13.6f;

                while (rem > 0f) {
                    float h = Math.min(step, rem);
                    rem -= h;

                    float aTx = -k * (state[0] - state[1]) - c * state[2];
                    state[2] += aTx * h;
                    state[0] += state[2] * h;

                    float aSx = -k * (state[3] - state[4]) - c * state[5];
                    state[5] += aSx * h;
                    state[3] += state[5] * h;

                    float aSy = -k * (state[6] - state[7]) - c * state[8];
                    state[8] += aSy * h;
                    state[6] += state[8] * h;
                }

                target.setTranslationX(state[0]);
                target.setScaleX(Math.max(0.15f, Math.min(1.55f, state[3])));
                target.setScaleY(Math.max(0.15f, Math.min(1.55f, state[6])));

                boolean settled =
                        Math.abs(state[0] - state[1]) < 0.25f &&
                        Math.abs(state[3] - state[4]) < 0.004f &&
                        Math.abs(state[6] - state[7]) < 0.004f &&
                        Math.abs(state[2]) < 1.2f &&
                        Math.abs(state[5]) < 0.02f &&
                        Math.abs(state[8]) < 0.02f;

                if (settled) {
                    target.setTranslationX(state[1]);
                    target.setScaleX(state[4]);
                    target.setScaleY(state[7]);
                    pillSpringCallback = null;
                } else {
                    Choreographer.getInstance().postFrameCallback(this);
                }
            }
        };
        Choreographer.getInstance().postFrameCallback(pillSpringCallback);
    }

    private void runCardConnectedSpring(final boolean opening, final Runnable onComplete) {
        final View target = cardInnerLayout != null ? cardInnerLayout : cardView;
        if (target == null) return;
        stopCardSpring();
        isCardClosingSpring = !opening;

        final boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int screenH = dm.heightPixels > 0 ? dm.heightPixels : 2200;
        int cardW = target.getWidth() > 0 ? target.getWidth() : Math.min(dpToPx(348), dm.widthPixels - dpToPx(36));
        int estCardH = target.getHeight() > 0 ? target.getHeight() : dpToPx(320);

        // Compute the exact anchor point on the inner card where the '<' pull-tab lives so the card unfolds directly out of '<'
        int cardTopOnScreen = (screenH - estCardH) / 2;
        int pillCenterYOnScreen = (pillParams != null ? pillParams.y : dpToPx(180)) + dpToPx(getPillHeightDp()) / 2;
        float pivotX = isLeft ? 0f : (float) cardW;
        float pivotY = Math.max(dpToPx(24), Math.min(estCardH - dpToPx(24), pillCenterYOnScreen - cardTopOnScreen));

        target.setPivotX(pivotX);
        target.setPivotY(pivotY);

        float edgeOffsetTx = isLeft ? -dpToPx(44) : dpToPx(44);
        float startTx = opening ? edgeOffsetTx : target.getTranslationX();
        float targetTx = opening ? 0f : edgeOffsetTx;
        float initVTx = opening ? (isLeft ? 1550f : -1550f) : (isLeft ? -950f : 950f);

        float startSx = opening ? 0.08f : target.getScaleX();
        float targetSx = opening ? 1.0f : 0.06f;
        float initVSx = opening ? 7.8f : -4.2f;

        float startSy = opening ? 0.14f : target.getScaleY();
        float targetSy = opening ? 1.0f : 0.10f;
        float initVSy = opening ? 6.6f : -3.8f;

        // Simultaneously animate the '<' pull-tab so it feels physically connected to the unfolding window
        if (isPillAttached && pillView != null) {
            if (opening) {
                float pullInTx = isLeft ? dpToPx(18) : -dpToPx(18);
                runPillSpring(0f, pullInTx, 1.0f, 0.25f, 1.0f, 0.45f, isLeft ? 480f : -480f, -3.5f, -2.5f);
            } else {
                float pullStartTx = isLeft ? dpToPx(16) : -dpToPx(16);
                runPillSpring(pullStartTx, 0f, 0.35f, 1.0f, 0.5f, 1.0f, isLeft ? -520f : 520f, 5.2f, 4.4f);
            }
        }

        final float[] state = new float[]{
                startTx, targetTx, initVTx,
                startSx, targetSx, initVSx,
                startSy, targetSy, initVSy
        };
        final long[] lastNs = new long[]{0L};

        cardSpringCallback = new Choreographer.FrameCallback() {
            @Override
            public void doFrame(long frameTimeNanos) {
                if (target == null || !isCardAttached) {
                    cardSpringCallback = null;
                    isCardClosingSpring = false;
                    return;
                }
                float dt = lastNs[0] == 0L ? (1f / 120f) : Math.min(0.032f, Math.max(0.001f, (frameTimeNanos - lastNs[0]) / 1_000_000_000f));
                lastNs[0] = frameTimeNanos;

                float step = 1f / 240f;
                float rem = dt;
                // Underdamped elastic Hooke's Law spring constants for liquid overshoot & rebound
                final float k = opening ? 265f : 320f;
                final float c = opening ? 13.4f : 18.5f;

                while (rem > 0f) {
                    float h = Math.min(step, rem);
                    rem -= h;

                    float aTx = -k * (state[0] - state[1]) - c * state[2];
                    state[2] += aTx * h;
                    state[0] += state[2] * h;

                    float aSx = -k * (state[3] - state[4]) - c * state[5];
                    state[5] += aSx * h;
                    state[3] += state[5] * h;

                    float aSy = -k * (state[6] - state[7]) - c * state[8];
                    state[8] += aSy * h;
                    state[6] += state[8] * h;
                }

                float curSx = Math.max(0.04f, Math.min(1.22f, state[3]));
                float curSy = Math.max(0.04f, Math.min(1.22f, state[6]));
                float curAlpha = Math.max(0f, Math.min(1f, (curSx - 0.06f) / 0.55f));

                target.setTranslationX(state[0]);
                target.setScaleX(curSx);
                target.setScaleY(curSy);
                target.setAlpha(opening ? Math.max(0.25f, curAlpha) : curAlpha);

                boolean settled = opening
                        ? (Math.abs(state[0] - state[1]) < 0.35f &&
                           Math.abs(state[3] - state[4]) < 0.004f &&
                           Math.abs(state[6] - state[7]) < 0.004f &&
                           Math.abs(state[2]) < 1.5f &&
                           Math.abs(state[5]) < 0.02f &&
                           Math.abs(state[8]) < 0.02f)
                        : (state[3] <= 0.14f || (Math.abs(state[3] - state[4]) < 0.03f));

                if (settled) {
                    if (opening) {
                        target.setTranslationX(0f);
                        target.setScaleX(1f);
                        target.setScaleY(1f);
                        target.setAlpha(1f);
                    }
                    cardSpringCallback = null;
                    isCardClosingSpring = false;
                    if (onComplete != null) onComplete.run();
                } else {
                    Choreographer.getInstance().postFrameCallback(this);
                }
            }
        };
        Choreographer.getInstance().postFrameCallback(cardSpringCallback);
    }

    public void showPill() {
        if (isScreenLocked(service) || !isCopilotTargetApp(currentPackage)) {
            hideCard();
            hidePill();
            return;
        }
        cancelAutoHide();
        if (pillView != null) {
            pillView.setAlpha(1f);
            if (isPillAttached && !pillView.isAttachedToWindow()) {
                isPillAttached = false;
            }
        }
        if (!isPillAttached && pillView != null) {
            try {
                boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
                float startTx = isLeft ? -dpToPx(24) : dpToPx(24);
                View target = pillIconText != null ? pillIconText : pillView;
                pillView.setAlpha(1f);
                target.setTranslationX(startTx);
                target.setScaleX(0.35f);
                target.setScaleY(0.55f);
                windowManager.addView(pillView, pillParams);
                isPillAttached = true;
                runPillSpring(startTx, 0f, 0.35f, 1.0f, 0.55f, 1.0f, isLeft ? 580f : -580f, 5.4f, 4.2f);
            } catch (Exception e) {
                if (pillView.isAttachedToWindow()) {
                    isPillAttached = true;
                }
                Log.e(TAG, "Error adding pill view", e);
            }
        } else if (isPillAttached && !isCardAttached && pillSpringCallback == null && pillIconText != null) {
            if (pillIconText.getScaleX() < 0.9f || pillIconText.getScaleY() < 0.9f) {
                pillIconText.setTranslationX(0f);
                pillIconText.setScaleX(1f);
                pillIconText.setScaleY(1f);
            }
        }
        scheduleAutoHide();
    }

    public void hidePill() {
        cancelAutoHide();
        stopPillSpring();
        if (isPillAttached && pillView != null) {
            try {
                windowManager.removeView(pillView);
            } catch (Exception e) {
                Log.e(TAG, "Error removing pill view", e);
            } finally {
                isPillAttached = false;
            }
        }
    }

    public void toggleCard() {
        if (isScreenLocked(service)) {
            hideCard();
            hidePill();
            return;
        }
        if (isCardAttached && !isCardClosingSpring) {
            hideCard();
        } else {
            showCard();
        }
    }

    public void showCard() {
        if (isScreenLocked(service)) {
            hideCard();
            hidePill();
            return;
        }
        cancelAutoHide();
        hideAutoSuggestBox();
        stopCardSpring();
        if (!isCardAttached && cardView != null) {
            try {
                refreshContext();
                cardParams.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
                View target = cardInnerLayout != null ? cardInnerLayout : cardView;
                cardView.setScaleX(1f);
                cardView.setScaleY(1f);
                cardView.setAlpha(1f);
                target.setScaleX(0.08f);
                target.setScaleY(0.14f);
                target.setAlpha(0.25f);
                windowManager.addView(cardView, cardParams);
                isCardAttached = true;
                runCardConnectedSpring(true, null);
            } catch (Exception e) {
                Log.e(TAG, "Error adding card view", e);
            }
        } else if (isCardAttached && cardView != null) {
            runCardConnectedSpring(true, null);
        }
    }

    public void hideCard() {
        hideSoftKeyboard();
        restoreNotFocusable();
        if (moreToolsGrid != null) moreToolsGrid.setVisibility(View.GONE);
        if (replyFilterScroll != null) replyFilterScroll.setVisibility(View.GONE);
        if (contextPreviewView != null) contextPreviewView.setVisibility(View.GONE);
        if (isCardAttached && cardView != null) {
            if (isCardClosingSpring) return;
            runCardConnectedSpring(false, () -> {
                if (isCardAttached && cardView != null) {
                    try {
                        windowManager.removeView(cardView);
                        isCardAttached = false;
                    } catch (Exception e) {
                        Log.e(TAG, "Error removing card view", e);
                    }
                }
            });
        }
        scheduleAutoHide();
    }

    private void cleanup() {
        mainHandler.removeCallbacksAndMessages(null);
        unregisterWristShakeSensor();
        stopPillSpring();
        stopCardSpring();
        stopTopIslandSpring();
        hideAuroraScreenOverlay();
        if (isAutoSuggestAttached && autoSuggestView != null) {
            try { windowManager.removeViewImmediate(autoSuggestView); } catch (Exception ignored) {}
            isAutoSuggestAttached = false;
        }
        if (isCardAttached && cardView != null) {
            try { windowManager.removeViewImmediate(cardView); } catch (Exception ignored) {}
            isCardAttached = false;
        }
        if (isPillAttached && pillView != null) {
            try { windowManager.removeViewImmediate(pillView); } catch (Exception ignored) {}
            isPillAttached = false;
        }
        lastTargetInputNode = null;
        lastSendButtonNode = null;
        if (clipboardListener != null) {
            try {
                ClipboardManager cm = (ClipboardManager) service.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.removePrimaryClipChangedListener(clipboardListener);
            } catch (Exception ignored) {}
            clipboardListener = null;
        }
        if (lockStateReceiver != null) {
            try { service.unregisterReceiver(lockStateReceiver); } catch (Exception ignored) {}
            lockStateReceiver = null;
        }
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        if (auroraSpeechRecognizer != null) {
            try { auroraSpeechRecognizer.destroy(); } catch (Exception ignored) {}
            auroraSpeechRecognizer = null;
        }
        if (auroraTts != null) {
            try {
                auroraTts.stop();
                auroraTts.shutdown();
            } catch (Exception ignored) {}
            auroraTts = null;
        }
        executor.shutdownNow();
    }

    private void createAutoSuggestView() {
        boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        autoSuggestView = new LinearLayout(service);
        autoSuggestView.setOrientation(LinearLayout.VERTICAL);

        autoSuggestBg = new GradientDrawable();
        autoSuggestBg.setShape(GradientDrawable.RECTANGLE);
        float r = dpToPx(16);
        autoSuggestBg.setCornerRadii(isLeft
                ? new float[]{0, 0, r, r, r, r, 0, 0}
                : new float[]{r, r, 0, 0, 0, 0, r, r});
        autoSuggestBg.setColor(Color.parseColor("#EB060B18"));
        autoSuggestBg.setStroke(dpToPx(1), Color.parseColor("#6600F2FF"));
        autoSuggestView.setBackground(autoSuggestBg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            autoSuggestView.setElevation(dpToPx(14));
        }

        // Slim Peek Edge Tab (shown only when tucked via › button)
        autoSuggestPeekTab = new TextView(service);
        autoSuggestPeekTab.setText("✨");
        autoSuggestPeekTab.setGravity(Gravity.CENTER);
        autoSuggestPeekTab.setTextColor(Color.parseColor("#00F2FF"));
        autoSuggestPeekTab.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        autoSuggestPeekTab.setPadding(dpToPx(6), dpToPx(14), dpToPx(6), dpToPx(14));
        autoSuggestPeekTab.setVisibility(View.GONE);
        autoSuggestPeekTab.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            setAutoSuggestCollapsed(false);
        });
        autoSuggestView.addView(autoSuggestPeekTab);

        // Expanded Container
        autoSuggestExpandedWrap = new LinearLayout(service);
        autoSuggestExpandedWrap.setOrientation(LinearLayout.VERTICAL);
        autoSuggestExpandedWrap.setPadding(dpToPx(9), dpToPx(7), dpToPx(9), dpToPx(8));

        // Header Row (supports vertical drag to reposition anywhere along the edge):
        // [< Tools] + dynamic status label + [↻] + [›] tuck + [✕]
        LinearLayout header = new LinearLayout(service);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(0, 0, 0, dpToPx(5));

        final float[] dragState = new float[2]; // [startRawY, startParamY]
        header.setOnTouchListener((v, event) -> {
            if (autoSuggestParams == null || !isAutoSuggestAttached) return false;
            switch (event.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    dragState[0] = event.getRawY();
                    dragState[1] = autoSuggestParams.y;
                    return false;
                case MotionEvent.ACTION_MOVE:
                    float dy = event.getRawY() - dragState[0];
                    if (Math.abs(dy) > dpToPx(6)) {
                        DisplayMetrics dmDrag = service.getResources().getDisplayMetrics();
                        int maxY = Math.max(dpToPx(240), dmDrag.heightPixels - dpToPx(220));
                        autoSuggestParams.y = Math.max(dpToPx(72), Math.min(maxY, (int) (dragState[1] + dy)));
                        try {
                            windowManager.updateViewLayout(autoSuggestView, autoSuggestParams);
                        } catch (Exception ignored) {}
                        return true;
                    }
                    return false;
                default:
                    return false;
            }
        });

        TextView backToCopilotBtn = new TextView(service);
        backToCopilotBtn.setText("< Tools");
        backToCopilotBtn.setTextColor(Color.parseColor("#041019"));
        backToCopilotBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        backToCopilotBtn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        backToCopilotBtn.setPadding(dpToPx(7), dpToPx(2.5f), dpToPx(7), dpToPx(2.5f));
        GradientDrawable backBg = new GradientDrawable();
        backBg.setCornerRadius(dpToPx(9));
        backBg.setColor(Color.parseColor("#00F2FF"));
        backToCopilotBtn.setBackground(backBg);
        backToCopilotBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            hideAutoSuggestBox();
            showCard();
        });
        header.addView(backToCopilotBtn);

        autoSuggestHeaderLabel = new TextView(service);
        autoSuggestHeaderLabel.setText(" ✨ Reply");
        autoSuggestHeaderLabel.setTextColor(Color.parseColor("#CCFFFFFF"));
        autoSuggestHeaderLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
        autoSuggestHeaderLabel.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        autoSuggestHeaderLabel.setSingleLine(true);
        autoSuggestHeaderLabel.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lblLp.setMarginStart(dpToPx(4));
        header.addView(autoSuggestHeaderLabel, lblLp);

        TextView refreshBtn = new TextView(service);
        refreshBtn.setText("↻");
        refreshBtn.setTextColor(Color.parseColor("#00F2FF"));
        refreshBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        refreshBtn.setPadding(dpToPx(4), dpToPx(1), dpToPx(4), dpToPx(1));
        refreshBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            lastAutoSuggestKey = "";
            dismissedAutoSuggestKey = "";
            evaluateAutoChatSuggestion();
        });
        header.addView(refreshBtn);

        autoSuggestTuckBtn = new TextView(service);
        autoSuggestTuckBtn.setText(isLeft ? "‹" : "›");
        autoSuggestTuckBtn.setTextColor(Color.parseColor("#AAFFFFFF"));
        autoSuggestTuckBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        autoSuggestTuckBtn.setPadding(dpToPx(4), 0, dpToPx(4), 0);
        autoSuggestTuckBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            setAutoSuggestCollapsed(true);
        });
        header.addView(autoSuggestTuckBtn);

        TextView closeBtn = new TextView(service);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#99FFFFFF"));
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        closeBtn.setPadding(dpToPx(4), dpToPx(1), dpToPx(1), dpToPx(1));
        closeBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            dismissedAutoSuggestKey = lastAutoSuggestKey;
            hideAutoSuggestBox();
        });
        header.addView(closeBtn);
        autoSuggestExpandedWrap.addView(header);

        // Built-in 1-Tap Vibe Toggle Row: [Auto] [Chill] [Pro] [Witty]
        autoSuggestVibeRow = new LinearLayout(service);
        autoSuggestVibeRow.setOrientation(LinearLayout.HORIZONTAL);
        autoSuggestVibeRow.setGravity(Gravity.CENTER_VERTICAL);
        autoSuggestVibeRow.setPadding(0, 0, 0, dpToPx(5));
        autoSuggestVibeBtns.clear();
        String[][] vibes = {
                {"AUTO", "Auto"},
                {"CHILL", "Chill"},
                {"PRO", "Pro"},
                {"WITTY", "Witty"}
        };
        for (int i = 0; i < vibes.length; i++) {
            final String vibeId = vibes[i][0];
            final String vibeLabel = vibes[i][1];
            TextView vb = new TextView(service);
            vb.setText(vibeLabel);
            vb.setGravity(Gravity.CENTER);
            vb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
            vb.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
            vb.setPadding(dpToPx(4), dpToPx(2.5f), dpToPx(4), dpToPx(2.5f));
            LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i < vibes.length - 1) vlp.setMarginEnd(dpToPx(3));
            vb.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                if (!vibeId.equals(autoSuggestVibe)) {
                    autoSuggestVibe = vibeId;
                    updateAutoSuggestVibeStyles();
                    lastAutoSuggestKey = "";
                    dismissedAutoSuggestKey = "";
                    evaluateAutoChatSuggestion();
                }
            });
            autoSuggestVibeBtns.put(vibeId, vb);
            autoSuggestVibeRow.addView(vb, vlp);
        }
        updateAutoSuggestVibeStyles();
        autoSuggestExpandedWrap.addView(autoSuggestVibeRow);

        // 3 Reply Chips Container
        autoSuggestList = new LinearLayout(service);
        autoSuggestList.setOrientation(LinearLayout.VERTICAL);
        autoSuggestExpandedWrap.addView(autoSuggestList);

        // Contextual Smart Action Chips Row (Remind / Call / Copy # / Maps / Open URL)
        autoSuggestActionsRow = new LinearLayout(service);
        autoSuggestActionsRow.setOrientation(LinearLayout.HORIZONTAL);
        autoSuggestActionsRow.setGravity(Gravity.CENTER_VERTICAL);
        autoSuggestActionsRow.setPadding(0, dpToPx(2), 0, 0);
        autoSuggestActionsRow.setVisibility(View.GONE);
        autoSuggestExpandedWrap.addView(autoSuggestActionsRow);

        // Subtle hint footer
        TextView hintTxt = new TextView(service);
        hintTxt.setText("Tap: insert  •  Hold: send");
        hintTxt.setTextColor(Color.parseColor("#55FFFFFF"));
        hintTxt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8f);
        hintTxt.setGravity(Gravity.CENTER_HORIZONTAL);
        hintTxt.setPadding(0, dpToPx(2), 0, 0);
        autoSuggestExpandedWrap.addView(hintTxt);

        autoSuggestView.addView(autoSuggestExpandedWrap);

        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int screenH = dm.heightPixels > 0 ? dm.heightPixels : 2200;

        autoSuggestParams = new WindowManager.LayoutParams(
                dpToPx(224),
                WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        autoSuggestParams.gravity = Gravity.TOP | (isLeft ? Gravity.START : Gravity.END);
        autoSuggestParams.x = 0;
        autoSuggestParams.y = Math.max(dpToPx(120), (int) (screenH * 0.32f));
    }

    private void updateAutoSuggestVibeStyles() {
        for (Map.Entry<String, TextView> entry : autoSuggestVibeBtns.entrySet()) {
            boolean active = entry.getKey().equals(autoSuggestVibe);
            TextView btn = entry.getValue();
            GradientDrawable bg = new GradientDrawable();
            bg.setCornerRadius(dpToPx(7));
            bg.setColor(active ? Color.parseColor("#3300F2FF") : Color.parseColor("#12FFFFFF"));
            bg.setStroke(dpToPx(0.7f), active ? Color.parseColor("#CC00F2FF") : Color.parseColor("#24FFFFFF"));
            btn.setBackground(bg);
            btn.setTextColor(active ? Color.parseColor("#00F2FF") : Color.parseColor("#99FFFFFF"));
        }
    }

    private void setAutoSuggestCollapsed(boolean collapsed) {
        isAutoSuggestCollapsed = collapsed;
        if (autoSuggestExpandedWrap != null) {
            autoSuggestExpandedWrap.setVisibility(collapsed ? View.GONE : View.VISIBLE);
        }
        if (autoSuggestPeekTab != null) {
            autoSuggestPeekTab.setVisibility(collapsed ? View.VISIBLE : View.GONE);
        }
        if (autoSuggestParams != null) {
            autoSuggestParams.width = collapsed ? dpToPx(28) : dpToPx(224);
            if (isAutoSuggestAttached && autoSuggestView != null) {
                try {
                    windowManager.updateViewLayout(autoSuggestView, autoSuggestParams);
                } catch (Exception ignored) {}
            }
        }
    }

    private void showAutoSuggestBox() {
        if (autoSuggestView == null || autoSuggestParams == null || isScreenLocked(service) || isCardAttached || isAuroraAttached) {
            return;
        }
        boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        autoSuggestParams.gravity = Gravity.TOP | (isLeft ? Gravity.START : Gravity.END);
        autoSuggestParams.width = isAutoSuggestCollapsed ? dpToPx(28) : dpToPx(224);
        if (autoSuggestTuckBtn != null) {
            autoSuggestTuckBtn.setText(isLeft ? "‹" : "›");
        }
        if (autoSuggestBg != null) {
            float r = dpToPx(16);
            autoSuggestBg.setCornerRadii(isLeft
                    ? new float[]{0, 0, r, r, r, r, 0, 0}
                    : new float[]{r, r, 0, 0, 0, 0, r, r});
        }
        if (isAutoSuggestAttached && !autoSuggestView.isAttachedToWindow()) {
            isAutoSuggestAttached = false;
        }
        if (!isAutoSuggestAttached) {
            try {
                autoSuggestView.setAlpha(0f);
                autoSuggestView.setTranslationX(isLeft ? -dpToPx(44) : dpToPx(44));
                windowManager.addView(autoSuggestView, autoSuggestParams);
                isAutoSuggestAttached = true;
                autoSuggestView.animate()
                        .alpha(1f)
                        .translationX(0f)
                        .setDuration(240L)
                        .setInterpolator(new android.view.animation.OvershootInterpolator(1.05f))
                        .start();
            } catch (Exception e) {
                Log.e(TAG, "Failed to attach autoSuggestView", e);
            }
        }
    }

    public void hideAutoSuggestBox() {
        mainHandler.removeCallbacks(autoSuggestCheckRunnable);
        isAutoSuggestEvalScheduled = false;
        isAutoSuggestInFlight = false;
        autoSuggestNoInputCount = 0;
        isAutoSuggestCollapsed = false;
        if (autoSuggestExpandedWrap != null) autoSuggestExpandedWrap.setVisibility(View.VISIBLE);
        if (autoSuggestPeekTab != null) autoSuggestPeekTab.setVisibility(View.GONE);
        autoSuggestSeq.incrementAndGet();
        if (isAutoSuggestAttached && autoSuggestView != null) {
            try {
                windowManager.removeView(autoSuggestView);
            } catch (Exception ignored) {
            } finally {
                isAutoSuggestAttached = false;
            }
        }
    }

    private void scheduleAutoSuggestEvaluation() {
        if (!isEnabled || !autoChatSuggest || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
        // Never cancel an already-scheduled evaluation (320ms keyboardWatchRunnable was starving the 650ms timer!)
        if (isAutoSuggestEvalScheduled) return;
        long elapsed = System.currentTimeMillis() - lastAutoSuggestEvalMs;
        long delay = elapsed < 500L ? (500L - elapsed) : 280L;
        isAutoSuggestEvalScheduled = true;
        mainHandler.postDelayed(autoSuggestCheckRunnable, delay);
    }

    private void renderAutoSuggestChips(List<String> replies, String msgKey) {
        if (autoSuggestList == null) return;
        autoSuggestList.removeAllViews();
        for (final String reply : replies) {
            if (reply == null || reply.trim().isEmpty()) continue;
            final String cleanReply = reply.trim();
            TextView chip = new TextView(service);
            chip.setText(cleanReply);
            chip.setTextColor(Color.WHITE);
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
            chip.setMaxLines(3);
            chip.setEllipsize(android.text.TextUtils.TruncateAt.END);
            chip.setPadding(dpToPx(9), dpToPx(6), dpToPx(9), dpToPx(6));

            GradientDrawable chipBg = new GradientDrawable();
            chipBg.setCornerRadius(dpToPx(10));
            chipBg.setColor(Color.parseColor("#1C00F2FF"));
            chipBg.setStroke(dpToPx(0.8f), Color.parseColor("#4D00F2FF"));
            chip.setBackground(chipBg);

            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            lp.bottomMargin = dpToPx(5);
            // Tap -> Insert into chat box so user can edit
            chip.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                dismissedAutoSuggestKey = msgKey;
                boolean inserted = injectText(cleanReply);
                copyToClipboard(cleanReply);
                hideAutoSuggestBox();
                Toast.makeText(service, inserted ? "⚡ Reply inserted!" : "📋 Reply copied!", Toast.LENGTH_SHORT).show();
            });
            // Long-press -> Insert AND auto-tap Send in one motion!
            chip.setOnLongClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                dismissedAutoSuggestKey = msgKey;
                boolean inserted = injectText(cleanReply);
                copyToClipboard(cleanReply);
                hideAutoSuggestBox();
                if (inserted) {
                    mainHandler.postDelayed(() -> {
                        boolean sent = false;
                        try {
                            AccessibilityNodeInfo sendBtn = lastSendButtonNode;
                            if (sendBtn == null) {
                                ScreenContextData fresh = extractScreenContext();
                                sendBtn = fresh != null ? fresh.sendNode : null;
                            }
                            if (sendBtn != null) {
                                sendBtn.refresh();
                                sent = sendBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                            }
                        } catch (Exception ignored) {}
                        Toast.makeText(service, sent ? "🚀 Sent!" : "⚡ Inserted!", Toast.LENGTH_SHORT).show();
                    }, 150L);
                } else {
                    Toast.makeText(service, "📋 Reply copied!", Toast.LENGTH_SHORT).show();
                }
                return true;
            });
            autoSuggestList.addView(chip, lp);
        }
    }

    private void renderAutoSuggestActionChips(ScreenContextData data, String latestTurn) {
        if (autoSuggestActionsRow == null) return;
        autoSuggestActionsRow.removeAllViews();
        List<View> actions = new ArrayList<>();
        String scanText = (latestTurn != null ? latestTurn : "");

        // 1. Time / Meeting Reminder chip (e.g. "meet at 7pm", "call at 8:30 pm")
        java.util.regex.Matcher tm = TIME_MENTION_PATTERN.matcher(scanText);
        if (tm.find()) {
            try {
                int hour = Integer.parseInt(tm.group(1));
                int min = tm.group(2) != null ? Integer.parseInt(tm.group(2)) : 0;
                String ampm = tm.group(3) != null ? tm.group(3).toLowerCase() : "";
                if ("pm".equals(ampm) && hour < 12) hour += 12;
                if ("am".equals(ampm) && hour == 12) hour = 0;
                final int finalHour = hour;
                final int finalMin = min;
                final String timeLabel = tm.group(1) + (tm.group(2) != null ? ":" + tm.group(2) : "") + ampm;
                final String msgLabel = data.partnerName != null && !data.partnerName.isEmpty()
                        ? "Chat with " + data.partnerName : "IRIS Chat Reminder";
                actions.add(createMiniActionChip("⏰ " + timeLabel, "#FFB800", () -> {
                    try {
                        Intent intent = new Intent(android.provider.AlarmClock.ACTION_SET_ALARM);
                        intent.putExtra(android.provider.AlarmClock.EXTRA_HOUR, finalHour);
                        intent.putExtra(android.provider.AlarmClock.EXTRA_MINUTES, finalMin);
                        intent.putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, msgLabel);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        service.startActivity(intent);
                        hideAutoSuggestBox();
                    } catch (Exception e) {
                        Toast.makeText(service, "⏰ Reminder noted for " + timeLabel, Toast.LENGTH_SHORT).show();
                    }
                }));
            } catch (Exception ignored) {}
        }

        // 2. Phone number Call / Copy chip
        java.util.regex.Matcher pm = PHONE_PATTERN.matcher(scanText);
        if (pm.find() && actions.size() < 2) {
            final String phone = pm.group().trim();
            if (phone.replaceAll("\\D", "").length() >= 8) {
                actions.add(createMiniActionChip("📞 Call", "#00E676", () -> {
                    try {
                        Intent callIntent = new Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + phone));
                        callIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        service.startActivity(callIntent);
                        hideAutoSuggestBox();
                    } catch (Exception ignored) {}
                }));
            }
        }

        // 3. URL Open chip
        java.util.regex.Matcher um = URL_PATTERN.matcher(scanText);
        if (um.find() && actions.size() < 2) {
            final String url = um.group().trim();
            actions.add(createMiniActionChip("🌐 Open", "#38BDF8", () -> {
                try {
                    Intent browse = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                    browse.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    service.startActivity(browse);
                    hideAutoSuggestBox();
                } catch (Exception ignored) {}
            }));
        }

        // 4. Location / Maps chip
        if (actions.size() < 2 && scanText.toLowerCase().matches(".*\\b(location|address|maps|meet at|come to|reach at)\\b.*")) {
            final String query = scanText.replaceAll("^\\[[^\\]]+\\]:\\s*", "").trim();
            actions.add(createMiniActionChip("🗺️ Maps", "#A78BFA", () -> {
                try {
                    Intent mapIntent = new Intent(Intent.ACTION_VIEW,
                            android.net.Uri.parse("geo:0,0?q=" + android.net.Uri.encode(query)));
                    mapIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    service.startActivity(mapIntent);
                    hideAutoSuggestBox();
                } catch (Exception ignored) {}
            }));
        }

        if (actions.isEmpty()) {
            autoSuggestActionsRow.setVisibility(View.GONE);
            return;
        }
        autoSuggestActionsRow.setVisibility(View.VISIBLE);
        for (int i = 0; i < actions.size(); i++) {
            LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i < actions.size() - 1) alp.setMarginEnd(dpToPx(4));
            autoSuggestActionsRow.addView(actions.get(i), alp);
        }
    }

    private TextView createMiniActionChip(String label, String hexColor, Runnable onClick) {
        TextView btn = new TextView(service);
        btn.setText(label);
        btn.setGravity(Gravity.CENTER);
        btn.setTextColor(Color.parseColor(hexColor));
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        btn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        btn.setSingleLine(true);
        btn.setEllipsize(android.text.TextUtils.TruncateAt.END);
        btn.setPadding(dpToPx(6), dpToPx(4), dpToPx(6), dpToPx(4));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dpToPx(8));
        bg.setColor(Color.parseColor("#18FFFFFF"));
        bg.setStroke(dpToPx(0.8f), Color.parseColor(hexColor));
        btn.setBackground(bg);
        btn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            onClick.run();
        });
        return btn;
    }

    private static String readEncryptedPref(SharedPreferences prefs, String key, String fallback) {
        String raw = prefs.getString(key, "");
        if (raw == null || raw.isEmpty()) return fallback;
        String dec = IrisKeystorePlugin.decryptNative(raw);
        return (dec != null && !dec.isEmpty()) ? dec : fallback;
    }

    private static void writeEncryptedPref(SharedPreferences.Editor ed, String key, String value) {
        if (value == null || value.isEmpty()) return;
        String enc = IrisKeystorePlugin.encryptNative(value);
        ed.putString(key, (enc != null && !enc.isEmpty()) ? enc : value);
    }

    private void saveContactTone(String partnerName, String dna) {
        if (partnerName == null || partnerName.trim().isEmpty() || dna == null || dna.trim().isEmpty()) return;
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            org.json.JSONObject map = new org.json.JSONObject(readEncryptedPref(prefs, KEY_CONTACT_TONE_MAP, "{}"));
            String key = partnerName.trim().toLowerCase();
            if (map.length() > 40 && !map.has(key)) {
                java.util.Iterator<String> it = map.keys();
                if (it.hasNext()) map.remove(it.next());
            }
            map.put(key, dna.trim());
            SharedPreferences.Editor ed = prefs.edit();
            writeEncryptedPref(ed, KEY_CONTACT_TONE_MAP, map.toString());
            ed.apply();
        } catch (Exception ignored) {}
    }

    private String loadContactTone(String partnerName) {
        if (partnerName == null || partnerName.trim().isEmpty()) return "";
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            org.json.JSONObject map = new org.json.JSONObject(readEncryptedPref(prefs, KEY_CONTACT_TONE_MAP, "{}"));
            return map.optString(partnerName.trim().toLowerCase(), "");
        } catch (Exception ignored) {
            return "";
        }
    }

    private void evaluateAutoChatSuggestion() {
        lastAutoSuggestEvalMs = System.currentTimeMillis();
        if (!isEnabled || !autoChatSuggest || isScreenLocked(service) || isCardAttached || isAuroraAttached) {
            hideAutoSuggestBox();
            return;
        }
        if (currentPackage == null || !"CHAT".equals(detectScreenMode(currentPackage))) {
            hideAutoSuggestBox();
            return;
        }

        final ScreenContextData data = extractScreenContext();
        // Auto-hide when user closes the chat (require 2 consecutive checks while attached to avoid 1-frame Accessibility flicker)
        if (data == null || !data.hasInput || !"CHAT".equals(data.screenMode)) {
            if (!isAutoSuggestAttached) {
                autoSuggestNoInputCount = 0;
                return;
            }
            autoSuggestNoInputCount++;
            if (autoSuggestNoInputCount >= 2) {
                hideAutoSuggestBox();
            } else if (!isAutoSuggestEvalScheduled) {
                isAutoSuggestEvalScheduled = true;
                mainHandler.postDelayed(autoSuggestCheckRunnable, 350L);
            }
            return;
        }
        autoSuggestNoInputCount = 0;

        String latestTurn = (data.latestActiveTurn != null && !data.latestActiveTurn.trim().isEmpty())
                ? data.latestActiveTurn.trim()
                : "";
        if (latestTurn.isEmpty() && data.texts != null && !data.texts.isEmpty()) {
            int startIdx = Math.max(0, data.texts.size() - 4);
            latestTurn = android.text.TextUtils.join(" | ", data.texts.subList(startIdx, data.texts.size())).trim();
        }
        if (latestTurn.isEmpty()) {
            latestTurn = "NEW_CHAT_" + (data.partnerName != null ? data.partnerName : "");
        }

        if (data.sendNode != null) {
            this.lastSendButtonNode = data.sendNode;
        }
        final String lastRole = data.lastSpeakerRole != null ? data.lastSpeakerRole : "";
        final String draftText = data.currentDraft != null ? data.currentDraft.trim() : "";
        final String partnerName = data.partnerName != null ? data.partnerName.trim() : "";
        final String lastSenderName = (data.lastSenderName != null && !data.lastSenderName.trim().isEmpty())
                ? data.lastSenderName.trim()
                : partnerName;

        // Per-contact style memory: save learned DNA when available, or restore remembered style for this contact
        String resolvedWritingDna = data.detectedWritingDna != null ? data.detectedWritingDna.trim() : "";
        if (!partnerName.isEmpty()) {
            if (!resolvedWritingDna.isEmpty()) {
                saveContactTone(partnerName, resolvedWritingDna);
            } else {
                resolvedWritingDna = loadContactTone(partnerName);
            }
        }
        final String writingDna = resolvedWritingDna;

        // Update header label so user immediately sees IRIS knows who spoke last
        if (autoSuggestHeaderLabel != null) {
            if (!draftText.isEmpty()) {
                autoSuggestHeaderLabel.setText("✨ Finish");
            } else if ("ME".equals(lastRole)) {
                autoSuggestHeaderLabel.setText("✨ Follow-up");
            } else if (!lastSenderName.isEmpty()) {
                String shortName = lastSenderName.length() > 8 ? lastSenderName.substring(0, 8) + "…" : lastSenderName;
                autoSuggestHeaderLabel.setText("✨ " + shortName);
            } else {
                autoSuggestHeaderLabel.setText("✨ Reply");
            }
        }

        // Update contextual smart action chips (Remind / Call / Open URL / Maps)
        renderAutoSuggestActionChips(data, latestTurn);

        final String selectedVibe = autoSuggestVibe != null ? autoSuggestVibe : "AUTO";
        final String draftKey = draftText.length() >= 3 ? draftText : "";
        final String msgKey = data.packageName + "|" + partnerName + "|" + lastRole + "|" + selectedVibe + "|" + latestTurn + "|" + draftKey;
        if (msgKey.equals(dismissedAutoSuggestKey)) {
            return;
        }

        if (msgKey.equals(lastAutoSuggestKey)) {
            if (isAutoSuggestInFlight) {
                if (!isAutoSuggestAttached) showAutoSuggestBox();
                return;
            }
            if (!cachedAutoSuggestReplies.isEmpty()) {
                if (!isAutoSuggestAttached) {
                    renderAutoSuggestChips(cachedAutoSuggestReplies, msgKey);
                    showAutoSuggestBox();
                }
                return;
            }
        }

        lastAutoSuggestKey = msgKey;
        cachedAutoSuggestReplies.clear();
        isAutoSuggestInFlight = true;
        if (autoSuggestList != null) {
            autoSuggestList.removeAllViews();
            TextView loading = new TextView(service);
            loading.setText(!draftText.isEmpty()
                    ? "✨ Completing draft..."
                    : ("ME".equals(lastRole) ? "✨ Thinking follow-ups..." : "✨ Reading chat..."));
            loading.setTextColor(Color.parseColor("#9900F2FF"));
            loading.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
            loading.setPadding(dpToPx(6), dpToPx(6), dpToPx(6), dpToPx(6));
            autoSuggestList.addView(loading);
        }
        showAutoSuggestBox();

        final int seq = autoSuggestSeq.incrementAndGet();

        // Update & load the exact same Per-Contact Relationship Dossier used by IRIS Copilot
        if (!partnerName.isEmpty()) {
            updateContactDossier(partnerName, writingDna, data.activeCurrentTopic);
        }
        final String contactDossierBlock = loadContactDossierBlock(partnerName);

        // Build the exact same structured screen context block used by Copilot Smart Reply
        final StringBuilder ctxBuilder = new StringBuilder();
        ctxBuilder.append("App: ").append(data.appName).append(" (").append(data.screenMode).append(")\n");
        if (!partnerName.isEmpty()) {
            ctxBuilder.append("Chat Partner: ").append(partnerName)
                    .append(" — [ME] = Phone Owner (you), [PARTNER (").append(partnerName)
                    .append(")] = The other person talking to [ME].\n");
        }
        if (!writingDna.isEmpty()) {
            ctxBuilder.append(writingDna).append("\n");
        }
        if (!draftText.isEmpty()) {
            ctxBuilder.append("Current Draft in Input Box (typed by [ME]): \"").append(draftText).append("\"\n");
        }
        if (!data.olderResolvedTopic.isEmpty()) {
            ctxBuilder.append("\n[OLDER RESOLVED TOPIC — ENDED EARLIER (BACKGROUND MEMORY ONLY, DO NOT REPLY TO THIS OLD TOPIC)]:\n");
            int startOld = Math.max(0, data.olderResolvedTopic.size() - 10);
            for (int i = startOld; i < data.olderResolvedTopic.size(); i++) {
                ctxBuilder.append("  ").append(data.olderResolvedTopic.get(i)).append("\n");
            }
        }
        ctxBuilder.append("\n[ACTIVE CURRENT TOPIC — NEW/LIVE TOPIC (REPLY STRICTLY TO THIS)]:\n");
        if (!data.activeCurrentTopic.isEmpty()) {
            int startAct = Math.max(0, data.activeCurrentTopic.size() - 12);
            for (int i = startAct; i < data.activeCurrentTopic.size(); i++) {
                ctxBuilder.append("  ").append(data.activeCurrentTopic.get(i)).append("\n");
            }
        } else {
            ctxBuilder.append("  ").append(latestTurn).append("\n");
        }
        ctxBuilder.append("\n>>> LATEST ACTIVE TURN TO RESPOND TO <<<\n  ").append(latestTurn).append("\n");
        if ("ME".equals(lastRole)) {
            ctxBuilder.append("Note: [ME] sent the last message above. Generate natural follow-up messages from [ME] to [PARTNER] (do NOT reply as [PARTNER] answering [ME]!).\n");
        } else {
            ctxBuilder.append("Note: [PARTNER] sent the last message above. Generate [ME]'s direct 1st-person replies to [PARTNER]'s latest active message.\n");
        }

        final String structuredContext = ctxBuilder.toString().trim();
        final String nowTimeStr = new java.text.SimpleDateFormat("EEEE, h:mm a", java.util.Locale.getDefault()).format(new java.util.Date());
        final String memoryBlock = loadNativeMemoryBlock();
        final String styleDir = getPersonalStyleDirective();
        final String bioDir = getUserBioDirective();

        executor.execute(() -> {
            List<String> parsed = new ArrayList<>();
            try {
                String toneInstr;
                if (!draftText.isEmpty()) {
                    toneInstr = "The user [ME] is currently typing a draft (\"" + draftText + "\"). "
                            + "Generate 3 improved, complete 1st-person versions of [ME]'s draft fitting the [ACTIVE CURRENT TOPIC] in this exact order: "
                            + "1) Short & Casual, 2) Polite & Balanced, 3) Detailed & Complete.";
                } else if ("CHILL".equals(selectedVibe)) {
                    toneInstr = "Generate 3 distinct replies all matching this style/stance: super chill, relaxed, casual, friendly, short texting vibe.";
                } else if ("PRO".equals(selectedVibe)) {
                    toneInstr = "Generate 3 distinct replies all matching this style/stance: warm, polite, respectful, and professional (no slang).";
                } else if ("WITTY".equals(selectedVibe)) {
                    toneInstr = "Generate 3 distinct replies all matching this style/stance: playful, clever, warm, lighthearted wit.";
                } else {
                    toneInstr = "Generate 3 distinct replies covering 3 styles in this exact order: "
                            + "1) Short & Casual (quick natural 1-liner matching [ME]'s texting style), "
                            + "2) Polite & Balanced (warm, clear, and natural), "
                            + "3) Detailed & Complete (thoughtful response addressing every point in the active topic).";
                }

                String sys = "You are a 1st-Person Human Ghostwriter writing the next text message strictly AS [ME] (the phone owner) to [PARTNER].\n"
                        + "CURRENT REAL TIME: " + nowTimeStr + "\n"
                        + contactDossierBlock
                        + "CRITICAL RULES:\n"
                        + "1. IDENTITY: Write strictly in the first person (\"I\", \"me\", \"my\") as the human user [ME]. NEVER identify as an AI, NEVER mention \"Iris\" or \"Iris Copilot\", and NEVER sound like a customer-service bot.\n"
                        + "2. SPEAKER DIRECTION: [ME] is the phone owner sending this message. [PARTNER] is the other person. Answer [PARTNER]'s questions/comments (including media tags like [Photo], [Video], [Voice Note], [Missed Call]) from [ME]'s point of view. If [ME] sent the very last message on screen, write a natural follow-up from [ME] (do NOT answer [ME]'s own message as if you were [PARTNER]).\n"
                        + "3. TOPIC BOUNDARY ISOLATION: Focus 100% on the [ACTIVE CURRENT TOPIC] and the >>> LATEST ACTIVE TURN TO RESPOND TO <<<. Completely ignore any finished discussions inside [OLDER RESOLVED TOPIC — ENDED EARLIER]. Never mix old resolved topics with the new active topic.\n"
                        + "4. LANGUAGE & TONE MATCH: Match the exact language (English, Hinglish, Hindi, Spanish, etc.), slang, formality, and rhythm used by [ME] in the chat.\n"
                        + "5. CONTEXT & MEMORY: Use current real time and the User Memory Vault below when relevant.\n"
                        + toneInstr + styleDir
                        + (memoryBlock.isEmpty() ? "" : "\n" + memoryBlock)
                        + "\nReturn ONLY a valid JSON array of 3 strings: [\"reply1\", \"reply2\", \"reply3\"]. No markdown wrapper, no explanation.";

                String usr = bioDir + structuredContext + "\nGhostwrite 3 ready-to-send replies from [ME] for the active current topic now:";

                String raw = queryLLMDirect(sys, usr);
                if (raw != null && !raw.trim().isEmpty()) {
                    // Parse JSON array identically to Copilot Smart Reply (with clean newline fallback)
                    String trimmedRaw = raw.trim();
                    int arrStart = trimmedRaw.indexOf('[');
                    int arrEnd = trimmedRaw.lastIndexOf(']');
                    if (arrStart >= 0 && arrEnd > arrStart) {
                        try {
                            JSONArray arr = new JSONArray(trimmedRaw.substring(arrStart, arrEnd + 1));
                            for (int i = 0; i < arr.length() && parsed.size() < 3; i++) {
                                String item = arr.optString(i, "")
                                        .replaceAll("^\\[ME\\]:?\\s*", "")
                                        .trim();
                                if (item.length() >= 2 && item.length() <= 240) {
                                    parsed.add(item);
                                }
                            }
                        } catch (Exception ignored) {}
                    }
                    if (parsed.isEmpty()) {
                        for (String line : trimmedRaw.split("\n")) {
                            String cleaned = line.replaceAll("^\\s*(?:[-•*]|\\d+[.):])\\s*", "")
                                    .replaceAll("^\\[ME\\]:?\\s*", "")
                                    .replaceAll("^[\"']|[\"'],?$", "")
                                    .trim();
                            if (cleaned.length() >= 2 && cleaned.length() <= 240
                                    && !cleaned.equals("[") && !cleaned.equals("]") && !cleaned.startsWith("```")) {
                                parsed.add(cleaned);
                                if (parsed.size() >= 3) break;
                            }
                        }
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "Auto-suggest LLM query failed, using instant fallback", e);
            }
            if (parsed.isEmpty()) {
                if ("ME".equals(lastRole)) {
                    parsed.add("Let me know when you're free");
                    parsed.add("Any update?");
                    parsed.add("No rush 👍");
                } else {
                    parsed.add("Sounds good!");
                    parsed.add("Okay, got it 👍");
                    parsed.add("Give me a minute");
                }
            }
            mainHandler.post(() -> {
                if (seq != autoSuggestSeq.get()) return;
                isAutoSuggestInFlight = false;
                if (!isAutoSuggestAttached) return;
                cachedAutoSuggestReplies.clear();
                cachedAutoSuggestReplies.addAll(parsed);
                renderAutoSuggestChips(parsed, msgKey);
            });
        });
    }

    public static void syncMemoryState(Context context, String memoriesJson, String historyJson) {
        if (context == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor ed = prefs.edit();
            if (memoriesJson != null && !memoriesJson.isEmpty()) {
                writeEncryptedPref(ed, KEY_MEMORY_VAULT, memoriesJson);
            }
            if (historyJson != null && !historyJson.isEmpty()) {
                writeEncryptedPref(ed, KEY_CONVERSATION_HISTORY, historyJson);
            }
            ed.apply();
        } catch (Exception ignored) {}
    }

    // NEXT-GEN: Zero-Switch Inline Notification AI Replies (Reply to WhatsApp/Telegram/SMS from inside ANY app or game)
    private LinearLayout inlineNotifReplyView;
    private boolean isInlineNotifAttached = false;
    private final Runnable hideInlineNotifRunnable = this::hideInlineNotifBanner;

    public static void onIncomingReplyableNotification(final JSONObject notif) {
        final IrisFloatingCopilot inst = instance;
        if (inst == null || notif == null) return;
        inst.handleIncomingReplyableNotification(notif);
    }

    private void hideInlineNotifBanner() {
        mainHandler.removeCallbacks(hideInlineNotifRunnable);
        if (isInlineNotifAttached && inlineNotifReplyView != null) {
            try {
                windowManager.removeView(inlineNotifReplyView);
            } catch (Exception ignored) {
            } finally {
                isInlineNotifAttached = false;
                inlineNotifReplyView = null;
            }
        }
    }

    private void handleIncomingReplyableNotification(final JSONObject notif) {
        if (!isEnabled || !autoChatSuggest || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
        final String pkg = notif.optString("packageName", "");
        final String notifKey = notif.optString("key", notif.optString("id", pkg));
        final String sender = notif.optString("title", "").trim();
        final String message = notif.optString("text", "").trim();
        if (pkg.isEmpty() || sender.isEmpty() || message.isEmpty()) return;
        // Skip if user is already inside that same messaging app
        if (pkg.equals(currentPackage)) return;

        final String dossierBlock = loadContactDossierBlock(sender);
        final String styleDir = getPersonalStyleDirective();
        final String nowTimeStr = new java.text.SimpleDateFormat("EEEE, h:mm a", java.util.Locale.getDefault()).format(new java.util.Date());

        executor.execute(() -> {
            List<String> replies = new ArrayList<>();
            try {
                String sys = "You are a 1st-Person Human Ghostwriter generating 2 ultra-fast inline notification replies strictly AS [ME] to " + sender + ".\n"
                        + "CURRENT REAL TIME: " + nowTimeStr + "\n"
                        + dossierBlock + styleDir
                        + "\nMatch the exact language/script (English/Hinglish/Hindi). Max 8 words each. "
                        + "Return ONLY a valid JSON array of 2 strings: [\"reply1\", \"reply2\"].";
                String usr = "Incoming message from " + sender + ": \"" + message + "\"\n2 instant 1-tap replies from [ME]:";
                String raw = queryLLMDirect(sys, usr);
                if (raw != null) {
                    int sIdx = raw.indexOf('[');
                    int eIdx = raw.lastIndexOf(']');
                    if (sIdx >= 0 && eIdx > sIdx) {
                        JSONArray arr = new JSONArray(raw.substring(sIdx, eIdx + 1));
                        for (int i = 0; i < arr.length() && replies.size() < 2; i++) {
                            String r = arr.optString(i, "").trim();
                            if (r.length() >= 2 && r.length() <= 90) replies.add(r);
                        }
                    }
                }
            } catch (Exception ignored) {}
            if (replies.isEmpty()) {
                replies.add("Got it, texting you in a bit!");
                replies.add("Okay 👍");
            }
            mainHandler.post(() -> showInlineNotifBanner(sender, message, notifKey, replies));
        });
    }

    private void showInlineNotifBanner(String sender, String message, String notifKey, List<String> replies) {
        if (!isEnabled || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
        hideInlineNotifBanner();
        try {
            LinearLayout card = new LinearLayout(service);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dpToPx(12), dpToPx(8), dpToPx(12), dpToPx(9));

            GradientDrawable bg = new GradientDrawable();
            bg.setCornerRadius(dpToPx(18));
            bg.setColor(Color.parseColor("#F2060B18"));
            bg.setStroke(dpToPx(1), Color.parseColor("#7700F2FF"));
            card.setBackground(bg);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                card.setElevation(dpToPx(16));
            }

            LinearLayout top = new LinearLayout(service);
            top.setOrientation(LinearLayout.HORIZONTAL);
            top.setGravity(Gravity.CENTER_VERTICAL);

            TextView titleView = new TextView(service);
            titleView.setText("⚡ " + sender + " · " + (message.length() > 42 ? message.substring(0, 42) + "…" : message));
            titleView.setTextColor(Color.WHITE);
            titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
            titleView.setSingleLine(true);
            titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
            top.addView(titleView, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            TextView dismissBtn = new TextView(service);
            dismissBtn.setText("✕");
            dismissBtn.setTextColor(Color.parseColor("#99FFFFFF"));
            dismissBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
            dismissBtn.setPadding(dpToPx(8), dpToPx(2), dpToPx(2), dpToPx(2));
            dismissBtn.setOnClickListener(v -> hideInlineNotifBanner());
            top.addView(dismissBtn);
            card.addView(top);

            LinearLayout chipRow = new LinearLayout(service);
            chipRow.setOrientation(LinearLayout.HORIZONTAL);
            chipRow.setPadding(0, dpToPx(6), 0, 0);
            for (int i = 0; i < replies.size(); i++) {
                final String replyText = replies.get(i);
                TextView chip = new TextView(service);
                chip.setText("↩ " + replyText);
                chip.setTextColor(Color.parseColor("#00F2FF"));
                chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
                chip.setMaxLines(1);
                chip.setEllipsize(android.text.TextUtils.TruncateAt.END);
                chip.setGravity(Gravity.CENTER);
                chip.setPadding(dpToPx(8), dpToPx(5), dpToPx(8), dpToPx(5));
                GradientDrawable cbg = new GradientDrawable();
                cbg.setCornerRadius(dpToPx(10));
                cbg.setColor(Color.parseColor("#1C00F2FF"));
                cbg.setStroke(dpToPx(0.8f), Color.parseColor("#6600F2FF"));
                chip.setBackground(cbg);
                chip.setOnClickListener(v -> {
                    v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    boolean sent = IrisNotificationListenerService.sendInlineReply(service, notifKey, replyText);
                    hideInlineNotifBanner();
                    Toast.makeText(service, sent ? "🚀 Replied to " + sender + "!" : "📋 Reply copied!", Toast.LENGTH_SHORT).show();
                    if (!sent) copyToClipboard(replyText);
                });
                LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                if (i < replies.size() - 1) clp.setMarginEnd(dpToPx(6));
                chipRow.addView(chip, clp);
            }
            card.addView(chipRow);

            DisplayMetrics dm = service.getResources().getDisplayMetrics();
            int width = Math.min(dpToPx(340), (int) (dm.widthPixels * 0.92f));
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    width,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                            ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                            : WindowManager.LayoutParams.TYPE_PHONE,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
            );
            lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            lp.y = dpToPx(42);

            card.setAlpha(0f);
            card.setTranslationY(-dpToPx(28));
            windowManager.addView(card, lp);
            inlineNotifReplyView = card;
            isInlineNotifAttached = true;
            card.animate().alpha(1f).translationY(0f).setDuration(240L)
                    .setInterpolator(new android.view.animation.OvershootInterpolator(1.05f)).start();
            mainHandler.postDelayed(hideInlineNotifRunnable, 11000L);
        } catch (Exception e) {
            Log.e(TAG, "Failed to show inline notif reply banner", e);
        }
    }

    public boolean isForegroundIrisHome() {
        if (MainActivity.isIrisHomeResumed) return true;
        String irisPkg = service.getPackageName();
        // If IrisAssistActivity just paused MainActivity < 450ms ago while the user was on IRIS Home
        if ((System.currentTimeMillis() - MainActivity.lastIrisHomePausedAtMs < 450L)
                && (currentPackage == null || currentPackage.isEmpty() || irisPkg.equals(currentPackage))) {
            return true;
        }
        return false;
    }

    public static boolean triggerInAppAuroraAssistant(Context ctx) {
        if (ctx != null && isScreenLocked(ctx)) return false;
        IrisFloatingCopilot copilot = getInstance();
        if (copilot == null) {
            IrisAccessibilityService svc = IrisAccessibilityService.getInstance();
            if (svc != null) {
                initialize(svc);
                copilot = getInstance();
            }
        }
        if (copilot == null) return false;
        // When user is inside IRIS Home, return false so IRIS Home's own Top Bar + Dock Bar with Aurora lights trigger!
        if (copilot.isForegroundIrisHome()) {
            final IrisFloatingCopilot homeCopilot = copilot;
            homeCopilot.mainHandler.post(homeCopilot::hideAuroraScreenOverlay);
            return false;
        }
        final IrisFloatingCopilot activeCopilot = copilot;
        activeCopilot.mainHandler.post(activeCopilot::showAuroraScreenOverlay);
        return true;
    }

    private void initAuroraTts() {
        try {
            auroraTts = new TextToSpeech(service.getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS && auroraTts != null) {
                    try {
                        auroraTts.setLanguage(java.util.Locale.US);
                        auroraTts.setSpeechRate(0.98f);
                        isAuroraTtsReady = true;
                        auroraTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override
                            public void onStart(String utteranceId) {
                                mainHandler.post(() -> {
                                    auroraModeState = 2; // SPEAKING
                                    updateTopIslandBorderStyle();
                                    if (auroraStatusBadge != null) {
                                        auroraStatusBadge.setText("SPEAKING");
                                    }
                                });
                            }

                            @Override
                            public void onDone(String utteranceId) {
                                mainHandler.post(() -> {
                                    if (!isAuroraAttached) return;
                                    if ("AURORA_GOODBYE".equals(utteranceId)) {
                                        hideAuroraScreenOverlay();
                                        return;
                                    }
                                    // Automatically re-open microphone for multi-turn conversation continuity!
                                    if (auroraFollowupCount < 5) {
                                        auroraFollowupCount++;
                                        auroraModeState = 0;
                                        updateTopIslandBorderStyle();
                                        if (auroraStatusBadge != null) {
                                            auroraStatusBadge.setText("LISTENING");
                                        }
                                        mainHandler.postDelayed(() -> {
                                            if (isAuroraAttached && auroraModeState != 1) {
                                                startAuroraVoiceListening(true);
                                            }
                                        }, 250L);
                                    } else {
                                        auroraModeState = 3;
                                        updateTopIslandBorderStyle();
                                        if (auroraStatusBadge != null) {
                                            auroraStatusBadge.setText("READY");
                                        }
                                    }
                                });
                            }

                            @Override
                            public void onError(String utteranceId) {
                                mainHandler.post(() -> {
                                    if (isAuroraAttached) {
                                        auroraModeState = 3;
                                        updateTopIslandBorderStyle();
                                    }
                                });
                            }
                        });
                    } catch (Exception ignored) {}
                }
            });
        } catch (Exception ignored) {}
    }

    private void speakAuroraText(String text, String utteranceId) {
        if (text == null || text.trim().isEmpty()) return;
        String cleanSpoken = text
                .replaceAll("\\[\\[[^\\]]*\\]\\]", "")
                .replaceAll("[*_~`#>]", "")
                .trim();
        if (cleanSpoken.isEmpty()) return;
        if (auroraTts != null && isAuroraTtsReady) {
            try {
                auroraModeState = 2;
                updateTopIslandBorderStyle();
                Bundle params = new Bundle();
                auroraTts.speak(cleanSpoken, TextToSpeech.QUEUE_FLUSH, params, utteranceId != null ? utteranceId : ("AURORA_TURN_" + System.currentTimeMillis()));
                return;
            } catch (Exception ignored) {}
        }
        // Fallback when TTS engine is not ready yet: ensure Top Island never stays stuck in THINKING
        mainHandler.post(() -> {
            if (!isAuroraAttached) return;
            if ("AURORA_GOODBYE".equals(utteranceId)) {
                hideAuroraScreenOverlay();
                return;
            }
            auroraModeState = 3;
            updateTopIslandBorderStyle();
            if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
        });
    }

    private void stopAuroraTts() {
        if (auroraTts != null) {
            try { auroraTts.stop(); } catch (Exception ignored) {}
        }
    }

    private void updateTopIslandBorderStyle() {
        if (topIslandBg == null) return;
        int strokeColor;
        int statusTextColor;
        if (auroraModeState == 0) {
            // LISTENING -> Cyber Cyan (matches TopAppBar.jsx isListening)
            strokeColor = Color.parseColor("#F200F2FF");
            statusTextColor = Color.parseColor("#00F2FF");
        } else if (auroraModeState == 1) {
            // THINKING / GENERATING -> Emerald Green (matches TopAppBar.jsx isGenerating)
            strokeColor = Color.parseColor("#E610B981");
            statusTextColor = Color.parseColor("#34D399");
        } else if (auroraModeState == 2) {
            // SPEAKING -> Electric Purple (matches TopAppBar.jsx isSpeaking)
            strokeColor = Color.parseColor("#E6A855F7");
            statusTextColor = Color.parseColor("#C084FC");
        } else {
            strokeColor = Color.parseColor("#6600F2FF");
            statusTextColor = Color.parseColor("#80DEEA");
        }
        topIslandBg.setStroke(dpToPx(1.2f), strokeColor);
        if (auroraStatusBadge != null) {
            auroraStatusBadge.setTextColor(statusTextColor);
        }
        if (topIslandClockText != null) {
            java.text.SimpleDateFormat sdf = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault());
            topIslandClockText.setText("⦿ " + sdf.format(new java.util.Date()));
        }
    }

    private void stopTopIslandSpring() {
        if (topIslandSpringCallback != null) {
            try { Choreographer.getInstance().removeFrameCallback(topIslandSpringCallback); } catch (Exception ignored) {}
            topIslandSpringCallback = null;
        }
    }

    private void morphTopIslandToState(final boolean hasBodyContent, final boolean isOpeningImpulse) {
        if (topIslandCard == null) return;
        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int screenW = dm.widthPixels > 0 ? dm.widthPixels : 1080;

        final float targetW;
        final float targetH;
        final float targetR;

        if (!hasBodyContent) {
            // Wake / Listening Pill state (matches TopAppBar.jsx aiWakeWidth = 316dp, aiWakeHeight = 44dp)
            targetW = Math.min(dpToPx(316), screenW - dpToPx(24));
            targetH = dpToPx(42);
            targetR = dpToPx(22);
            if (topIslandBodyBay != null) topIslandBodyBay.setVisibility(View.GONE);
        } else {
            // Expanded Result Top Bar state (matches TopAppBar.jsx aiExpandedWidth = 352dp)
            targetW = Math.min(dpToPx(356), screenW - dpToPx(18));
            if (topIslandBodyBay != null) {
                topIslandBodyBay.setVisibility(View.VISIBLE);
                int widthSpec = View.MeasureSpec.makeMeasureSpec((int) targetW - dpToPx(26), View.MeasureSpec.AT_MOST);
                int heightSpec = View.MeasureSpec.makeMeasureSpec(dpToPx(220), View.MeasureSpec.AT_MOST);
                topIslandBodyBay.measure(widthSpec, heightSpec);
            }
            int bodyMeasuredH = (topIslandBodyBay != null && topIslandBodyBay.getMeasuredHeight() > 0)
                    ? topIslandBodyBay.getMeasuredHeight()
                    : dpToPx(76);
            targetH = Math.min(dpToPx(215), Math.max(dpToPx(94), dpToPx(38) + bodyMeasuredH));
            targetR = dpToPx(26);
        }

        if (isOpeningImpulse) {
            islandCurW = dpToPx(204);
            islandCurH = dpToPx(34);
            islandCurR = dpToPx(19);
            islandCurSx = 0.88f;
            islandCurSy = 0.85f;
            islandVelW = dpToPx(640);
            islandVelH = dpToPx(280);
            islandVelSx = 1.6f;
            islandVelSy = 1.9f;
        } else {
            islandVelW += dpToPx(260);
            islandVelH += dpToPx(320);
            islandVelSx += 0.75f;
            islandVelSy += 1.15f;
        }

        stopTopIslandSpring();
        final long[] lastNs = new long[]{0L};

        topIslandSpringCallback = new Choreographer.FrameCallback() {
            @Override
            public void doFrame(long frameTimeNanos) {
                if (!isAuroraAttached || topIslandCard == null) {
                    topIslandSpringCallback = null;
                    return;
                }
                float dt = lastNs[0] == 0L ? (1f / 120f) : Math.min(0.032f, Math.max(0.001f, (frameTimeNanos - lastNs[0]) / 1_000_000_000f));
                lastNs[0] = frameTimeNanos;

                float step = 1f / 240f;
                float rem = dt;
                // Exact Hooke's Law spring parameters from TopAppBar.jsx (kDim = 215, cDim = 13.2, kScale = 240, cScale = 13.8)
                final float kDim = 215f;
                final float cDim = 13.2f;
                final float kScale = 240f;
                final float cScale = 13.8f;

                while (rem > 0f) {
                    float h = Math.min(step, rem);
                    rem -= h;

                    float aw = -kDim * (islandCurW - targetW) - cDim * islandVelW;
                    islandVelW += aw * h;
                    islandCurW += islandVelW * h;

                    float ah = -kDim * (islandCurH - targetH) - cDim * islandVelH;
                    islandVelH += ah * h;
                    islandCurH += islandVelH * h;

                    float ar = -kDim * (islandCurR - targetR) - cDim * islandVelR;
                    islandVelR += ar * h;
                    islandCurR += islandVelR * h;

                    float asx = -kScale * (islandCurSx - 1f) - cScale * islandVelSx;
                    islandVelSx += asx * h;
                    islandCurSx += islandVelSx * h;

                    float asy = -kScale * (islandCurSy - 1f) - cScale * islandVelSy;
                    islandVelSy += asy * h;
                    islandCurSy += islandVelSy * h;
                }

                int wPx = Math.max(dpToPx(150), Math.round(islandCurW));
                int hPx = Math.max(dpToPx(30), Math.round(islandCurH));
                float rPx = Math.max(dpToPx(14), islandCurR);

                ViewGroup.LayoutParams lp = topIslandCard.getLayoutParams();
                if (lp != null) {
                    lp.width = wPx;
                    lp.height = hPx;
                    topIslandCard.setLayoutParams(lp);
                }
                if (topIslandBg != null) {
                    topIslandBg.setCornerRadius(rPx);
                }
                topIslandCard.setPivotX(wPx * 0.5f);
                topIslandCard.setPivotY(0f);
                topIslandCard.setScaleX(Math.max(0.84f, Math.min(1.18f, islandCurSx)));
                topIslandCard.setScaleY(Math.max(0.84f, Math.min(1.22f, islandCurSy)));

                boolean settled =
                        Math.abs(islandCurW - targetW) < 0.6f &&
                        Math.abs(islandCurH - targetH) < 0.6f &&
                        Math.abs(islandCurSx - 1f) < 0.003f &&
                        Math.abs(islandCurSy - 1f) < 0.003f &&
                        Math.abs(islandVelW) < 2f &&
                        Math.abs(islandVelH) < 2f;

                if (settled) {
                    islandCurW = targetW;
                    islandCurH = targetH;
                    islandCurR = targetR;
                    islandCurSx = 1f;
                    islandCurSy = 1f;
                    islandVelW = 0f;
                    islandVelH = 0f;
                    islandVelR = 0f;
                    islandVelSx = 0f;
                    islandVelSy = 0f;
                    if (lp != null) {
                        lp.width = Math.round(targetW);
                        lp.height = Math.round(targetH);
                        topIslandCard.setLayoutParams(lp);
                    }
                    if (topIslandBg != null) topIslandBg.setCornerRadius(targetR);
                    topIslandCard.setScaleX(1f);
                    topIslandCard.setScaleY(1f);
                    topIslandSpringCallback = null;
                } else {
                    Choreographer.getInstance().postFrameCallback(this);
                }
            }
        };
        Choreographer.getInstance().postFrameCallback(topIslandSpringCallback);
    }

    private void createAuroraOverlayView() {
        // Transparent top-centered arena that renders directly over the Status Bar / Camera Cutout (no aurora edge glow!)
        auroraOverlayRoot = new FrameLayout(service);
        auroraOverlayRoot.setClipChildren(false);
        auroraOverlayRoot.setClipToPadding(false);
        auroraOverlayRoot.setBackgroundColor(Color.TRANSPARENT);
        auroraOverlayRoot.setPadding(dpToPx(8), dpToPx(6), dpToPx(8), dpToPx(18));

        // The Morphing IRIS Top Bar Island (1:1 Native Twin of TopAppBar.jsx)
        topIslandCard = new LinearLayout(service);
        topIslandCard.setOrientation(LinearLayout.VERTICAL);
        topIslandCard.setPadding(dpToPx(13), dpToPx(6), dpToPx(13), dpToPx(10));
        topIslandCard.setClipChildren(true);
        topIslandCard.setClipToPadding(true);

        topIslandBg = new GradientDrawable();
        topIslandBg.setShape(GradientDrawable.RECTANGLE);
        topIslandBg.setCornerRadius(dpToPx(22));
        topIslandBg.setColor(Color.parseColor("#F2060912"));
        topIslandBg.setStroke(dpToPx(1.2f), Color.parseColor("#F200F2FF"));
        topIslandCard.setBackground(topIslandBg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            topIslandCard.setElevation(dpToPx(20));
        }

        // Tapping the Top Bar triggers a follow-up voice listen (matches iris-notch-followup in TopAppBar.jsx)
        topIslandCard.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            stopAuroraTts();
            auroraFollowupCount = 0;
            startAuroraVoiceListening(false);
        });

        // TOP ROW (26dp tall): Split left & right around the physical center 48dp camera punch-hole!
        LinearLayout topSensorRow = new LinearLayout(service);
        topSensorRow.setOrientation(LinearLayout.HORIZONTAL);
        topSensorRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams topRowLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dpToPx(26)
        );

        // Left Wing of Punch-Hole: Fingerprint pulse + Time
        topIslandClockText = new TextView(service);
        java.text.SimpleDateFormat sdf = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault());
        topIslandClockText.setText("⦿ " + sdf.format(new java.util.Date()));
        topIslandClockText.setTextColor(Color.parseColor("#00F2FF"));
        topIslandClockText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        topIslandClockText.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        topIslandClockText.setSingleLine(true);
        LinearLayout.LayoutParams leftWingLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        topSensorRow.addView(topIslandClockText, leftWingLp);

        // Center 48dp Camera Punch-Hole Clearance Gap (keeps text clear of physical front camera lens)
        View cameraHoleGap = new View(service);
        LinearLayout.LayoutParams holeLp = new LinearLayout.LayoutParams(dpToPx(48), ViewGroup.LayoutParams.MATCH_PARENT);
        topSensorRow.addView(cameraHoleGap, holeLp);

        // Right Wing of Punch-Hole: Live State + Insert Button + Mic + Close
        LinearLayout rightWing = new LinearLayout(service);
        rightWing.setOrientation(LinearLayout.HORIZONTAL);
        rightWing.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams rightWingLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.25f);

        auroraStatusBadge = new TextView(service);
        auroraStatusBadge.setText("LISTENING");
        auroraStatusBadge.setTextColor(Color.parseColor("#00F2FF"));
        auroraStatusBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        auroraStatusBadge.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        auroraStatusBadge.setSingleLine(true);
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        badgeLp.setMarginEnd(dpToPx(6));
        rightWing.addView(auroraStatusBadge, badgeLp);

        auroraInjectButton = new TextView(service);
        auroraInjectButton.setText("⚡ INSERT");
        auroraInjectButton.setTextColor(Color.parseColor("#041019"));
        auroraInjectButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9f);
        auroraInjectButton.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        auroraInjectButton.setPadding(dpToPx(7), dpToPx(2), dpToPx(7), dpToPx(2));
        GradientDrawable injectBg = new GradientDrawable();
        injectBg.setCornerRadius(dpToPx(10));
        injectBg.setColor(Color.parseColor("#00FFB2"));
        auroraInjectButton.setBackground(injectBg);
        auroraInjectButton.setVisibility(View.GONE);
        LinearLayout.LayoutParams injectLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        injectLp.setMarginEnd(dpToPx(5));
        auroraInjectButton.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            if (!lastAuroraDraftReply.isEmpty()) {
                boolean ok = injectText(lastAuroraDraftReply);
                copyToClipboard(lastAuroraDraftReply);
                Toast.makeText(service, ok ? "⚡ Reply inserted!" : "📋 Copied to clipboard!", Toast.LENGTH_SHORT).show();
            }
        });
        rightWing.addView(auroraInjectButton, injectLp);

        auroraMicButton = new TextView(service);
        auroraMicButton.setText("🎙️");
        auroraMicButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        auroraMicButton.setGravity(Gravity.CENTER);
        auroraMicButton.setPadding(dpToPx(4), dpToPx(2), dpToPx(4), dpToPx(2));
        auroraMicButton.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            stopAuroraTts();
            auroraFollowupCount = 0;
            startAuroraVoiceListening(false);
        });
        rightWing.addView(auroraMicButton);

        TextView closeAuroraBtn = new TextView(service);
        closeAuroraBtn.setText("✕");
        closeAuroraBtn.setTextColor(Color.parseColor("#99FFFFFF"));
        closeAuroraBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        closeAuroraBtn.setGravity(Gravity.CENTER);
        closeAuroraBtn.setPadding(dpToPx(6), dpToPx(2), dpToPx(2), dpToPx(2));
        closeAuroraBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            hideAuroraScreenOverlay();
        });
        rightWing.addView(closeAuroraBtn);

        topSensorRow.addView(rightWing, rightWingLp);
        topIslandCard.addView(topSensorRow, topRowLp);

        // LOWER BAY INSIDE THE SAME SINGLE TOP ISLAND (Below the physical camera punch-hole, matches aiBodyRef in TopAppBar.jsx)
        topIslandBodyBay = new LinearLayout(service);
        topIslandBodyBay.setOrientation(LinearLayout.VERTICAL);
        topIslandBodyBay.setPadding(0, dpToPx(5), 0, 0);

        View divider = new View(service);
        divider.setBackgroundColor(Color.parseColor("#16FFFFFF"));
        topIslandBodyBay.addView(divider, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dpToPx(1)));

        // Live User Spoken Transcript
        auroraUserTranscriptView = new TextView(service);
        auroraUserTranscriptView.setTextColor(Color.WHITE);
        auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        auroraUserTranscriptView.setTypeface(null, android.graphics.Typeface.BOLD);
        auroraUserTranscriptView.setMaxLines(2);
        auroraUserTranscriptView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        auroraUserTranscriptView.setPadding(0, dpToPx(5), 0, dpToPx(2));
        topIslandBodyBay.addView(auroraUserTranscriptView);

        // AI Result Scrollable Bay inside the Top Bar (matches max-h-[82px] in TopAppBar.jsx)
        ScrollView aiScroll = new ScrollView(service);
        aiScroll.setVerticalScrollBarEnabled(false);
        auroraAiResponseView = new TextView(service);
        auroraAiResponseView.setTextColor(Color.parseColor("#F5FFFFFF"));
        auroraAiResponseView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        auroraAiResponseView.setLineSpacing(dpToPx(1.5f), 1.0f);
        auroraAiResponseView.setPadding(0, dpToPx(2), 0, dpToPx(4));
        auroraAiResponseView.setVisibility(View.GONE);
        aiScroll.addView(auroraAiResponseView);
        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        topIslandBodyBay.addView(aiScroll, scrollLp);

        // Compact Quick Screen-Reading Pills inside the Top Bar
        HorizontalScrollView chipsScroll = new HorizontalScrollView(service);
        chipsScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chipsRow = new LinearLayout(service);
        chipsRow.setOrientation(LinearLayout.HORIZONTAL);
        chipsRow.setPadding(0, dpToPx(4), 0, dpToPx(2));

        String[][] auroraQuickChips = new String[][]{
                {"📖 Read Screen", "Read everything currently on my screen and summarize what is happening concisely."},
                {"💬 Reply to Screen", "Read the active conversation on my screen and draft the best 1st-person reply for me to send right now."},
                {"📸 Vision Scan", "__VISION_SCAN__"},
                {"🔔 Catch Me Up", "__NOTIF_DIGEST__"},
                {"📝 Save Note", "Extract the key facts, tasks, or notes from my screen and save them to my notes and memory vault."},
                {"🧠 What to say?", "Based on what the other person is asking on my screen, tell me what I should reply."}
        };
        for (final String[] chipData : auroraQuickChips) {
            TextView chip = new TextView(service);
            chip.setText(chipData[0]);
            chip.setTextColor(Color.parseColor("#00F2FF"));
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
            chip.setTypeface(null, android.graphics.Typeface.BOLD);
            chip.setPadding(dpToPx(9), dpToPx(3.5f), dpToPx(9), dpToPx(3.5f));
            GradientDrawable cBg = new GradientDrawable();
            cBg.setCornerRadius(dpToPx(12));
            cBg.setColor(Color.parseColor("#1F00F2FF"));
            cBg.setStroke(dpToPx(0.8f), Color.parseColor("#5500F2FF"));
            chip.setBackground(cBg);
            LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            cLp.setMarginEnd(dpToPx(6));
            chip.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                stopAuroraVoiceListening();
                stopAuroraTts();
                if ("__VISION_SCAN__".equals(chipData[1])) {
                    executeTopIslandVisionScan("Analyze this screen image carefully. Solve any questions, explain images/charts/memes, and summarize key visual details concisely.");
                } else if ("__NOTIF_DIGEST__".equals(chipData[1])) {
                    executeTopIslandNotificationDigest();
                } else {
                    executeAuroraScreenQuery(chipData[1]);
                }
            });
            chipsRow.addView(chip, cLp);
        }
        chipsScroll.addView(chipsRow);
        topIslandBodyBay.addView(chipsScroll);

        topIslandCard.addView(topIslandBodyBay);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
                dpToPx(312),
                dpToPx(42)
        );
        cardLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        auroraOverlayRoot.addView(topIslandCard, cardLp);

        auroraParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_INSET_DECOR
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
        );
        auroraParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        auroraParams.x = 0;
        auroraParams.y = 0;
        // Critical for rendering directly inside the top status bar / camera punch-hole cutout area!
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            auroraParams.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            auroraParams.setFitInsetsTypes(0);
        }
    }

    public void showAuroraScreenOverlay() {
        if (isScreenLocked(service)) return;
        hideAutoSuggestBox();
        lastAuroraShownAtMs = System.currentTimeMillis();
        // Snapshot the current screen immediately before showing the Top Bar Island
        lastAuroraScreenContext = extractScreenContext();
        lastAuroraDraftReply = "";
        auroraFollowupCount = 0;
        auroraModeState = 0;
        updateTopIslandBorderStyle();

        String appDisplay = (lastAuroraScreenContext != null && lastAuroraScreenContext.appName != null && !lastAuroraScreenContext.appName.isEmpty())
                ? lastAuroraScreenContext.appName
                : "Screen";
        if (auroraStatusBadge != null) {
            auroraStatusBadge.setText("LISTENING");
        }
        if (auroraUserTranscriptView != null) {
            auroraUserTranscriptView.setText("Listening on " + appDisplay + "...");
            auroraUserTranscriptView.setTextColor(Color.WHITE);
            auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        }
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setText("");
            auroraAiResponseView.setVisibility(View.GONE);
        }
        if (auroraInjectButton != null) {
            auroraInjectButton.setVisibility(View.GONE);
        }

        if (auroraOverlayRoot != null && isAuroraAttached && !auroraOverlayRoot.isAttachedToWindow()) {
            isAuroraAttached = false;
        }
        if (!isAuroraAttached && auroraOverlayRoot != null) {
            try {
                auroraOverlayRoot.setAlpha(1f);
                windowManager.addView(auroraOverlayRoot, auroraParams);
                isAuroraAttached = true;
            } catch (Exception e) {
                Log.e(TAG, "Failed to attach Top Bar Island overlay", e);
            }
        }
        // Spring open the Top Bar Island right over the status bar / punch-hole camera!
        morphTopIslandToState(true, true);
        startAuroraVoiceListening(false);
    }

    public void hideAuroraScreenOverlay() {
        stopAuroraVoiceListening();
        stopAuroraTts();
        stopTopIslandSpring();
        if (isAuroraAttached && auroraOverlayRoot != null) {
            try {
                windowManager.removeView(auroraOverlayRoot);
            } catch (Exception ignored) {
            } finally {
                isAuroraAttached = false;
            }
        }
    }

    private void stopAuroraVoiceListening() {
        isAuroraListening = false;
        auroraVoiceLevel = 0f;
        if (auroraMicButton != null) auroraMicButton.setText("🎙️");
        if (auroraSpeechRecognizer != null) {
            try { auroraSpeechRecognizer.cancel(); } catch (Exception ignored) {}
        }
    }

    private void destroyAuroraSpeechRecognizer() {
        if (auroraSpeechRecognizer != null) {
            try { auroraSpeechRecognizer.destroy(); } catch (Exception ignored) {}
            auroraSpeechRecognizer = null;
        }
    }

    private void startAuroraVoiceListening(final boolean isFollowup) {
        if (!isAuroraAttached) return;
        stopAuroraTts();
        if (androidx.core.content.ContextCompat.checkSelfPermission(service, android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            auroraModeState = 3;
            updateTopIslandBorderStyle();
            if (auroraStatusBadge != null) auroraStatusBadge.setText("MIC OFF");
            if (auroraUserTranscriptView != null) auroraUserTranscriptView.setText("Grant microphone permission in IRIS Settings.");
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(service)) {
            auroraModeState = 3;
            updateTopIslandBorderStyle();
            if (auroraStatusBadge != null) auroraStatusBadge.setText("NO STT");
            return;
        }
        try {
            if (auroraSpeechRecognizer == null) {
                auroraSpeechRecognizer = SpeechRecognizer.createSpeechRecognizer(service);
                auroraSpeechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override
                    public void onReadyForSpeech(Bundle params) {
                        auroraModeState = 0;
                        updateTopIslandBorderStyle();
                        if (auroraStatusBadge != null) auroraStatusBadge.setText("LISTENING");
                        if (auroraMicButton != null) auroraMicButton.setText("🔴");
                    }

                    @Override
                    public void onBeginningOfSpeech() {}

                    @Override
                    public void onRmsChanged(float rmsdB) {
                        auroraVoiceLevel = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
                    }

                    @Override
                    public void onBufferReceived(byte[] buffer) {}

                    @Override
                    public void onEndOfSpeech() {
                        auroraVoiceLevel = 0f;
                        isAuroraListening = false;
                        if (auroraMicButton != null) auroraMicButton.setText("🎙️");
                    }

                    @Override
                    public void onError(int error) {
                        auroraVoiceLevel = 0f;
                        isAuroraListening = false;
                        if (auroraMicButton != null) auroraMicButton.setText("🎙️");
                        // Destroy and recreate recognizer on fatal/busy states so future listens never permanently fail
                        if (error == SpeechRecognizer.ERROR_CLIENT
                                || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                                || error == 11) {
                            destroyAuroraSpeechRecognizer();
                        }
                        auroraModeState = 3;
                        updateTopIslandBorderStyle();
                        if (auroraStatusBadge != null) {
                            auroraStatusBadge.setText(isFollowup ? "READY" : "TAP 🎙️");
                        }
                    }

                    @Override
                    public void onResults(Bundle results) {
                        isAuroraListening = false;
                        auroraVoiceLevel = 0f;
                        if (auroraMicButton != null) auroraMicButton.setText("🎙️");
                        ArrayList<String> matches = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                        if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                            String spoken = matches.get(0).trim();
                            if (!spoken.isEmpty()) {
                                executeAuroraScreenQuery(spoken);
                            }
                        }
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        ArrayList<String> partials = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                        if (partials != null && !partials.isEmpty() && partials.get(0) != null) {
                            String p = partials.get(0).trim();
                            if (!p.isEmpty() && auroraUserTranscriptView != null) {
                                auroraUserTranscriptView.setText(p);
                                morphTopIslandToState(true, false);
                            }
                        }
                    }

                    @Override
                    public void onEvent(int eventType, Bundle params) {}
                });
            }

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            isAuroraListening = true;
            auroraModeState = 0;
            updateTopIslandBorderStyle();
            if (auroraMicButton != null) auroraMicButton.setText("🔴");
            auroraSpeechRecognizer.startListening(intent);
        } catch (Exception e) {
            isAuroraListening = false;
            if (auroraMicButton != null) auroraMicButton.setText("🎙️");
        }
    }

    private final Runnable clipboardPortalAutoCloseRunnable = () -> {
        if (isAuroraAttached && !isAuroraListening && auroraModeState == 3) {
            hideAuroraScreenOverlay();
        }
    };

    // SUPERPOWER 6: Context-Chained Clipboard Super-Portal in the Top Bar Island
    public void showClipboardSuperPortal(String copiedText) {
        if (isScreenLocked(service) || isForegroundIrisHome() || copiedText == null || copiedText.trim().isEmpty()) return;
        mainHandler.removeCallbacks(clipboardPortalAutoCloseRunnable);
        lastAuroraScreenContext = extractScreenContext();
        auroraFollowupCount = 0;
        auroraModeState = 3;
        updateTopIslandBorderStyle();

        String preview = copiedText.replaceAll("\\s+", " ").trim();
        if (preview.length() > 54) preview = preview.substring(0, 54) + "…";

        boolean looksLikeCode = copiedText.contains("{") || copiedText.contains("function ") || copiedText.contains("Exception") || copiedText.contains("error:");
        boolean looksLikeSchedule = copiedText.matches("(?i).*\\b(tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|meeting|deadline|\\d{1,2}:\\d{2}|\\d{1,2}\\s*(am|pm))\\b.*");
        String suggestedActionHint = looksLikeCode ? "Tap 🎙️ or a chip to debug/explain copied code"
                : looksLikeSchedule ? "Tap 🎙️ or '📝 Save Note' to save schedule/task"
                : "Tap 🎙️ or a chip below to summarize, translate, or reply";

        if (auroraStatusBadge != null) {
            auroraStatusBadge.setText("📋 COPIED");
        }
        if (auroraUserTranscriptView != null) {
            auroraUserTranscriptView.setText("📋 “" + preview + "”");
            auroraUserTranscriptView.setTextColor(Color.WHITE);
            auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        }
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText(suggestedActionHint);
        }
        if (auroraInjectButton != null) {
            auroraInjectButton.setVisibility(View.GONE);
        }

        if (auroraOverlayRoot != null && isAuroraAttached && !auroraOverlayRoot.isAttachedToWindow()) {
            isAuroraAttached = false;
        }
        if (!isAuroraAttached && auroraOverlayRoot != null) {
            try {
                auroraOverlayRoot.setAlpha(1f);
                windowManager.addView(auroraOverlayRoot, auroraParams);
                isAuroraAttached = true;
            } catch (Exception ignored) {}
        }
        morphTopIslandToState(true, true);
        mainHandler.postDelayed(clipboardPortalAutoCloseRunnable, 4800L);
    }

    // SUPERPOWER 4: Per-Contact Relationship Memory & Writing Style Dossier
    private void updateContactDossier(String partnerName, String writingDna, List<String> activeTopicTurns) {
        if (partnerName == null || partnerName.trim().isEmpty()) return;
        String cleanPartner = partnerName.trim();
        if (cleanPartner.length() < 2 || cleanPartner.equalsIgnoreCase("Unknown")) return;
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject allDossiers = new JSONObject(readEncryptedPref(prefs, KEY_CONTACT_DOSSIERS, "{}"));
            if (allDossiers.length() > 40 && !allDossiers.has(cleanPartner)) {
                java.util.Iterator<String> it = allDossiers.keys();
                if (it.hasNext()) allDossiers.remove(it.next());
            }
            JSONObject dossier = allDossiers.optJSONObject(cleanPartner);
            if (dossier == null) dossier = new JSONObject();

            if (writingDna != null && !writingDna.isEmpty()) {
                dossier.put("writingDna", writingDna);
            }
            if (activeTopicTurns != null && !activeTopicTurns.isEmpty()) {
                String lastTurn = activeTopicTurns.get(activeTopicTurns.size() - 1);
                if (lastTurn != null && lastTurn.length() > 3) {
                    dossier.put("lastTopic", lastTurn.length() > 140 ? lastTurn.substring(0, 140) : lastTurn);
                }
            }
            dossier.put("updatedAt", System.currentTimeMillis());
            allDossiers.put(cleanPartner, dossier);
            SharedPreferences.Editor ed = prefs.edit();
            writeEncryptedPref(ed, KEY_CONTACT_DOSSIERS, allDossiers.toString());
            ed.apply();
        } catch (Exception ignored) {}
    }

    private String loadContactDossierBlock(String partnerName) {
        if (partnerName == null || partnerName.trim().isEmpty()) return "";
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject allDossiers = new JSONObject(readEncryptedPref(prefs, KEY_CONTACT_DOSSIERS, "{}"));
            JSONObject dossier = allDossiers.optJSONObject(partnerName.trim());
            if (dossier == null) return "";
            StringBuilder sb = new StringBuilder("\n[PER-CONTACT RELATIONSHIP DOSSIER FOR ").append(partnerName.trim()).append("]:\n");
            String dna = dossier.optString("writingDna", "");
            String lastTopic = dossier.optString("lastTopic", "");
            if (!dna.isEmpty()) sb.append("- Your Learned Texting Style with ").append(partnerName.trim()).append(": ").append(dna).append("\n");
            if (!lastTopic.isEmpty()) sb.append("- Previous Remembered Chat Context: ").append(lastTopic).append("\n");
            return sb.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    // SUPERPOWER 2: Live Visual Screen Capture ("Snapshot to Ask" with Gemini Multimodal Vision in Top Bar Island)
    public void executeTopIslandVisionScan(final String visionQuestion) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setVisibility(View.VISIBLE);
                auroraAiResponseView.setText("Live Vision requires Android 11+.");
            }
            return;
        }
        mainHandler.removeCallbacks(clipboardPortalAutoCloseRunnable);
        auroraModeState = 1;
        updateTopIslandBorderStyle();
        if (auroraStatusBadge != null) auroraStatusBadge.setText("📸 VISION");
        if (auroraUserTranscriptView != null) {
            auroraUserTranscriptView.setText("📸 Visual Screen Snapshot");
            auroraUserTranscriptView.setTextColor(Color.parseColor("#88FFFFFF"));
            auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        }
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText("Capturing live pixels & analyzing with Gemini Vision...");
        }
        morphTopIslandToState(true, false);

        // Briefly hide Top Island for 90ms so screenshot captures only the clean app underneath
        if (auroraOverlayRoot != null) auroraOverlayRoot.setVisibility(View.INVISIBLE);

        mainHandler.postDelayed(() -> {
            try {
                service.takeScreenshot(Display.DEFAULT_DISPLAY, executor, new AccessibilityService.TakeScreenshotCallback() {
                    @Override
                    public void onSuccess(AccessibilityService.ScreenshotResult screenshot) {
                        mainHandler.post(() -> {
                            if (auroraOverlayRoot != null) auroraOverlayRoot.setVisibility(View.VISIBLE);
                        });
                        HardwareBuffer hb = null;
                        Bitmap hwBitmap = null;
                        Bitmap swBitmap = null;
                        try {
                            hb = screenshot.getHardwareBuffer();
                            hwBitmap = hb != null ? Bitmap.wrapHardwareBuffer(hb, screenshot.getColorSpace()) : null;
                            if (hwBitmap != null) {
                                swBitmap = hwBitmap.copy(Bitmap.Config.ARGB_8888, false);
                                hwBitmap.recycle();
                                hwBitmap = null;
                                hb.close();
                                hb = null;

                                int maxW = 960;
                                if (swBitmap != null && swBitmap.getWidth() > maxW) {
                                    int newH = (int) ((float) swBitmap.getHeight() * maxW / swBitmap.getWidth());
                                    Bitmap scaled = Bitmap.createScaledBitmap(swBitmap, maxW, newH, true);
                                    swBitmap.recycle();
                                    swBitmap = scaled;
                                }
                                if (swBitmap == null) throw new Exception("Failed to decode screen bitmap");
                                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                                swBitmap.compress(Bitmap.CompressFormat.JPEG, 76, baos);
                                swBitmap.recycle();
                                swBitmap = null;
                                String base64Jpeg = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

                                String prompt = (visionQuestion != null && !visionQuestion.isEmpty())
                                        ? visionQuestion + " Answer concisely in 1 to 3 spoken sentences."
                                        : "Analyze this screen image carefully. Solve any questions or problems shown, explain images/diagrams, and answer in 2 crisp sentences.";
                                String resp = queryGeminiVision(prompt, base64Jpeg);
                                final String cleanVisionOut = (resp != null ? resp : "")
                                        .replaceAll("[*_#`]", "")
                                        .trim();
                                recordNativeMemoryAndTurn("[Vision Scan] " + (visionQuestion != null ? visionQuestion : "Analyze screen"), cleanVisionOut);
                                mainHandler.post(() -> {
                                    if (!isAuroraAttached) return;
                                    auroraModeState = 3;
                                    updateTopIslandBorderStyle();
                                    if (auroraStatusBadge != null) auroraStatusBadge.setText("VISION");
                                    if (auroraAiResponseView != null) {
                                        auroraAiResponseView.setVisibility(View.VISIBLE);
                                        auroraAiResponseView.setText(cleanVisionOut.isEmpty() ? "No visual details detected." : cleanVisionOut);
                                    }
                                    morphTopIslandToState(true, false);
                                    speakAuroraText(cleanVisionOut, "AURORA_VISION_" + System.currentTimeMillis());
                                });
                            } else {
                                mainHandler.post(() -> {
                                    auroraModeState = 3;
                                    updateTopIslandBorderStyle();
                                    if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
                                    if (auroraAiResponseView != null) {
                                        auroraAiResponseView.setVisibility(View.VISIBLE);
                                        auroraAiResponseView.setText("Could not capture screen image.");
                                    }
                                    morphTopIslandToState(true, false);
                                });
                            }
                        } catch (Exception e) {
                            mainHandler.post(() -> {
                                auroraModeState = 3;
                                updateTopIslandBorderStyle();
                                if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
                                if (auroraAiResponseView != null) {
                                    auroraAiResponseView.setVisibility(View.VISIBLE);
                                    auroraAiResponseView.setText("Vision error: " + e.getMessage());
                                }
                                morphTopIslandToState(true, false);
                            });
                        } finally {
                            if (swBitmap != null && !swBitmap.isRecycled()) {
                                try { swBitmap.recycle(); } catch (Exception ignored) {}
                            }
                            if (hwBitmap != null && !hwBitmap.isRecycled()) {
                                try { hwBitmap.recycle(); } catch (Exception ignored) {}
                            }
                            if (hb != null) {
                                try { hb.close(); } catch (Exception ignored) {}
                            }
                        }
                    }

                    @Override
                    public void onFailure(int errorCode) {
                        mainHandler.post(() -> {
                            auroraModeState = 3;
                            updateTopIslandBorderStyle();
                            if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
                            if (auroraOverlayRoot != null) auroraOverlayRoot.setVisibility(View.VISIBLE);
                            if (auroraAiResponseView != null) {
                                auroraAiResponseView.setVisibility(View.VISIBLE);
                                auroraAiResponseView.setText("Screenshot throttled by OS — try again in 1 second.");
                            }
                            morphTopIslandToState(true, false);
                        });
                    }
                });
            } catch (Exception e) {
                if (auroraOverlayRoot != null) auroraOverlayRoot.setVisibility(View.VISIBLE);
            }
        }, 95L);
    }

    // SUPERPOWER 3: Cross-App Notification Brain ("Catch Me Up" Priority Digest)
    public void executeTopIslandNotificationDigest() {
        mainHandler.removeCallbacks(clipboardPortalAutoCloseRunnable);
        auroraModeState = 1;
        updateTopIslandBorderStyle();
        if (auroraStatusBadge != null) auroraStatusBadge.setText("🔔 DIGEST");
        if (auroraUserTranscriptView != null) {
            auroraUserTranscriptView.setText("🔔 Catch Me Up — Unread Notifications");
            auroraUserTranscriptView.setTextColor(Color.parseColor("#88FFFFFF"));
            auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        }
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText("Scanning notifications across apps...");
        }
        morphTopIslandToState(true, false);

        executor.execute(() -> {
            try {
                IrisNotificationListenerService notifSvc = IrisNotificationListenerService.getInstance();
                org.json.JSONArray notifArr = notifSvc != null ? notifSvc.getActiveNotificationsJson() : null;
                if (notifArr == null || notifArr.length() == 0) {
                    final String emptyMsg = "You're all caught up — zero unread notifications.";
                    mainHandler.post(() -> {
                        if (!isAuroraAttached) return;
                        auroraModeState = 3;
                        updateTopIslandBorderStyle();
                        if (auroraAiResponseView != null) {
                            auroraAiResponseView.setVisibility(View.VISIBLE);
                            auroraAiResponseView.setText(emptyMsg);
                        }
                        morphTopIslandToState(true, false);
                        speakAuroraText(emptyMsg, "AURORA_NOTIF_" + System.currentTimeMillis());
                    });
                    return;
                }

                StringBuilder notifBlock = new StringBuilder();
                int count = Math.min(12, notifArr.length());
                for (int i = 0; i < count; i++) {
                    JSONObject n = notifArr.optJSONObject(i);
                    if (n == null) continue;
                    String pkg = n.optString("packageId", n.optString("packageName", ""));
                    if (pkg.equals(service.getPackageName()) || pkg.contains("systemui")) continue;
                    String app = n.optString("appName", resolveAppLabel(pkg));
                    String title = n.optString("title", "");
                    String text = n.optString("text", "");
                    if (!title.isEmpty() || !text.isEmpty()) {
                        notifBlock.append("- [").append(app).append("] ").append(title).append(": ").append(text).append("\n");
                    }
                }

                if (notifBlock.length() == 0) {
                    final String cleanMsg = "You're all caught up — no important unread messages.";
                    mainHandler.post(() -> {
                        if (auroraAiResponseView != null) auroraAiResponseView.setText(cleanMsg);
                        morphTopIslandToState(true, false);
                        speakAuroraText(cleanMsg, "AURORA_NOTIF_" + System.currentTimeMillis());
                    });
                    return;
                }

                String sysPrompt = "You are IRIS Notification Brain. Group and summarize the user's unread notifications by priority in 2 crisp spoken sentences (messages from people first, then deliveries/alerts). No markdown symbols.";
                String rawDigest = queryLLMDirect(sysPrompt, "[UNREAD NOTIFICATIONS]:\n" + notifBlock, "Catch me up on my notifications");
                final String cleanDigest = rawDigest.replaceAll("[*_#`]", "").trim();

                mainHandler.post(() -> {
                    if (!isAuroraAttached) return;
                    if (auroraAiResponseView != null) {
                        auroraAiResponseView.setVisibility(View.VISIBLE);
                        auroraAiResponseView.setText(cleanDigest);
                    }
                    morphTopIslandToState(true, false);
                    speakAuroraText(cleanDigest, "AURORA_NOTIF_" + System.currentTimeMillis());
                });
            } catch (Exception e) {
                mainHandler.post(() -> {
                    if (auroraAiResponseView != null) auroraAiResponseView.setText("Could not summarize notifications: " + e.getMessage());
                    morphTopIslandToState(true, false);
                });
            }
        });
    }

    // SUPERPOWER 1: Universal Autonomous Multi-Step App & OS Action Agent ("Do It For Me" Mode)
    private static String lookupContactPhoneNumber(Context ctx, String contactName) {
        if (ctx == null || contactName == null || contactName.trim().isEmpty()) return null;
        if (androidx.core.content.ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.READ_CONTACTS)
                != PackageManager.PERMISSION_GRANTED) {
            return null;
        }
        String query = contactName.trim().toLowerCase(java.util.Locale.ROOT);
        android.database.Cursor cursor = null;
        try {
            cursor = ctx.getContentResolver().query(
                    android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{
                            android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                            android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER
                    },
                    null, null, null
            );
            String bestNumber = null;
            int bestScore = 0;
            if (cursor != null) {
                int nameIdx = cursor.getColumnIndex(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int numIdx = cursor.getColumnIndex(android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER);
                while (cursor.moveToNext()) {
                    String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                    String number = numIdx >= 0 ? cursor.getString(numIdx) : null;
                    if (name == null || number == null) continue;
                    String lowerName = name.trim().toLowerCase(java.util.Locale.ROOT);
                    int score = 0;
                    if (lowerName.equals(query)) score = 100;
                    else if (lowerName.startsWith(query + " ") || lowerName.endsWith(" " + query)) score = 85;
                    else if (lowerName.startsWith(query)) score = 75;
                    else if (lowerName.contains(query)) score = 60;
                    if (score > bestScore) {
                        bestScore = score;
                        bestNumber = number;
                        if (score == 100) break;
                    }
                }
            }
            if (bestNumber != null) {
                String digits = bestNumber.replaceAll("[^0-9+]", "");
                if (digits.startsWith("+")) {
                    return digits.substring(1);
                }
                if (digits.length() == 10) {
                    String country = java.util.Locale.getDefault().getCountry();
                    if ("IN".equalsIgnoreCase(country)) return "91" + digits;
                    if ("US".equalsIgnoreCase(country) || "CA".equalsIgnoreCase(country)) return "1" + digits;
                }
                return digits;
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                try { cursor.close(); } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private static String findInstalledPackageByAppName(Context ctx, String appQuery) {
        if (ctx == null || appQuery == null || appQuery.trim().isEmpty()) return null;
        String q = appQuery.trim().toLowerCase(java.util.Locale.ROOT);
        if (q.contains("youtube")) return "com.google.android.youtube";
        if (q.contains("whatsapp") || q.contains("whats app")) return "com.whatsapp";
        if (q.contains("spotify")) return "com.spotify.music";
        if (q.contains("instagram") || q.equals("insta")) return "com.instagram.android";
        if (q.contains("chrome")) return "com.android.chrome";
        if (q.contains("maps")) return "com.google.android.apps.maps";
        if (q.contains("play store") || q.contains("playstore")) return "com.android.vending";
        if (q.contains("amazon")) return "in.amazon.mShop.android.shopping";
        if (q.contains("flipkart")) return "com.flipkart.android";
        try {
            PackageManager pm = ctx.getPackageManager();
            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<android.content.pm.ResolveInfo> apps = pm.queryIntentActivities(mainIntent, 0);
            for (android.content.pm.ResolveInfo ri : apps) {
                CharSequence lbl = ri.loadLabel(pm);
                if (lbl != null && lbl.toString().toLowerCase(java.util.Locale.ROOT).contains(q)) {
                    return ri.activityInfo.packageName;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    public static String executeAutonomousCommandStatic(Context ctx, final String rawInput) {
        if (ctx == null || rawInput == null || rawInput.trim().isEmpty()) return null;
        final String cleanInput = rawInput.trim()
                .replaceAll("(?i)\\bwhats\\s+app\\b", "whatsapp")
                .replaceAll("(?i)\\byou\\s+tube\\b", "youtube")
                .replaceAll("(?i)\\bplay\\s+store\\b", "playstore")
                .trim();

        // 1. WHATSAPP — Natural phrasing with or without "saying":
        //    - "text Rahul how are you in whatsapp"
        //    - "send how are you to Rahul on whatsapp"
        //    - "message Mom on whatsapp saying I reached"
        //    - "open whatsapp and text Rahul how are you"
        String waContact = null;
        String waBody = null;
        boolean waAutoSend = cleanInput.matches("(?i).*\\b(?:and\\s+send|send\\s+it)\\s*[.!]?$")
                || cleanInput.matches("(?i)^send\\s+.*");

        Matcher waDirectEnd = Pattern.compile(
                "(?i)^(?:open\\s+whatsapp\\s+and\\s+)?(?:send\\s+(?:a\\s+)?(?:whatsapp|message)\\s+to|message|whatsapp|text)\\s+([A-Za-z][A-Za-z0-9_]{1,22})\\s+(?:saying|that|with|:)?\\s*(.+?)\\s+(?:on|in)\\s+whatsapp(?:\\s+and\\s+send)?[.!]?$"
        ).matcher(cleanInput);
        Matcher waSendTo = Pattern.compile(
                "(?i)^(?:open\\s+whatsapp\\s+and\\s+)?send\\s+(?:a\\s+message\\s+)?(.+?)\\s+to\\s+([A-Za-z][A-Za-z0-9_\\s]{1,24}?)\\s+(?:on|in)\\s+whatsapp[.!]?$"
        ).matcher(cleanInput);
        Matcher waSaying = Pattern.compile(
                "(?i)^(?:open\\s+whatsapp\\s+and\\s+)?(?:send\\s+(?:a\\s+)?(?:whatsapp|message)\\s+to|message|whatsapp|text)\\s+([A-Za-z0-9_\\s]{2,28}?)\\s+(?:(?:on|in)\\s+whatsapp\\s+)?(?:saying|that|with|:)\\s+(.+)$"
        ).matcher(cleanInput);
        Matcher waOpenFirst = Pattern.compile(
                "(?i)^open\\s+whatsapp\\s+and\\s+(?:message|text|send\\s+to)\\s+([A-Za-z][A-Za-z0-9_]{1,22})\\s+(.+)$"
        ).matcher(cleanInput);

        if (waDirectEnd.find()) {
            waContact = waDirectEnd.group(1).trim();
            waBody = waDirectEnd.group(2).trim();
        } else if (waSendTo.find()) {
            waBody = waSendTo.group(1).trim();
            waContact = waSendTo.group(2).trim();
        } else if (waSaying.find()) {
            waContact = waSaying.group(1).trim();
            waBody = waSaying.group(2).trim();
        } else if (waOpenFirst.find()) {
            waContact = waOpenFirst.group(1).trim();
            waBody = waOpenFirst.group(2).trim();
        }

        if (waContact != null && waBody != null && !waBody.isEmpty()) {
            waBody = waBody.replaceAll("(?i)\\s+(?:on|in)\\s+whatsapp\\s*$", "")
                    .replaceAll("(?i)\\s+and\\s+send\\s*[.!]?$", "")
                    .trim();
            final String finalContact = waContact;
            final String finalBody = waBody;
            final boolean finalAutoSend = waAutoSend;
            IrisFloatingCopilot copilot = getInstance();
            if (copilot != null) {
                copilot.mainHandler.post(() -> copilot.runAutonomousWhatsAppFlow(finalContact, finalBody, finalAutoSend));
                return "Opening WhatsApp to message " + finalContact + ".";
            }
            // Direct deep-link even if Accessibility service isn't running
            String phone = lookupContactPhoneNumber(ctx, finalContact);
            if (phone != null && !phone.isEmpty()) {
                try {
                    String waUrl = "https://api.whatsapp.com/send?phone=" + phone + "&text=" + URLEncoder.encode(finalBody, "UTF-8");
                    Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(waUrl));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                    return "Opened WhatsApp chat with " + finalContact + " with your message ready.";
                } catch (Exception ignored) {}
            }
        }

        // 2. YOUTUBE — "open youtube and search jai hanuman" / "play jai hanuman on youtube" / "search jai hanuman on youtube"
        Matcher ytMatcher = Pattern.compile(
                "(?i)^(?:open\\s+youtube\\s+(?:and\\s+)?(?:search(?:\\s+for)?|play|find|look\\s+up)|search\\s+youtube\\s+(?:for\\s+)?|youtube\\s+(?:search(?:\\s+for)?|play)|play\\s+on\\s+youtube)\\s+(.+)$|^(?:play|search(?:\\s+for)?|watch)\\s+(.+?)\\s+(?:on|in)\\s+youtube$"
        ).matcher(cleanInput);
        if (ytMatcher.find()) {
            final String q = (ytMatcher.group(1) != null ? ytMatcher.group(1) : ytMatcher.group(2)).trim();
            final boolean autoPlay = cleanInput.toLowerCase(java.util.Locale.ROOT).contains("play ");
            IrisFloatingCopilot copilot = getInstance();
            if (copilot != null) {
                copilot.mainHandler.post(() -> copilot.runAutonomousYouTubeFlow(q, autoPlay));
                return (autoPlay ? "Playing " : "Searching YouTube for ") + q + ".";
            }
            try {
                Intent ytIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=" + URLEncoder.encode(q, "UTF-8")));
                ytIntent.setPackage("com.google.android.youtube");
                ytIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(ytIntent);
                return "Searching YouTube for " + q + ".";
            } catch (Exception e) {
                try {
                    Intent webYt = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=" + URLEncoder.encode(q, "UTF-8")));
                    webYt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(webYt);
                    return "Searching YouTube for " + q + ".";
                } catch (Exception ignored) {}
            }
        }

        // 3. SPOTIFY — "open spotify and play/search <Query>" / "play <Query> on spotify"
        Matcher spotifyMatcher = Pattern.compile(
                "(?i)^(?:open\\s+spotify\\s+(?:and\\s+)?(?:search(?:\\s+for)?|play)|search\\s+spotify\\s+(?:for\\s+)?|spotify\\s+(?:search|play))\\s+(.+)$|^(?:play|search(?:\\s+for)?)\\s+(.+?)\\s+(?:on|in)\\s+spotify$"
        ).matcher(cleanInput);
        if (spotifyMatcher.find()) {
            String q = (spotifyMatcher.group(1) != null ? spotifyMatcher.group(1) : spotifyMatcher.group(2)).trim();
            try {
                Intent spIntent = new Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH);
                spIntent.setPackage("com.spotify.music");
                spIntent.putExtra(android.app.SearchManager.QUERY, q);
                spIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(spIntent);
                return "Playing " + q + " on Spotify.";
            } catch (Exception e) {
                try {
                    Intent spUri = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("spotify:search:" + URLEncoder.encode(q, "UTF-8")));
                    spUri.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(spUri);
                    return "Searching Spotify for " + q + ".";
                } catch (Exception ignored) {}
            }
        }

        // 4. GOOGLE MAPS — "navigate to <Place>" / "open maps and search <Place>" / "directions to <Place>"
        Matcher mapMatcher = Pattern.compile(
                "(?i)^(?:navigate\\s+to|get\\s+directions\\s+to|directions\\s+to|take\\s+me\\s+to|open\\s+(?:google\\s+)?maps\\s+(?:and\\s+)?(?:navigate\\s+to|search(?:\\s+for)?|find))\\s+(.+)$|^(?:search|find)\\s+(.+?)\\s+(?:on|in)\\s+(?:google\\s+)?maps$"
        ).matcher(cleanInput);
        if (mapMatcher.find()) {
            String place = (mapMatcher.group(1) != null ? mapMatcher.group(1) : mapMatcher.group(2)).trim();
            boolean isNav = cleanInput.toLowerCase(java.util.Locale.ROOT).contains("navigate")
                    || cleanInput.toLowerCase(java.util.Locale.ROOT).contains("direction")
                    || cleanInput.toLowerCase(java.util.Locale.ROOT).contains("take me");
            try {
                String uriStr = isNav
                        ? "google.navigation:q=" + URLEncoder.encode(place, "UTF-8")
                        : "geo:0,0?q=" + URLEncoder.encode(place, "UTF-8");
                Intent mapIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(uriStr));
                mapIntent.setPackage("com.google.android.apps.maps");
                mapIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(mapIntent);
                return (isNav ? "Starting Google Maps navigation to " : "Searching Google Maps for ") + place + ".";
            } catch (Exception ignored) {}
        }

        // 5. CHROME / GOOGLE SEARCH — "open chrome and search <Query>" / "search <Query> on google/chrome"
        Matcher chromeMatcher = Pattern.compile(
                "(?i)^(?:open\\s+(?:chrome|google|browser)\\s+(?:and\\s+)?search(?:\\s+for)?|google\\s+search|search\\s+(?:on\\s+)?(?:chrome|google)(?:\\s+for)?)\\s+(.+)$|^search(?:\\s+for)?\\s+(.+?)\\s+(?:on|in)\\s+(?:chrome|google)$"
        ).matcher(cleanInput);
        if (chromeMatcher.find()) {
            String q = (chromeMatcher.group(1) != null ? chromeMatcher.group(1) : chromeMatcher.group(2)).trim();
            try {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com/search?q=" + URLEncoder.encode(q, "UTF-8")));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(webIntent);
                return "Searching Google for " + q + ".";
            } catch (Exception ignored) {}
        }

        // 6. PLAY STORE — "open playstore and search <App>" / "search <App> on playstore"
        Matcher psMatcher = Pattern.compile(
                "(?i)^(?:open\\s+playstore\\s+(?:and\\s+)?(?:search(?:\\s+for)?|install|download)|search\\s+playstore\\s+(?:for\\s+)?)\\s+(.+)$|^(?:search|download|install)\\s+(.+?)\\s+(?:on|from|in)\\s+playstore$"
        ).matcher(cleanInput);
        if (psMatcher.find()) {
            String q = (psMatcher.group(1) != null ? psMatcher.group(1) : psMatcher.group(2)).trim();
            try {
                Intent psIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("market://search?q=" + URLEncoder.encode(q, "UTF-8")));
                psIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(psIntent);
                return "Searching Play Store for " + q + ".";
            } catch (Exception ignored) {}
        }

        // 7. AMAZON / FLIPKART — "open amazon and search <Item>" / "search <Item> on amazon"
        Matcher shopMatcher = Pattern.compile(
                "(?i)^(?:open\\s+(amazon|flipkart)\\s+(?:and\\s+)?search(?:\\s+for)?|search\\s+(amazon|flipkart)\\s+(?:for\\s+)?)\\s+(.+)$|^search(?:\\s+for)?\\s+(.+?)\\s+(?:on|in)\\s+(amazon|flipkart)$"
        ).matcher(cleanInput);
        if (shopMatcher.find()) {
            String store = (shopMatcher.group(1) != null ? shopMatcher.group(1) : (shopMatcher.group(2) != null ? shopMatcher.group(2) : shopMatcher.group(5))).toLowerCase(java.util.Locale.ROOT);
            String q = (shopMatcher.group(3) != null ? shopMatcher.group(3) : shopMatcher.group(4)).trim();
            try {
                String url = "flipkart".equals(store)
                        ? "https://www.flipkart.com/search?q=" + URLEncoder.encode(q, "UTF-8")
                        : "https://www.amazon.in/s?k=" + URLEncoder.encode(q, "UTF-8");
                Intent shopIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                shopIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(shopIntent);
                return "Searching " + store + " for " + q + ".";
            } catch (Exception ignored) {}
        }

        // 8. GMAIL / EMAIL COMPOSE — "email <addr> about <subject> saying <body>" / "send email to <addr> saying <body>"
        Matcher emailMatcher = Pattern.compile(
                "(?i)^(?:open\\s+gmail\\s+and\\s+)?(?:send\\s+(?:an?\\s+)?(?:email|mail)\\s+to|email|gmail)\\s+([^\\s]+@[^\\s]+|[A-Za-z0-9._-]+)(?:\\s+(?:about|subject)\\s+(.+?))?(?:\\s+(?:saying|body|that|with|:)\\s+(.+))?$"
        ).matcher(cleanInput);
        if (emailMatcher.find() && (cleanInput.toLowerCase(java.util.Locale.ROOT).contains("email") || cleanInput.toLowerCase(java.util.Locale.ROOT).contains("gmail") || cleanInput.toLowerCase(java.util.Locale.ROOT).contains("mail"))) {
            String recipient = emailMatcher.group(1) != null ? emailMatcher.group(1).trim() : "";
            String subject = emailMatcher.group(2) != null ? emailMatcher.group(2).trim() : "";
            String body = emailMatcher.group(3) != null ? emailMatcher.group(3).trim() : "";
            if (!recipient.isEmpty() && (!subject.isEmpty() || !body.isEmpty())) {
                try {
                    Intent mailIntent = new Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("mailto:" + (recipient.contains("@") ? recipient : "")));
                    if (!subject.isEmpty()) mailIntent.putExtra(Intent.EXTRA_SUBJECT, subject);
                    if (!body.isEmpty()) mailIntent.putExtra(Intent.EXTRA_TEXT, body);
                    mailIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(mailIntent);
                    return "Opened email compose for " + recipient + ".";
                } catch (Exception ignored) {}
            }
        }

        // 9. TELEGRAM — "text/message <Name> <Message> on/in telegram"
        Matcher tgMatcher = Pattern.compile(
                "(?i)^(?:open\\s+telegram\\s+and\\s+)?(?:send\\s+(?:a\\s+)?(?:telegram|message)\\s+to|message|telegram|text)\\s+([A-Za-z0-9_]{2,24})\\s+(?:saying|that|with|:)?\\s*(.+?)\\s+(?:on|in)\\s+telegram[.!]?$"
        ).matcher(cleanInput);
        if (tgMatcher.find()) {
            String user = tgMatcher.group(1).trim();
            String msg = tgMatcher.group(2).trim();
            try {
                String tgUrl = "https://t.me/" + URLEncoder.encode(user, "UTF-8") + "?text=" + URLEncoder.encode(msg, "UTF-8");
                Intent tgIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(tgUrl));
                tgIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(tgIntent);
                return "Opening Telegram chat with " + user + ".";
            } catch (Exception ignored) {}
        }

        // 10. SWIGGY / ZOMATO — "open swiggy/zomato and search <Food>" / "order <Food> on swiggy/zomato"
        Matcher foodMatcher = Pattern.compile(
                "(?i)^(?:open\\s+(swiggy|zomato)\\s+(?:and\\s+)?(?:search(?:\\s+for)?|order|find)|(?:order|search)\\s+(swiggy|zomato)\\s+(?:for\\s+)?)\\s+(.+)$|^(?:order|search(?:\\s+for)?|find)\\s+(.+?)\\s+(?:on|in|from)\\s+(swiggy|zomato)$"
        ).matcher(cleanInput);
        if (foodMatcher.find()) {
            String app = (foodMatcher.group(1) != null ? foodMatcher.group(1) : (foodMatcher.group(2) != null ? foodMatcher.group(2) : foodMatcher.group(5))).toLowerCase(java.util.Locale.ROOT);
            String q = (foodMatcher.group(3) != null ? foodMatcher.group(3) : foodMatcher.group(4)).trim();
            try {
                String url = "zomato".equals(app)
                        ? "https://www.zomato.com/search?q=" + URLEncoder.encode(q, "UTF-8")
                        : "https://www.swiggy.com/search?query=" + URLEncoder.encode(q, "UTF-8");
                Intent foodIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                foodIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(foodIntent);
                return "Searching " + app + " for " + q + ".";
            } catch (Exception ignored) {}
        }

        // 11. X / TWITTER — "open twitter/x and search <Topic>" / "search <Topic> on twitter/x"
        Matcher xMatcher = Pattern.compile(
                "(?i)^(?:open\\s+(?:twitter|x)\\s+(?:and\\s+)?search(?:\\s+for)?|search\\s+(?:twitter|x)\\s+(?:for\\s+)?)\\s+(.+)$|^search(?:\\s+for)?\\s+(.+?)\\s+(?:on|in)\\s+(?:twitter|x)$"
        ).matcher(cleanInput);
        if (xMatcher.find()) {
            String q = (xMatcher.group(1) != null ? xMatcher.group(1) : xMatcher.group(2)).trim();
            try {
                Intent xIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://x.com/search?q=" + URLEncoder.encode(q, "UTF-8")));
                xIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(xIntent);
                return "Searching X for " + q + ".";
            } catch (Exception ignored) {}
        }

        // 12. UBER — "book an uber to <Place>" / "uber to <Place>"
        Matcher uberMatcher = Pattern.compile(
                "(?i)^(?:book\\s+(?:an?\\s+)?uber\\s+to|open\\s+uber\\s+and\\s+(?:go|ride|book)\\s+to|uber\\s+to)\\s+(.+)$"
        ).matcher(cleanInput);
        if (uberMatcher.find()) {
            String dest = uberMatcher.group(1).trim();
            try {
                String uberUrl = "https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=" + URLEncoder.encode(dest, "UTF-8");
                Intent uberIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(uberUrl));
                uberIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(uberIntent);
                return "Opening Uber ride to " + dest + ".";
            } catch (Exception ignored) {}
        }

        // 13. GENERIC COMPOUND APP SEARCH — "open <AnyApp> and search <Query>" (with auto IME Enter submit!)
        Matcher genericSearch = Pattern.compile(
                "(?i)^open\\s+([A-Za-z0-9\\s]{2,24}?)\\s+and\\s+(?:search(?:\\s+for)?|find|look\\s+up)\\s+(.+)$"
        ).matcher(cleanInput);
        if (genericSearch.find()) {
            final String appName = genericSearch.group(1).trim();
            final String q = genericSearch.group(2).trim();
            final String pkg = findInstalledPackageByAppName(ctx, appName);
            if (pkg != null) {
                IrisFloatingCopilot copilot = getInstance();
                if (copilot != null) {
                    copilot.mainHandler.post(() -> copilot.runGenericAppSearchFlow(pkg, appName, q));
                    return "Opening " + appName + " and searching for " + q + ".";
                }
            }
        }

        return null;
    }

    public boolean tryExecuteAutonomousAgentCommand(final String cleanInput) {
        String res = executeAutonomousCommandStatic(service, cleanInput);
        if (res != null) {
            mainHandler.post(() -> {
                if (auroraAiResponseView != null) {
                    auroraAiResponseView.setVisibility(View.VISIBLE);
                    auroraAiResponseView.setText("⚡ " + res);
                }
                morphTopIslandToState(true, false);
            });
            return true;
        }
        return false;
    }

    private void runGenericAppSearchFlow(final String targetPkg, final String appName, final String query) {
        try {
            Intent launch = service.getPackageManager().getLaunchIntentForPackage(targetPkg);
            if (launch == null) return;
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            service.startActivity(launch);
            mainHandler.postDelayed(() -> {
                if (!targetPkg.equals(currentPackage)) return;
                clickSearchControlInCurrentApp();
                mainHandler.postDelayed(() -> {
                    if (!targetPkg.equals(currentPackage)) return;
                    injectText(query);
                    copyToClipboard(query);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        mainHandler.postDelayed(() -> {
                            try {
                                AccessibilityNodeInfo focused = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                                if (focused != null) {
                                    focused.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                                }
                            } catch (Exception ignored) {}
                        }, 250L);
                    }
                    speakAuroraText("Searched " + appName + " for " + query + ".", "AURORA_GENERIC_SEARCH");
                }, 600L);
            }, 1300L);
        } catch (Exception ignored) {}
    }

    private boolean clickSearchControlInCurrentApp() {
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null) return false;
            String[] searchIds = new String[]{
                    "com.whatsapp:id/menuitem_search",
                    "com.whatsapp.w4b:id/menuitem_search",
                    "com.instagram.android:id/search_tab",
                    "com.instagram.android:id/action_bar_search_edit_text",
                    "com.google.android.youtube:id/menu_item_1"
            };
            for (String resId : searchIds) {
                List<AccessibilityNodeInfo> byId = root.findAccessibilityNodeInfosByViewId(resId);
                if (byId != null && !byId.isEmpty()) {
                    AccessibilityNodeInfo n = byId.get(0);
                    if (n != null && n.isVisibleToUser()) {
                        return n.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    }
                }
            }
            return clickNodeMatchingText("Search");
        } catch (Exception ignored) {}
        return false;
    }

    private boolean clickWhatsAppSendButton(String waPkg) {
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null) return false;
            List<AccessibilityNodeInfo> byId = root.findAccessibilityNodeInfosByViewId(waPkg + ":id/send");
            if (byId != null && !byId.isEmpty()) {
                AccessibilityNodeInfo btn = byId.get(0);
                if (btn != null && btn.isVisibleToUser() && btn.isEnabled()) {
                    return btn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                }
            }
            return clickNodeMatchingText("Send");
        } catch (Exception ignored) {}
        return false;
    }

    private void runAutonomousYouTubeFlow(final String query, final boolean autoPlay) {
        try {
            if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ AGENT 1/2");
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setVisibility(View.VISIBLE);
                auroraAiResponseView.setText("⚡ Searching YouTube for “" + query + "”...");
            }
            morphTopIslandToState(true, false);

            String ytUrl = "https://www.youtube.com/results?search_query=" + URLEncoder.encode(query, "UTF-8");
            Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(ytUrl));
            intent.setPackage("com.google.android.youtube");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                service.startActivity(intent);
            } catch (Exception fallbackEx) {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(ytUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                service.startActivity(webIntent);
            }

            mainHandler.postDelayed(() -> {
                if (autoPlay && "com.google.android.youtube".equals(currentPackage)) {
                    clickFirstYouTubeVideoResult();
                }
                if (auroraStatusBadge != null) auroraStatusBadge.setText("✓ DONE");
                if (auroraAiResponseView != null) {
                    auroraAiResponseView.setText((autoPlay ? "▶ Playing “" : "✓ YouTube results for “") + query + "”.");
                }
                morphTopIslandToState(true, false);
                speakAuroraText((autoPlay ? "Playing " : "Here are the YouTube results for ") + query + ".", "AURORA_YT");
            }, 1600L);
        } catch (Exception e) {
            if (auroraAiResponseView != null) auroraAiResponseView.setText("Could not launch YouTube: " + e.getMessage());
        }
    }

    private void clickFirstYouTubeVideoResult() {
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null) return;
            DisplayMetrics dm = service.getResources().getDisplayMetrics();
            int minTop = dpToPx(130);
            int maxTop = (dm.heightPixels > 0 ? dm.heightPixels : 2200) * 2 / 3;
            List<AccessibilityNodeInfo> queue = new ArrayList<>();
            queue.add(root);
            while (!queue.isEmpty()) {
                AccessibilityNodeInfo node = queue.remove(0);
                if (node == null || !node.isVisibleToUser()) continue;
                CharSequence desc = node.getContentDescription();
                Rect r = new Rect();
                node.getBoundsInScreen(r);
                if (node.isClickable() && desc != null && desc.length() > 18
                        && r.top >= minTop && r.top <= maxTop && r.height() >= dpToPx(80)) {
                    String d = desc.toString().toLowerCase(java.util.Locale.ROOT);
                    if (d.contains("minute") || d.contains("second") || d.contains("views") || d.contains("ago") || d.contains("play video")) {
                        node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                        return;
                    }
                }
                for (int i = 0; i < node.getChildCount(); i++) {
                    queue.add(node.getChild(i));
                }
            }
        } catch (Exception ignored) {}
    }

    private void runAutonomousWhatsAppFlow(final String contactName, final String messageBody, final boolean autoSend) {
        if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 1/3");
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText("⚡ Step 1/3: Opening WhatsApp for " + contactName + "...");
        }
        morphTopIslandToState(true, false);

        String targetWaPkg = "com.whatsapp";
        PackageManager pm = service.getPackageManager();
        Intent launchCheck = pm.getLaunchIntentForPackage("com.whatsapp");
        if (launchCheck == null) {
            launchCheck = pm.getLaunchIntentForPackage("com.whatsapp.w4b");
            if (launchCheck != null) targetWaPkg = "com.whatsapp.w4b";
        }
        if (launchCheck == null) {
            copyToClipboard(messageBody);
            if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setText("WhatsApp is not installed. Copied message to clipboard.");
            }
            morphTopIslandToState(true, false);
            speakAuroraText("WhatsApp is not installed. I copied your message to the clipboard.", "AURORA_WA_ERR");
            return;
        }

        final String expectedWaPkg = targetWaPkg;
        // Fast-path: Look up contact phone number from Contacts and open direct WhatsApp deep-link with pre-filled text!
        String phone = lookupContactPhoneNumber(service, contactName);
        if (phone != null && !phone.isEmpty()) {
            try {
                String waUrl = "https://api.whatsapp.com/send?phone=" + phone + "&text=" + URLEncoder.encode(messageBody, "UTF-8");
                Intent directIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(waUrl));
                directIntent.setPackage(expectedWaPkg);
                directIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                service.startActivity(directIntent);

                copyToClipboard(messageBody);
                lastAuroraDraftReply = messageBody;
                mainHandler.postDelayed(() -> {
                    boolean sent = false;
                    if (autoSend && expectedWaPkg.equals(currentPackage)) {
                        sent = clickWhatsAppSendButton(expectedWaPkg);
                    }
                    if (auroraStatusBadge != null) auroraStatusBadge.setText(sent ? "✓ SENT" : "✓ READY");
                    if (auroraAiResponseView != null) {
                        auroraAiResponseView.setText(sent
                                ? ("✓ Sent WhatsApp to " + contactName + ": “" + messageBody + "”")
                                : ("✓ Opened " + contactName + "'s WhatsApp chat with: “" + messageBody + "”"));
                    }
                    if (auroraInjectButton != null) auroraInjectButton.setVisibility(View.VISIBLE);
                    morphTopIslandToState(true, false);
                    speakAuroraText(sent ? ("Sent message to " + contactName + ".") : ("Message ready for " + contactName + " in WhatsApp."), "AURORA_WA_DONE");
                }, 1450L);
                return;
            } catch (Exception ignored) {}
        }

        // Fallback path (for group chats or contacts without phone permission): launch WhatsApp & search via Accessibility
        try {
            launchCheck.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            service.startActivity(launchCheck);
        } catch (Exception ignored) {}

        mainHandler.postDelayed(() -> {
            if (!expectedWaPkg.equals(currentPackage)) {
                copyToClipboard(messageBody);
                if (auroraStatusBadge != null) auroraStatusBadge.setText("READY");
                if (auroraAiResponseView != null) {
                    auroraAiResponseView.setText("📋 Copied message for " + contactName + " — open chat to paste.");
                }
                morphTopIslandToState(true, false);
                return;
            }
            if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 2/3");
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setText("⚡ Step 2/3: Locating chat with " + contactName + "...");
            }
            morphTopIslandToState(true, false);

            boolean clickedDirect = clickNodeMatchingText(contactName);
            if (!clickedDirect) {
                clickSearchControlInCurrentApp();
                mainHandler.postDelayed(() -> {
                    if (!expectedWaPkg.equals(currentPackage)) return;
                    injectText(contactName);
                    mainHandler.postDelayed(() -> {
                        if (!expectedWaPkg.equals(currentPackage)) return;
                        clickNodeMatchingText(contactName);
                    }, 800L);
                }, 500L);
            }

            mainHandler.postDelayed(() -> {
                if (!expectedWaPkg.equals(currentPackage)) return;
                if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 3/3");
                lastAuroraDraftReply = messageBody;
                boolean injected = injectText(messageBody);
                copyToClipboard(messageBody);
                boolean sent = false;
                if (autoSend && injected) {
                    sent = clickWhatsAppSendButton(expectedWaPkg);
                }
                String doneMsg = sent
                        ? ("✓ Sent WhatsApp to " + contactName + ": “" + messageBody + "”")
                        : (injected
                                ? ("✓ Typed message to " + contactName + ": “" + messageBody + "”")
                                : ("📋 Copied message for " + contactName + " — tap input box to paste."));
                if (auroraAiResponseView != null) {
                    auroraAiResponseView.setText(doneMsg);
                }
                if (auroraInjectButton != null) {
                    auroraInjectButton.setVisibility(View.VISIBLE);
                }
                morphTopIslandToState(true, false);
                speakAuroraText(sent ? ("Sent message to " + contactName + ".") : ("Message ready for " + contactName + "."), "AURORA_WA_DONE");
            }, clickedDirect ? 950L : 2200L);
        }, 1150L);
    }

    private boolean clickNodeMatchingText(String queryText) {
        if (queryText == null || queryText.trim().isEmpty()) return false;
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null) return false;
            List<AccessibilityNodeInfo> matches = root.findAccessibilityNodeInfosByText(queryText.trim());
            if (matches != null) {
                for (AccessibilityNodeInfo node : matches) {
                    if (node == null || !node.isVisibleToUser()) continue;
                    if (node.isEditable()) continue;
                    AccessibilityNodeInfo curr = node;
                    for (int depth = 0; depth < 5 && curr != null; depth++) {
                        if (curr.isClickable()) {
                            return curr.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                        }
                        curr = curr.getParent();
                    }
                }
            }
        } catch (Exception ignored) {}
        return false;
    }
    private void executeAuroraScreenQuery(final String userSpokenText) {
        if (userSpokenText == null || userSpokenText.trim().isEmpty()) return;
        mainHandler.removeCallbacks(clipboardPortalAutoCloseRunnable);
        final String cleanInput = userSpokenText.trim();

        // Check for conversational exit commands
        if (cleanInput.matches("(?i)^(?:stop|close|exit|cancel|bye|goodbye|thank\\s+you|thanks\\s+bye|that'?s\\s+all|done|nothing\\s+else)[.!]?$")) {
            if (auroraUserTranscriptView != null) auroraUserTranscriptView.setText(cleanInput);
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setVisibility(View.VISIBLE);
                auroraAiResponseView.setText("Goodbye.");
            }
            morphTopIslandToState(true, false);
            speakAuroraText("Goodbye.", "AURORA_GOODBYE");
            return;
        }

        // SUPERPOWER 1: Check for Autonomous Multi-Step UI Action commands ("Message X on WhatsApp...", "Search YouTube for...", "Navigate to...")
        if (tryExecuteAutonomousAgentCommand(cleanInput)) {
            return;
        }

        // SUPERPOWER 2: Check for Live Visual Screen Capture voice triggers ("Look at this image/photo", "Solve this screenshot/picture")
        if (cleanInput.matches("(?i).*(?:\\blook\\s+at\\s+this\\b|\\bin\\s+this\\s+(?:image|photo|picture|screenshot|reel|video|chart|meme)\\b|\\bsolve\\s+this\\s+(?:image|photo|question)\\b|\\bvision\\s+scan\\b).*")) {
            executeTopIslandVisionScan(cleanInput);
            return;
        }

        // SUPERPOWER 3: Check for Cross-App Notification Brain voice triggers ("What did I miss?", "Catch me up", "Read my notifications")
        if (cleanInput.matches("(?i).*(?:\\bwhat\\s+did\\s+i\\s+miss\\b|\\bcatch\\s+me\\s+up\\b|\\bsummarize\\s+(?:my\\s+)?notifications\\b|\\bunread\\s+notifications\\b).*")) {
            executeTopIslandNotificationDigest();
            return;
        }

        // Refresh screen context so we have the latest visible screen nodes
        ScreenContextData latestCtx = extractScreenContext();
        if (latestCtx != null && !latestCtx.texts.isEmpty()) {
            lastAuroraScreenContext = latestCtx;
        }
        final ScreenContextData ctx = lastAuroraScreenContext != null ? lastAuroraScreenContext : new ScreenContextData();

        // SUPERPOWER 4: Update & Load Per-Contact Relationship Dossier
        if (ctx.partnerName != null && !ctx.partnerName.isEmpty()) {
            updateContactDossier(ctx.partnerName, ctx.detectedWritingDna, ctx.activeCurrentTopic);
        }
        final String contactDossierBlock = loadContactDossierBlock(ctx.partnerName);

        auroraModeState = 1; // THINKING
        updateTopIslandBorderStyle();
        if (auroraUserTranscriptView != null) {
            auroraUserTranscriptView.setText(cleanInput);
            auroraUserTranscriptView.setTextColor(Color.parseColor("#88FFFFFF"));
            auroraUserTranscriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        }
        if (auroraStatusBadge != null) {
            auroraStatusBadge.setText("THINKING");
        }
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText("Reading " + (ctx.appName != null && !ctx.appName.isEmpty() ? ctx.appName : "screen") + "...");
        }
        morphTopIslandToState(true, false);

        executor.execute(() -> {
            try {
                StringBuilder screenBlock = new StringBuilder();
                screenBlock.append("[LIVE FOREGROUND APPLICATION]: ").append(ctx.appName).append(" (").append(ctx.packageName).append(")\n");
                screenBlock.append("[SCREEN MODE]: ").append(ctx.screenMode).append("\n");
                if (ctx.partnerName != null && !ctx.partnerName.isEmpty()) {
                    screenBlock.append("[CHAT PARTNER]: ").append(ctx.partnerName).append("\n");
                }
                if (!ctx.activeCurrentTopic.isEmpty()) {
                    screenBlock.append("[ACTIVE CURRENT TOPIC ON SCREEN]:\n");
                    for (String line : ctx.activeCurrentTopic) {
                        screenBlock.append("- ").append(line).append("\n");
                    }
                }
                if (!ctx.olderResolvedTopic.isEmpty()) {
                    screenBlock.append("[OLDER RESOLVED TOPIC ON SCREEN]:\n");
                    for (String line : ctx.olderResolvedTopic) {
                        screenBlock.append("- ").append(line).append("\n");
                    }
                }
                if (ctx.activeCurrentTopic.isEmpty() && !ctx.texts.isEmpty()) {
                    screenBlock.append("[VISIBLE SCREEN CONTENT]:\n");
                    int start = Math.max(0, ctx.texts.size() - 28);
                    for (int i = start; i < ctx.texts.size(); i++) {
                        screenBlock.append("- ").append(ctx.texts.get(i)).append("\n");
                    }
                }

                String clipboardBlock = (!latestExternalClipboard.isEmpty())
                        ? ("\n[RECENTLY COPIED CLIPBOARD TEXT]:\n" + (latestExternalClipboard.length() > 500 ? latestExternalClipboard.substring(0, 500) : latestExternalClipboard) + "\n")
                        : "";

                String auroraSysPrompt = "You are IRIS, the native Android Top-Bar Dynamic Island AI assistant running directly at the top of the user's active screen.\n"
                        + contactDossierBlock
                        + "RULES:\n"
                        + "1. Read the [LIVE SCREEN CONTEXT] carefully to answer the user's question about what is on their screen, what the other person is saying, or what they should do.\n"
                        + "2. Keep your spoken answer natural, warm, and concise (1 to 2 crisp sentences, no markdown asterisks or hashtags) so it fits cleanly in the Top Bar Island.\n"
                        + "3. DIRECT IN-APP REPLY INJECTION: Whenever the user asks you to reply, draft a message, tell the chat partner something, or what to say back, match the user's learned writing style from [PER-CONTACT RELATIONSHIP DOSSIER] and write the exact 1st-person message (as 'I'/'me') inside [[INJECT_REPLY: <exact message text to send>]] at the end of your response.\n"
                        + "4. CONTINUITY & MEMORY: Maintain full continuity with the previous conversation turns and Long-Term Memory Vault. If the user shares a personal fact, note, or deadline, or asks you to remember/save something, append [[MEMORY: <concise fact>]] at the end.";

                String fullUserPrompt = "[LIVE SCREEN CONTEXT]:\n" + screenBlock + clipboardBlock + "\n[USER SPOKEN REQUEST]:\n" + cleanInput;
                String rawReply = queryLLMDirect(auroraSysPrompt, fullUserPrompt, cleanInput);

                // Extract [[INJECT_REPLY: ...]] if present
                String extractedDraft = "";
                Matcher replyMatcher = Pattern.compile("\\[\\[INJECT_REPLY:\\s*([\\s\\S]*?)\\]\\]", Pattern.CASE_INSENSITIVE).matcher(rawReply);
                if (replyMatcher.find()) {
                    extractedDraft = replyMatcher.group(1).trim();
                }
                final String cleanDisplayReply = rawReply
                        .replaceAll("(?i)\\[\\[INJECT_REPLY:\\s*[\\s\\S]*?\\]\\]", "")
                        .replaceAll("(?i)\\[\\[MEMORY:\\s*[^\\]]*\\]\\]", "")
                        .replaceAll("[*_#`]", "")
                        .trim();

                final String finalDraft = extractedDraft;
                final boolean userAskedToReply = cleanInput.matches("(?i).*(?:\\breply\\b|\\btell\\s+him\\b|\\btell\\s+her\\b|\\bsend\\b|\\bwrite\\b|\\bdraft\\b|\\bsay\\s+that\\b).*");

                mainHandler.post(() -> {
                    if (!isAuroraAttached) return;
                    String displayOut = cleanDisplayReply.isEmpty() ? finalDraft : cleanDisplayReply;
                    if (auroraAiResponseView != null) {
                        auroraAiResponseView.setVisibility(View.VISIBLE);
                        auroraAiResponseView.setText(displayOut);
                    }
                    if (!finalDraft.isEmpty()) {
                        lastAuroraDraftReply = finalDraft;
                        if (auroraInjectButton != null) {
                            auroraInjectButton.setVisibility(View.VISIBLE);
                        }
                        if (userAskedToReply) {
                            boolean injected = injectText(finalDraft);
                            copyToClipboard(finalDraft);
                            if (injected && auroraStatusBadge != null) {
                                auroraStatusBadge.setText("INSERTED");
                            }
                        }
                    } else if (userAskedToReply && !displayOut.isEmpty()) {
                        lastAuroraDraftReply = displayOut;
                        if (auroraInjectButton != null) {
                            auroraInjectButton.setVisibility(View.VISIBLE);
                        }
                    }
                    // Spring-morph the Top Bar Island height to fit the AI answer!
                    morphTopIslandToState(true, false);
                    speakAuroraText(displayOut, "AURORA_TURN_" + System.currentTimeMillis());
                });
            } catch (Exception e) {
                mainHandler.post(() -> {
                    if (!isAuroraAttached) return;
                    auroraModeState = 3;
                    updateTopIslandBorderStyle();
                    if (auroraStatusBadge != null) {
                        auroraStatusBadge.setText("ERROR");
                    }
                    if (auroraAiResponseView != null) {
                        auroraAiResponseView.setVisibility(View.VISIBLE);
                        auroraAiResponseView.setText("Error: " + e.getMessage());
                    }
                    morphTopIslandToState(true, false);
                });
            }
        });
    }

    private static class SpatialNode implements Comparable<SpatialNode> {
        final String text;
        final Rect bounds;
        final Rect bubbleBounds;
        final String viewId;

        SpatialNode(String text, Rect bounds, Rect bubbleBounds, String viewId) {
            this.text = text;
            this.bounds = bounds;
            this.bubbleBounds = bubbleBounds != null ? bubbleBounds : bounds;
            this.viewId = viewId != null ? viewId : "";
        }

        @Override
        public int compareTo(SpatialNode other) {
            int dy = this.bounds.top - other.bounds.top;
            if (Math.abs(dy) > 18) return dy;
            return this.bounds.left - other.bounds.left;
        }
    }

    public static class ScreenContextData {
        public String packageName = "";
        public String appName = "";
        public String screenMode = "GENERAL";
        public String partnerName = "";
        public String lastSenderName = "";
        public String detectedWritingDna = "";
        public String lastSpeakerRole = "";
        public String latestActiveTurn = "";
        public List<String> texts = new ArrayList<>();
        public List<String> olderResolvedTopic = new ArrayList<>();
        public List<String> activeCurrentTopic = new ArrayList<>();
        public String currentDraft = "";
        public String selectedText = "";
        public AccessibilityNodeInfo inputNode = null;
        public AccessibilityNodeInfo sendNode = null;
        public AccessibilityNodeInfo scrollableNode = null;
        public boolean hasInput = false;
        public Map<String, String> entities = new LinkedHashMap<>();
    }

    private static class ChatTurnNode {
        final String role; // "ME", "PARTNER", "DIVIDER"
        final String senderName;
        final String text;
        final Rect bounds;

        ChatTurnNode(String role, String senderName, String text, Rect bounds) {
            this.role = role;
            this.senderName = senderName != null ? senderName : "";
            this.text = text;
            this.bounds = bounds;
        }
    }

    private boolean isChatMetadataNoise(String text) {
        if (text == null) return true;
        String t = text.trim();
        if (t.isEmpty()) return true;
        if (t.equals("[Photo]") || t.equals("[Video]") || t.equals("[Voice Note]")
                || t.equals("[Missed Call]") || t.equals("[Sticker]")) {
            return false;
        }
        if (CHAT_TIMESTAMP_NOISE_PATTERN.matcher(t).matches()) return true;
        if (t.startsWith("◈ IRIS //") || t.equals("IRIS COPILOT")) return true;
        if (t.length() <= 2 && t.matches("^[0-9:+•✓✔×✕▾▴⋯<>₹$]+$")) return true;
        String lower = t.toLowerCase();
        if (lower.contains("voice message") || lower.contains("voice note")
                || lower.contains("record voice") || lower.contains("record audio")
                || lower.contains("voice recorder") || lower.contains("hold to record")
                || lower.contains("slide to cancel") || lower.equals("audio")
                || lower.equals("sticker") || lower.equals("stickers")
                || lower.equals("gif") || lower.equals("gifs")
                || lower.equals("payment") || lower.equals("send payment")
                || lower.equals("scroll to bottom") || lower.equals("new chat")) {
            return true;
        }
        return false;
    }

    private boolean isInputPlaceholderHint(AccessibilityNodeInfo inputNode, String text) {
        if (text == null || text.trim().isEmpty()) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && inputNode != null && inputNode.isShowingHintText()) {
            return true;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && inputNode != null && inputNode.getHintText() != null) {
            if (text.trim().equalsIgnoreCase(inputNode.getHintText().toString().trim())) {
                return true;
            }
        }
        String lower = text.trim().toLowerCase();
        return lower.equals("message") || lower.equals("message...") || lower.equals("message…")
                || lower.equals("type a message") || lower.equals("type a message...")
                || lower.equals("write a message") || lower.equals("write a message...")
                || lower.equals("reply") || lower.equals("reply...") || lower.equals("add a comment...")
                || lower.equals("chat message") || lower.equals("text message");
    }

    private String cleanBubbleText(String rawText) {
        if (rawText == null) return "";
        String cleaned = TRAILING_TIME_CLEANER.matcher(rawText.trim()).replaceAll("").trim();
        return cleaned.isEmpty() ? rawText.trim() : cleaned;
    }

    private String analyzeUserWritingDna(List<String> myMessages) {
        if (myMessages == null || myMessages.isEmpty()) return "";
        int totalWords = 0;
        int lowercaseStarts = 0;
        int emojiOrExclam = 0;
        boolean hasHinglishOrSlang = false;

        for (String msg : myMessages) {
            String t = msg.trim();
            if (t.isEmpty()) continue;
            String[] words = t.split("\\s+");
            totalWords += words.length;
            char first = t.charAt(0);
            if (Character.isLowerCase(first)) lowercaseStarts++;
            if (t.contains("!") || t.contains("😂") || t.contains("👍") || t.contains("🔥") || t.contains("🙏") || t.contains("❤️")) {
                emojiOrExclam++;
            }
            String lower = t.toLowerCase();
            if (lower.matches(".*\\b(bhai|yaar|haan|nahi|kar|accha|theek|kya|abhi|kal|aaj|bro|nah|lowkey|rn|tbh|idk|lmk)\\b.*")) {
                hasHinglishOrSlang = true;
            }
        }

        int count = myMessages.size();
        int avgWords = Math.max(1, totalWords / count);
        boolean mostlyLower = lowercaseStarts > count / 2;

        StringBuilder dna = new StringBuilder("Detected [ME] Writing DNA from screen: ");
        dna.append(avgWords <= 6 ? "short punchy messages (~" + avgWords + " words)" : "conversational sentences (~" + avgWords + " words)");
        dna.append(mostlyLower ? ", relaxed lowercase style" : ", natural sentence casing");
        if (hasHinglishOrSlang) {
            dna.append(", uses casual slang/Hinglish matching the chat thread");
        }
        if (emojiOrExclam > 0) {
            dna.append(", expressive tone");
        }
        return dna.toString();
    }

    private String detectScreenMode(String pkg) {
        if (pkg == null) return "GENERAL";
        String lower = pkg.toLowerCase();
        if (lower.contains("whatsapp") || lower.contains("telegram") || lower.contains("messaging")
                || lower.contains("instagram") || lower.contains("orca") || lower.contains("discord")
                || lower.contains("signal") || lower.contains("snapchat") || lower.contains("viber")
                || lower.contains("line") || lower.contains("wechat") || lower.contains("mms")) {
            return "CHAT";
        }
        if (lower.contains("chrome") || lower.contains("brave") || lower.contains("firefox")
                || lower.contains("browser") || lower.contains("sbrowser") || lower.contains("opera")
                || lower.contains("reddit") || lower.contains("twitter") || lower.contains("edgemobile")) {
            return "BROWSER";
        }
        if (lower.contains("gm") || lower.contains("mail") || lower.contains("outlook")
                || lower.contains("slack") || lower.contains("teams") || lower.contains("docs")
                || lower.contains("notion") || lower.contains("keep")) {
            return "EMAIL";
        }
        return "GENERAL";
    }

    public ScreenContextData extractScreenContext() {
        ScreenContextData data = new ScreenContextData();
        AccessibilityNodeInfo root = null;
        int imeTopOnScreen = Integer.MAX_VALUE;

        // Always locate the actual TYPE_APPLICATION window root so an open keyboard never hijacks getRootInActiveWindow()
        try {
            List<AccessibilityWindowInfo> windows = service.getWindows();
            if (windows != null) {
                for (AccessibilityWindowInfo w : windows) {
                    if (w == null) continue;
                    Rect wb = new Rect();
                    w.getBoundsInScreen(wb);
                    if (w.getType() == AccessibilityWindowInfo.TYPE_INPUT_METHOD && wb.height() > dpToPx(80)) {
                        imeTopOnScreen = Math.min(imeTopOnScreen, wb.top);
                    }
                    AccessibilityNodeInfo wRoot = w.getRoot();
                    if (wRoot == null || wRoot.getPackageName() == null) continue;
                    String wPkg = wRoot.getPackageName().toString();
                    if (w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION
                            && !wPkg.equals(service.getPackageName())
                            && !isTransientSystemOrKeyboardPackage(wPkg)) {
                        root = wRoot;
                    }
                }
            }
        } catch (Exception ignored) {}

        if (root == null) {
            root = service.getRootInActiveWindow();
        }
        if (root == null) return data;

        data.packageName = root.getPackageName() != null ? root.getPackageName().toString() : currentPackage;
        data.appName = resolveAppLabel(data.packageName);
        data.screenMode = detectScreenMode(data.packageName);

        List<SpatialNode> spatialNodes = new ArrayList<>();
        List<Rect> outgoingTickBounds = new ArrayList<>();
        List<AccessibilityNodeInfo> focusedHolder = new ArrayList<>();
        List<AccessibilityNodeInfo> editableHolder = new ArrayList<>();
        List<AccessibilityNodeInfo> sendHolder = new ArrayList<>();
        List<AccessibilityNodeInfo> scrollHolder = new ArrayList<>();
        List<String> selectedHolder = new ArrayList<>();

        traverseTree(root, spatialNodes, outgoingTickBounds, focusedHolder, editableHolder, sendHolder, scrollHolder, selectedHolder);

        if (!focusedHolder.isEmpty()) {
            data.inputNode = focusedHolder.get(0);
            data.hasInput = true;
        } else if (!editableHolder.isEmpty()) {
            data.inputNode = editableHolder.get(0);
            data.hasInput = true;
        }

        if (!sendHolder.isEmpty()) {
            data.sendNode = sendHolder.get(0);
        }
        if (!scrollHolder.isEmpty()) {
            data.scrollableNode = scrollHolder.get(0);
        }

        if (!selectedHolder.isEmpty()) {
            data.selectedText = selectedHolder.get(0);
        }

        if (data.inputNode != null) {
            CharSequence cs = data.inputNode.getText();
            String rawDraft = cs != null ? cs.toString().trim() : "";
            data.currentDraft = isInputPlaceholderHint(data.inputNode, rawDraft) ? "" : rawDraft;
        }

        Collections.sort(spatialNodes);
        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int screenW = dm.widthPixels > 0 ? dm.widthPixels : 1080;
        int screenH = dm.heightPixels > 0 ? dm.heightPixels : 2200;
        boolean isChat = "CHAT".equals(data.screenMode);

        Rect inputBounds = new Rect();
        int inputTopCutoff = (int) (screenH * 0.86f);
        if (imeTopOnScreen < screenH) {
            inputTopCutoff = Math.min(inputTopCutoff, imeTopOnScreen - dpToPx(58));
        }
        if (data.inputNode != null) {
            data.inputNode.getBoundsInScreen(inputBounds);
            if (inputBounds.top > dpToPx(140)) {
                inputTopCutoff = Math.min(inputTopCutoff, inputBounds.top - dpToPx(24));
            }
        }

        StringBuilder fullRawForEntities = new StringBuilder();
        List<ChatTurnNode> rawChatTurns = new ArrayList<>();
        List<String> mySamples = new ArrayList<>();
        String pendingGroupSender = "";
        int pendingGroupSenderBottom = -1;
        String pendingQuotedSnippet = "";
        int pendingQuotedBottom = -1;

        for (SpatialNode sn : spatialNodes) {
            String rawText = sn.text;
            if (!data.currentDraft.isEmpty() && rawText.equals(data.currentDraft)) {
                continue;
            }
            fullRawForEntities.append(rawText).append(" ");

            if (isChat) {
                if (isChatMetadataNoise(rawText)) {
                    continue;
                }
                // Ignore any node overlapping or below the chat compose/typing bar & voice-mic row
                if (sn.bounds.top >= inputTopCutoff || sn.bounds.bottom >= inputTopCutoff + dpToPx(14)) {
                    continue;
                }
                String vid = sn.viewId;
                // Top Header Bar: extract Partner / Contact / Group Name
                boolean isHeaderTitleId = vid.contains("conversation_contact_name")
                        || vid.contains("action_bar_title")
                        || vid.contains("chat_title")
                        || vid.contains("header_title")
                        || vid.contains("thread_title");
                if (sn.bounds.top < dpToPx(112) || isHeaderTitleId) {
                    String hdr = rawText.trim();
                    if ((data.partnerName.isEmpty() || isHeaderTitleId)
                            && hdr.length() >= 2
                            && !hdr.matches("^\\d{1,2}:\\d{2}.*")
                            && !hdr.matches("^\\d+%$")
                            && !hdr.equalsIgnoreCase("online")
                            && !hdr.equalsIgnoreCase("typing...")
                            && !hdr.toLowerCase().startsWith("last seen")
                            && !CHAT_DATE_DIVIDER_PATTERN.matcher(hdr).matches()) {
                        data.partnerName = hdr;
                    }
                    continue;
                }

                String cleanedMsg = cleanBubbleText(rawText);
                if (cleanedMsg.isEmpty() || isChatMetadataNoise(cleanedMsg)) {
                    continue;
                }

                // Detect quoted reply header/text inside a bubble so it doesn't masquerade as a new message
                if (vid.contains("quoted_title") || vid.contains("quoted_author") || vid.contains("reply_author")) {
                    pendingQuotedSnippet = cleanedMsg;
                    pendingQuotedBottom = sn.bounds.bottom;
                    continue;
                }
                if (vid.contains("quoted_text") || vid.contains("quoted_message") || vid.contains("reply_text")) {
                    String shortQ = cleanedMsg.length() > 48 ? cleanedMsg.substring(0, 48) + "…" : cleanedMsg;
                    pendingQuotedSnippet = pendingQuotedSnippet.isEmpty()
                            ? "\"" + shortQ + "\""
                            : pendingQuotedSnippet + ": \"" + shortQ + "\"";
                    pendingQuotedBottom = sn.bounds.bottom;
                    continue;
                }

                // Detect group chat sender name label sitting directly above an incoming bubble
                if (vid.contains("name_in_group") || vid.contains("sender_name") || vid.contains("author_name") || vid.contains("pushname")) {
                    pendingGroupSender = cleanedMsg;
                    pendingGroupSenderBottom = sn.bounds.bottom;
                    continue;
                }

                // Classify ME vs PARTNER using 4 stacked signals (ticks -> viewId -> bubble container -> text bounds)
                Rect b = sn.bubbleBounds != null ? sn.bubbleBounds : sn.bounds;
                int bLeft = Math.max(0, b.left);
                int bRightMargin = Math.max(0, screenW - b.right);
                int bAsymmetry = bLeft - bRightMargin;
                int tLeft = Math.max(0, sn.bounds.left);
                int tRightMargin = Math.max(0, screenW - sn.bounds.right);
                int tAsymmetry = tLeft - tRightMargin;

                boolean isCenteredPill = Math.abs(tAsymmetry) <= dpToPx(22)
                        && Math.abs(bAsymmetry) <= dpToPx(24)
                        && sn.bounds.width() < screenW * 0.65f;

                if (CHAT_DATE_DIVIDER_PATTERN.matcher(cleanedMsg).matches() || (isCenteredPill && cleanedMsg.length() <= 28)) {
                    rawChatTurns.add(new ChatTurnNode("DIVIDER", "", cleanedMsg, sn.bounds));
                    data.texts.add("[TOPIC_DIVIDER] " + cleanedMsg);
                    pendingGroupSender = "";
                    pendingQuotedSnippet = "";
                    continue;
                }

                // Signal 1: Outgoing read/delivery status ticks (✓ / ✓✓ / Read / Delivered / Sent) on the same bubble row
                boolean hasOutgoingTick = false;
                for (Rect tick : outgoingTickBounds) {
                    boolean verticalOverlap = tick.top <= Math.max(sn.bounds.bottom, b.bottom) + dpToPx(34)
                            && tick.bottom >= Math.min(sn.bounds.top, b.top) - dpToPx(14);
                    boolean rightSideTick = tick.left >= screenW * 0.38f;
                    if (verticalOverlap && rightSideTick) {
                        hasOutgoingTick = true;
                        break;
                    }
                }

                // Signal 2: Explicit viewId hints
                boolean idSaysMe = vid.contains("outgoing") || vid.contains("sent_message") || vid.contains("msg_right") || vid.contains("bubble_right");
                boolean idSaysPartner = vid.contains("incoming") || vid.contains("received_message") || vid.contains("msg_left") || vid.contains("bubble_left");

                // Signal 3 & 4: Bubble container alignment + text alignment
                boolean isMe;
                if (hasOutgoingTick || idSaysMe) {
                    isMe = true;
                } else if (idSaysPartner) {
                    isMe = false;
                } else if (b.width() < screenW * 0.88f && Math.abs(bAsymmetry) > dpToPx(14)) {
                    isMe = bAsymmetry > 0;
                } else if (b.width() < screenW * 0.88f && (b.centerX() > screenW * 0.56f || b.centerX() < screenW * 0.44f)) {
                    isMe = b.centerX() > screenW * 0.56f;
                } else if (Math.abs(tAsymmetry) > dpToPx(14)) {
                    isMe = tAsymmetry > 0;
                } else {
                    // Wide bubble fallback: outgoing bubbles have larger left margin (indent from left edge)
                    isMe = bLeft > bRightMargin;
                }

                String finalMsgText = cleanedMsg;
                if (!pendingQuotedSnippet.isEmpty() && (sn.bounds.top - pendingQuotedBottom) < dpToPx(64)) {
                    finalMsgText = "(replying to " + pendingQuotedSnippet + ") " + cleanedMsg;
                }
                pendingQuotedSnippet = "";

                if (isMe) {
                    rawChatTurns.add(new ChatTurnNode("ME", "ME", finalMsgText, b));
                    mySamples.add(cleanedMsg);
                    data.texts.add("[ME] " + finalMsgText);
                    pendingGroupSender = "";
                } else {
                    String resolvedSender = (!pendingGroupSender.isEmpty() && (sn.bounds.top - pendingGroupSenderBottom) < dpToPx(56))
                            ? pendingGroupSender
                            : data.partnerName;
                    pendingGroupSender = "";
                    String pTag = resolvedSender.isEmpty() ? "[PARTNER]" : "[PARTNER (" + resolvedSender + ")]";
                    rawChatTurns.add(new ChatTurnNode("PARTNER", resolvedSender, finalMsgText, b));
                    data.texts.add(pTag + " " + finalMsgText);
                }
            } else {
                data.texts.add(rawText);
            }
        }

        if (isChat && !rawChatTurns.isEmpty()) {
            data.detectedWritingDna = analyzeUserWritingDna(mySamples);
            String pLabel = data.partnerName.isEmpty() ? "PARTNER" : "PARTNER (" + data.partnerName + ")";

            // Segment conversation into [OLDER RESOLVED TOPIC] vs [ACTIVE CURRENT TOPIC]
            int splitIdx = 0;
            for (int i = 1; i < rawChatTurns.size(); i++) {
                ChatTurnNode prev = rawChatTurns.get(i - 1);
                ChatTurnNode curr = rawChatTurns.get(i);

                if ("DIVIDER".equals(curr.role)) {
                    splitIdx = Math.min(i + 1, rawChatTurns.size() - 1);
                    continue;
                }
                if ("DIVIDER".equals(prev.role)) {
                    splitIdx = i;
                    continue;
                }

                int verticalGap = curr.bounds.top - prev.bounds.bottom;
                boolean largeTimeOrVisualGap = verticalGap > dpToPx(46);
                boolean prevClosedOldTopic = TOPIC_CLOSURE_PATTERN.matcher(prev.text.trim()).matches();
                boolean currOpensNewTopic = NEW_TOPIC_OPENER_PATTERN.matcher(curr.text.trim()).matches();

                if (prevClosedOldTopic || currOpensNewTopic || largeTimeOrVisualGap) {
                    splitIdx = i;
                }
            }

            // Ensure if splitIdx leaves 0 non-divider turns, back up one turn
            if (splitIdx >= rawChatTurns.size()) {
                splitIdx = Math.max(0, rawChatTurns.size() - 1);
            }

            for (int i = 0; i < rawChatTurns.size(); i++) {
                ChatTurnNode turn = rawChatTurns.get(i);
                if ("DIVIDER".equals(turn.role)) continue;
                String turnLabel = "ME".equals(turn.role)
                        ? "ME"
                        : (turn.senderName != null && !turn.senderName.isEmpty() ? "PARTNER (" + turn.senderName + ")" : pLabel);
                String formatted = "[" + turnLabel + "]: " + turn.text;
                if (i < splitIdx) {
                    data.olderResolvedTopic.add(formatted);
                } else {
                    data.activeCurrentTopic.add(formatted);
                }
            }

            // Collect the consecutive messages from the very last speaker in the active topic
            String lastRole = "";
            String lastSender = "";
            List<String> latestTurnParts = new ArrayList<>();
            for (int i = rawChatTurns.size() - 1; i >= splitIdx; i--) {
                ChatTurnNode t = rawChatTurns.get(i);
                if ("DIVIDER".equals(t.role)) continue;
                if (lastRole.isEmpty()) {
                    lastRole = t.role;
                    lastSender = t.senderName;
                    latestTurnParts.add(0, t.text);
                } else if (lastRole.equals(t.role)) {
                    latestTurnParts.add(0, t.text);
                } else {
                    break;
                }
            }
            data.lastSpeakerRole = lastRole;
            data.lastSenderName = !lastSender.isEmpty() ? lastSender : data.partnerName;
            if (!latestTurnParts.isEmpty()) {
                String speakerTag = "ME".equals(lastRole)
                        ? "[ME]"
                        : (data.lastSenderName.isEmpty() ? "[PARTNER]" : "[PARTNER (" + data.lastSenderName + ")]");
                data.latestActiveTurn = speakerTag + ": " + android.text.TextUtils.join(" / ", latestTurnParts);
            }
        }

        extractEntities(fullRawForEntities.toString(), data.entities);
        return data;
    }

    private void performDeepScan() {
        ScreenContextData firstPass = extractScreenContext();
        deepScanBuffer.addAll(firstPass.texts);

        if (firstPass.scrollableNode != null) {
            Toast.makeText(service, "📜 Deep scanning multi-screen content...", Toast.LENGTH_SHORT).show();
            firstPass.scrollableNode.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);
            mainHandler.postDelayed(() -> {
                ScreenContextData secondPass = extractScreenContext();
                deepScanBuffer.addAll(secondPass.texts);
                refreshContext();
                Toast.makeText(service, "📜 Stitched " + deepScanBuffer.size() + " screen nodes!", Toast.LENGTH_SHORT).show();
            }, 550);
        } else {
            refreshContext();
            Toast.makeText(service, "📜 Buffered " + deepScanBuffer.size() + " screen nodes", Toast.LENGTH_SHORT).show();
        }
    }

    private void extractEntities(String corpus, Map<String, String> out) {
        if (clipboardTrigger && !latestExternalClipboard.isEmpty()) {
            String preview = latestExternalClipboard.length() > 22
                    ? latestExternalClipboard.substring(0, 22) + "…"
                    : latestExternalClipboard;
            out.put("📋 CLIP: " + preview, "__CLIPBOARD__:" + latestExternalClipboard);
        }
        if (corpus == null || corpus.isEmpty()) return;

        Matcher otpM = OTP_PATTERN.matcher(corpus);
        if (otpM.find()) {
            String code = otpM.group(1) != null ? otpM.group(1) : otpM.group(2);
            if (code != null) out.put("🔑 OTP: " + code, code);
        }

        Matcher urlM = URL_PATTERN.matcher(corpus);
        while (urlM.find() && out.size() < 5) {
            String url = urlM.group();
            String shortUrl = url.length() > 22 ? url.substring(0, 22) + "…" : url;
            out.put("🔗 " + shortUrl, url);
        }

        Matcher emailM = EMAIL_PATTERN.matcher(corpus);
        while (emailM.find() && out.size() < 5) {
            String email = emailM.group();
            out.put("📧 " + email, email);
        }
    }

    private void traverseTree(
            AccessibilityNodeInfo node,
            List<SpatialNode> spatialNodes,
            List<Rect> outgoingTickBounds,
            List<AccessibilityNodeInfo> focusedHolder,
            List<AccessibilityNodeInfo> editableHolder,
            List<AccessibilityNodeInfo> sendHolder,
            List<AccessibilityNodeInfo> scrollHolder,
            List<String> selectedHolder
    ) {
        if (node == null || !node.isVisibleToUser()) return;
        if (node.isPassword()) return;

        Rect bounds = new Rect();
        node.getBoundsInScreen(bounds);
        if (bounds.width() <= 0 || bounds.height() <= 0) return;

        if (node.isEditable()) {
            if (node.isFocused() && focusedHolder.isEmpty()) {
                focusedHolder.add(node);
            } else if (editableHolder.isEmpty()) {
                editableHolder.add(node);
            }
            CharSequence edText = node.getText();
            if (edText != null && edText.length() > 0 && selectedHolder.isEmpty()) {
                String s = edText.toString();
                int selStart = node.getTextSelectionStart();
                int selEnd = node.getTextSelectionEnd();
                if (selStart >= 0 && selEnd > selStart && selEnd <= s.length()) {
                    selectedHolder.add(s.substring(selStart, selEnd).trim());
                }
            }
            // Never add the editable typing box itself (or its "Message" hint) into spatialNodes!
            return;
        }

        if (node.isScrollable() && scrollHolder.isEmpty() && bounds.height() > dpToPx(180)) {
            scrollHolder.add(node);
        }

        CharSequence cd = node.getContentDescription();
        String viewId = node.getViewIdResourceName();
        String cdStr = cd != null ? cd.toString().trim().toLowerCase() : "";
        String idStr = viewId != null ? viewId.toLowerCase() : "";
        String clsStr = node.getClassName() != null ? node.getClassName().toString().toLowerCase() : "";

        // Detect outgoing delivery / read status ticks (WhatsApp, Telegram, Messages, Instagram)
        boolean isOutgoingStatusNode = idStr.endsWith("/status")
                || idStr.endsWith("/message_status")
                || idStr.endsWith("/delivery_status")
                || idStr.endsWith("/read_receipt")
                || cdStr.equals("read")
                || cdStr.equals("delivered")
                || cdStr.equals("sent")
                || cdStr.equals("sending")
                || cdStr.equals("seen")
                || cdStr.equals("played")
                || cdStr.equals("pending")
                || cdStr.equals("waiting")
                || cdStr.startsWith("read by ")
                || cdStr.startsWith("delivered to ")
                || cdStr.startsWith("seen by ");
        if (isOutgoingStatusNode && bounds.height() <= dpToPx(56)) {
            outgoingTickBounds.add(new Rect(bounds));
        }

        if (node.isClickable() && sendHolder.isEmpty()) {
            if (cdStr.equals("send") || cdStr.equals("send message") || idStr.endsWith("/send") || idStr.endsWith("send_button") || idStr.endsWith("btn_send")) {
                sendHolder.add(node);
            }
        }

        // Skip compose bar, voice note mic button, camera, emoji, attachment & toolbar controls by viewId or className
        boolean isComposeOrControlId = idStr.endsWith("/entry") || idStr.contains("chat_input")
                || idStr.contains("input_layout") || idStr.contains("compose")
                || idStr.contains("voice_note") || idStr.contains("record")
                || idStr.contains("mic") || idStr.endsWith("/send")
                || idStr.contains("send_button") || idStr.contains("attach")
                || idStr.contains("camera") || idStr.contains("emoji")
                || idStr.contains("sticker") || idStr.contains("gif");
        boolean isIconControlWidget = clsStr.contains("imagebutton") || clsStr.contains("imageview");

        // Detect chat media / call bubbles (Photo, Video, Voice Note, Missed Call, Sticker)
        if (!isOutgoingStatusNode && bounds.top >= dpToPx(112) && bounds.width() >= dpToPx(44) && bounds.height() >= dpToPx(32)) {
            String mediaTag = null;
            if (cdStr.contains("missed voice call") || cdStr.contains("missed video call") || cdStr.contains("missed call")) {
                mediaTag = "[Missed Call]";
            } else if ((idStr.contains("voice_note_player") || cdStr.startsWith("voice message") || cdStr.contains("play voice message"))
                    && !idStr.contains("record") && !idStr.contains("mic")) {
                mediaTag = "[Voice Note]";
            } else if (idStr.endsWith("/image") || idStr.contains("image_thumb") || idStr.contains("media_photo")
                    || (clsStr.contains("imageview") && (cdStr.equals("photo") || cdStr.startsWith("photo,") || cdStr.equals("image")))) {
                if (bounds.width() >= dpToPx(84) && bounds.height() >= dpToPx(84)) {
                    mediaTag = "[Photo]";
                }
            } else if (idStr.contains("video_thumb") || idStr.contains("media_video")
                    || (cdStr.equals("video") || cdStr.startsWith("video,"))) {
                if (bounds.width() >= dpToPx(84) && bounds.height() >= dpToPx(84)) {
                    mediaTag = "[Video]";
                }
            } else if (idStr.endsWith("/sticker") && bounds.width() >= dpToPx(72) && bounds.height() >= dpToPx(72)) {
                mediaTag = "[Sticker]";
            }
            if (mediaTag != null && !containsSpatialNodeAt(spatialNodes, mediaTag, bounds)) {
                Rect bubbleRect = resolveEnclosingBubbleBounds(node, bounds);
                spatialNodes.add(new SpatialNode(mediaTag, bounds, bubbleRect, idStr));
            }
        }

        if (!isComposeOrControlId && !isIconControlWidget && !isOutgoingStatusNode) {
            CharSequence text = node.getText();
            if (text != null && text.length() > 0) {
                String s = text.toString().trim();
                int selStart = node.getTextSelectionStart();
                int selEnd = node.getTextSelectionEnd();
                if (selStart >= 0 && selEnd > selStart && selEnd <= s.length() && selectedHolder.isEmpty()) {
                    selectedHolder.add(s.substring(selStart, selEnd).trim());
                }
                if (!s.isEmpty() && !containsSpatialNodeAt(spatialNodes, s, bounds)) {
                    Rect bubbleRect = resolveEnclosingBubbleBounds(node, bounds);
                    spatialNodes.add(new SpatialNode(s, bounds, bubbleRect, idStr));
                }
            }
        }

        for (int i = 0; i < node.getChildCount(); i++) {
            traverseTree(node.getChild(i), spatialNodes, outgoingTickBounds, focusedHolder, editableHolder, sendHolder, scrollHolder, selectedHolder);
        }
    }

    private Rect resolveEnclosingBubbleBounds(AccessibilityNodeInfo node, Rect textBounds) {
        Rect best = new Rect(textBounds);
        try {
            DisplayMetrics dm = service.getResources().getDisplayMetrics();
            int screenW = dm.widthPixels > 0 ? dm.widthPixels : 1080;
            AccessibilityNodeInfo p = node.getParent();
            for (int depth = 0; depth < 3 && p != null; depth++) {
                Rect pb = new Rect();
                p.getBoundsInScreen(pb);
                if (pb.width() > 0 && pb.width() < (int) (screenW * 0.90f)
                        && pb.height() > 0 && pb.height() < dpToPx(440)) {
                    best = pb;
                } else if (pb.width() >= (int) (screenW * 0.92f)) {
                    break;
                }
                p = p.getParent();
            }
        } catch (Exception ignored) {}
        return best;
    }

    private boolean containsSpatialNodeAt(List<SpatialNode> list, String text, Rect bounds) {
        for (SpatialNode sn : list) {
            if (sn.text.equals(text) && Math.abs(sn.bounds.top - bounds.top) <= dpToPx(10) && Math.abs(sn.bounds.left - bounds.left) <= dpToPx(10)) {
                return true;
            }
        }
        return false;
    }

    private void refreshContext() {
        ScreenContextData data = extractScreenContext();
        this.lastTargetInputNode = data.inputNode;
        this.lastSendButtonNode = data.sendNode;
        this.currentAppLabel = data.appName;
        this.hasActiveDraft = data.hasInput && !data.currentDraft.isEmpty();

        this.currentScreenMode = data.screenMode;
        String appLabel = data.appName.toUpperCase();
        cardTitle.setText("◈ IRIS // " + appLabel);
        updateModeBadgeAndActions();

        List<String> combinedTexts = new ArrayList<>();
        if (!deepScanBuffer.isEmpty()) {
            combinedTexts.addAll(deepScanBuffer);
            for (String t : data.texts) {
                if (!combinedTexts.contains(t)) combinedTexts.add(t);
            }
        } else {
            combinedTexts.addAll(data.texts);
        }

        int textCount = combinedTexts.size();
        String sub = (!deepScanBuffer.isEmpty() ? "📜 " + textCount + " stitched nodes" : textCount + " screen nodes");
        if (hasActiveDraft) {
            sub += " • Draft (" + data.currentDraft.length() + "c)";
        }
        sub += " • Inspect ▾";
        cardSubTitle.setText(sub);

        if (entitiesBar != null && entitiesScroll != null) {
            entitiesBar.removeAllViews();
            if (!data.entities.isEmpty()) {
                for (Map.Entry<String, String> entry : data.entities.entrySet()) {
                    TextView chip = new TextView(service);
                    chip.setText(entry.getKey());
                    final String val = entry.getValue();
                    boolean isClip = val.startsWith("__CLIPBOARD__:");
                    chip.setTextColor(Color.parseColor(isClip ? "#7DD3FC" : "#A7F3D0"));
                    chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8f);
                    chip.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
                    chip.setPadding(dpToPx(8), dpToPx(3), dpToPx(8), dpToPx(3));
                    GradientDrawable eb = new GradientDrawable();
                    eb.setShape(GradientDrawable.RECTANGLE);
                    eb.setCornerRadius(dpToPx(8));
                    eb.setColor(Color.parseColor(isClip ? "#220284C7" : "#2210B981"));
                    eb.setStroke(dpToPx(1), Color.parseColor(isClip ? "#6638BDF8" : "#6610B981"));
                    chip.setBackground(eb);
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    lp.setMargins(0, 0, dpToPx(5), 0);
                    chip.setLayoutParams(lp);
                    chip.setOnClickListener(v -> {
                        v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                        if (isClip) {
                            String clipContent = val.substring("__CLIPBOARD__:".length());
                            executeAction("CLIPBOARD_AI:" + clipContent);
                        } else {
                            copyToClipboard(val);
                            Toast.makeText(service, "Copied: " + val, Toast.LENGTH_SHORT).show();
                        }
                    });
                    entitiesBar.addView(chip);
                }
                entitiesScroll.setVisibility(View.VISIBLE);
            } else {
                entitiesScroll.setVisibility(View.GONE);
            }
        }

        StringBuilder sb = new StringBuilder();
        sb.append("Application: ").append(data.appName).append(" (").append(data.packageName).append(") [Mode: ").append(data.screenMode).append("]\n");
        if (!data.partnerName.isEmpty()) {
            sb.append("Chat Partner / Contact Name: \"").append(data.partnerName).append("\"\n");
        }
        if ("CHAT".equals(data.screenMode)) {
            sb.append("Speaker Roles: [ME] = The human phone owner (you are ghostwriting FOR [ME] in 1st-person \"I\"); ")
              .append(data.partnerName.isEmpty() ? "[PARTNER]" : "[PARTNER (" + data.partnerName + ")]")
              .append(" = The other person talking to [ME].\n");
        }
        if (!data.detectedWritingDna.isEmpty()) {
            sb.append(data.detectedWritingDna).append("\n");
        }
        if (!data.selectedText.isEmpty()) {
            sb.append("User Highlighted/Selected Text: \"").append(data.selectedText).append("\"\n");
        }
        if (hasActiveDraft) {
            sb.append("Current Draft in Input Box (typed by [ME]): \"").append(data.currentDraft).append("\"\n");
        }

        StringBuilder previewSb = new StringBuilder();
        if (!data.partnerName.isEmpty()) {
            previewSb.append("PARTNER: ").append(data.partnerName).append("\n");
        }
        if (hasActiveDraft) {
            previewSb.append("DRAFT: ").append(data.currentDraft).append("\n---\n");
        }

        if ("CHAT".equals(data.screenMode) && !data.activeCurrentTopic.isEmpty() && deepScanBuffer.isEmpty()) {
            if (!data.olderResolvedTopic.isEmpty()) {
                sb.append("\n[OLDER RESOLVED TOPIC — ENDED EARLIER (BACKGROUND MEMORY ONLY, DO NOT REPLY TO THIS OLD TOPIC)]:\n");
                int oldStart = Math.max(0, data.olderResolvedTopic.size() - 12);
                for (int i = oldStart; i < data.olderResolvedTopic.size(); i++) {
                    sb.append("  ").append(data.olderResolvedTopic.get(i)).append("\n");
                }
            }
            sb.append("\n[ACTIVE CURRENT TOPIC — NEW/LIVE TOPIC (REPLY STRICTLY TO THIS)]:\n");
            for (String activeLine : data.activeCurrentTopic) {
                sb.append("  ").append(activeLine).append("\n");
                previewSb.append(activeLine).append("\n");
            }
            if (!data.latestActiveTurn.isEmpty()) {
                sb.append("\n>>> LATEST ACTIVE TURN TO RESPOND TO <<<\n  ").append(data.latestActiveTurn).append("\n");
                if ("ME".equals(data.lastSpeakerRole)) {
                    sb.append("Note: [ME] sent the last message above. Generate natural follow-up messages from [ME] to [PARTNER] (do NOT reply as [PARTNER] answering [ME]!).\n");
                } else {
                    sb.append("Note: [PARTNER] sent the last message above. Generate [ME]'s direct 1st-person replies to [PARTNER]'s latest active message.\n");
                }
            }
        } else {
            sb.append("Screen Content (ordered top-to-bottom):\n");
            int start = Math.max(0, combinedTexts.size() - 45);
            for (int i = start; i < combinedTexts.size(); i++) {
                String line = combinedTexts.get(i);
                sb.append("- ").append(line).append("\n");
                if (i >= Math.max(0, combinedTexts.size() - 8)) {
                    previewSb.append(line).append("\n");
                }
            }
        }
        this.lastExtractedContext = sb.toString();
        if (contextPreviewView != null) {
            contextPreviewView.setText(previewSb.toString().trim());
        }
        resultsContainer.removeAllViews();
    }

    private String getPersonalStyleDirective() {
        if ("CASUAL_LOWER".equalsIgnoreCase(userStyle)) {
            return " User Personal Style: casual, relaxed lowercase texting without formal punctuation.";
        }
        if ("EXECUTIVE_PRO".equalsIgnoreCase(userStyle)) {
            return " User Personal Style: polished, articulate, executive professional.";
        }
        if ("DIRECT".equalsIgnoreCase(userStyle)) {
            return " User Personal Style: ultra-concise, direct, zero fluff.";
        }
        return "";
    }

    private String getFilterDirective() {
        if ("SHORT".equalsIgnoreCase(replyFilter)) {
            return " Length Requirement: SHORT & BRIEF (1 short sentence or a few words).";
        }
        if ("DETAILED".equalsIgnoreCase(replyFilter)) {
            return " Length Requirement: DETAILED & LONG (thorough, complete, well-explained 2 to 4 sentences).";
        }
        return "";
    }

    private String getUserBioDirective() {
        if (userBio != null && !userBio.trim().isEmpty()) {
            return "\nUser Resume / Study Profile Context: \"" + userBio.trim() + "\"\n";
        }
        return "";
    }

    private String fetchWikipediaFacts(String queryText) {
        try {
            String cleaned = queryText.replaceAll("[^a-zA-Z0-9\\s]", " ").trim();
            String[] words = cleaned.split("\\s+");
            StringBuilder qSb = new StringBuilder();
            for (int i = Math.max(0, words.length - 8); i < words.length; i++) {
                if (words[i].length() > 2) qSb.append(words[i]).append(" ");
            }
            String q = qSb.toString().trim();
            if (q.isEmpty()) return "";
            String urlStr = "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch="
                    + URLEncoder.encode(q, "UTF-8") + "&utf8=&format=json";
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(3500);
            conn.setReadTimeout(3500);
            if (conn.getResponseCode() == 200) {
                JSONObject json = new JSONObject(readStream(conn.getInputStream()));
                JSONObject queryObj = json.optJSONObject("query");
                JSONArray searchArr = queryObj != null ? queryObj.optJSONArray("search") : null;
                if (searchArr != null && searchArr.length() > 0) {
                    StringBuilder facts = new StringBuilder("\n[Live Web Encyclopedia Reference]:\n");
                    for (int i = 0; i < Math.min(2, searchArr.length()); i++) {
                        JSONObject item = searchArr.getJSONObject(i);
                        String title = item.optString("title", "");
                        String snippet = item.optString("snippet", "").replaceAll("<[^>]*>", "");
                        facts.append("- ").append(title).append(": ").append(snippet).append("\n");
                    }
                    return facts.toString();
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    private void performVisionScan(final String scanMode) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            Toast.makeText(service, "Vision Scan requires Android 11+", Toast.LENGTH_SHORT).show();
            return;
        }
        if (cardView != null) cardView.setVisibility(View.INVISIBLE);
        if (pillView != null) pillView.setVisibility(View.INVISIBLE);

        mainHandler.postDelayed(() -> {
            try {
                service.takeScreenshot(Display.DEFAULT_DISPLAY, executor, new AccessibilityService.TakeScreenshotCallback() {
                    @Override
                    public void onSuccess(AccessibilityService.ScreenshotResult screenshot) {
                        mainHandler.post(() -> {
                            if (cardView != null) cardView.setVisibility(View.VISIBLE);
                            if (pillView != null) pillView.setVisibility(View.VISIBLE);
                            loadingIndicator.setVisibility(View.VISIBLE);
                            resultsContainer.removeAllViews();
                        });
                        try {
                            HardwareBuffer hb = screenshot.getHardwareBuffer();
                            Bitmap hwBitmap = Bitmap.wrapHardwareBuffer(hb, screenshot.getColorSpace());
                            if (hwBitmap != null) {
                                Bitmap swBitmap = hwBitmap.copy(Bitmap.Config.ARGB_8888, false);
                                hwBitmap.recycle();
                                hb.close();

                                int maxW = 960;
                                if (swBitmap.getWidth() > maxW) {
                                    int newH = (int) ((float) swBitmap.getHeight() * maxW / swBitmap.getWidth());
                                    Bitmap scaled = Bitmap.createScaledBitmap(swBitmap, maxW, newH, true);
                                    swBitmap.recycle();
                                    swBitmap = scaled;
                                }
                                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                                swBitmap.compress(Bitmap.CompressFormat.JPEG, 76, baos);
                                swBitmap.recycle();
                                String base64Jpeg = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

                                String visionPrompt = "INTERVIEW".equals(scanMode)
                                        ? "You are an Interview Wingman. Analyze this screen image (coding challenge, system design diagram, or interview question). Provide: 1) 🎯 SPOKEN APPROACH (2 lines to say out loud), 2) 💻 OPTIMAL SOLUTION / ANSWER, 3) ⚡ COMPLEXITY / KEY POINTS."
                                        : "STUDENT".equals(scanMode)
                                        ? "You are an expert Student Tutor & Exam Solver. Analyze this screen image (math equation, quiz/MCQ, diagram, or lecture slide). Provide: 1) ✅ DIRECT ANSWER at the top, 2) 📐 STEP-BY-STEP EXPLANATION below."
                                        : "Analyze this screen image carefully. Solve any questions/problems shown, extract key text/diagrams, and explain clearly.";

                                String resp = queryGeminiVision(visionPrompt, base64Jpeg);
                                lastAiResponse = resp != null ? resp : "";
                                mainHandler.post(() -> {
                                    loadingIndicator.setVisibility(View.GONE);
                                    displayResults("VISION_SCAN", resp);
                                });
                            }
                        } catch (Exception e) {
                            mainHandler.post(() -> {
                                loadingIndicator.setVisibility(View.GONE);
                                displayError("Vision Scan failed: " + e.getMessage());
                            });
                        }
                    }

                    @Override
                    public void onFailure(int errorCode) {
                        mainHandler.post(() -> {
                            if (cardView != null) cardView.setVisibility(View.VISIBLE);
                            if (pillView != null) pillView.setVisibility(View.VISIBLE);
                            displayError("Screenshot capture failed (code " + errorCode + ")");
                        });
                    }
                });
            } catch (Exception e) {
                if (cardView != null) cardView.setVisibility(View.VISIBLE);
                if (pillView != null) pillView.setVisibility(View.VISIBLE);
            }
        }, 140);
    }

    private boolean isDiscontinuedNativeGeminiModel(String modelId) {
        if (modelId == null || modelId.trim().isEmpty()) return true;
        String id = modelId.trim().toLowerCase().replace("models/", "");
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String deadCsv = prefs.getString("copilot_dead_gemini_models_v1", "");
            if (!deadCsv.isEmpty()) {
                for (String dead : deadCsv.split(",")) {
                    if (id.equals(dead.trim())) return true;
                }
            }
        } catch (Exception ignored) {}
        return id.equals("gemini-pro") || id.equals("gemini-pro-vision") || id.equals("gemini-ultra")
                || id.startsWith("gemini-1.0") || id.startsWith("gemini-1.5") || id.startsWith("gemini-2.0")
                || id.contains("1.0") || id.contains("1.5-") || id.contains("2.0-")
                || id.contains("embedding") || id.contains("imagen") || id.contains("veo")
                || id.contains("tts") || id.contains("audio") || id.contains("vision")
                || id.contains("aqa") || id.contains("learnlm") || id.contains("bisect")
                || id.contains("thinking-exp") || id.contains("computer-use") || id.contains("robotics")
                || id.endsWith("-001") || id.endsWith("-002");
    }

    private void markNativeModelDiscontinued(String modelId, String errMsg) {
        if (modelId == null || errMsg == null) return;
        String id = modelId.trim().toLowerCase().replace("models/", "");
        if (id.isEmpty() || id.equals("gemini-flash-latest") || id.equals("gemini-flash-lite-latest")) return;
        String lowerErr = errMsg.toLowerCase();
        boolean isDead = lowerErr.contains("http 404") || lowerErr.contains("discontinued")
                || lowerErr.contains("deprecated") || lowerErr.contains("no longer available")
                || lowerErr.contains("not found") || lowerErr.contains("decommissioned")
                || lowerErr.contains("retired") || lowerErr.contains("shut down");
        if (!isDead) return;
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String deadCsv = prefs.getString("copilot_dead_gemini_models_v1", "");
            Set<String> set = new LinkedHashSet<>();
            if (!deadCsv.isEmpty()) {
                for (String s : deadCsv.split(",")) {
                    if (!s.trim().isEmpty()) set.add(s.trim());
                }
            }
            set.add(id);
            prefs.edit().putString("copilot_dead_gemini_models_v1", android.text.TextUtils.join(",", set)).apply();
        } catch (Exception ignored) {}
    }

    private String sanitizeNativeGeminiModel(String modelId) {
        if (modelId == null) return "gemini-2.5-flash";
        String cleaned = modelId.trim().replace("models/", "").replaceAll("\\s+", "-");
        if (cleaned.isEmpty() || isDiscontinuedNativeGeminiModel(cleaned)) {
            return isDiscontinuedNativeGeminiModel("gemini-2.5-flash") ? "gemini-flash-latest" : "gemini-2.5-flash";
        }
        return cleaned;
    }

    private static boolean isNonRetryableAuthOrQuotaError(String msg) {
        if (msg == null) return false;
        String lower = msg.toLowerCase();
        return lower.contains("http 401") || lower.contains("http 403")
                || lower.contains("api key not valid") || lower.contains("invalid api key")
                || lower.contains("http 429") || lower.contains("quota");
    }

    private static String extractAllGeminiPartsText(JSONArray resParts) {
        if (resParts == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < resParts.length(); i++) {
            JSONObject part = resParts.optJSONObject(i);
            if (part != null && !part.optBoolean("thought", false)) {
                String t = part.optString("text", "");
                if (!t.isEmpty()) sb.append(t);
            }
        }
        return sb.toString();
    }

    private String queryGeminiVision(String visionPrompt, String base64Jpeg) throws Exception {
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawGemini = prefs.getString(KEY_GEMINI_KEY, "");
        String rawApi = prefs.getString(KEY_API_KEY, "");
        String geminiKey = IrisKeystorePlugin.decryptNative(rawGemini);
        if (geminiKey.isEmpty()) {
            String fallbackApi = IrisKeystorePlugin.decryptNative(rawApi);
            if (!fallbackApi.startsWith("gsk_")) geminiKey = fallbackApi;
        }
        if (geminiKey.isEmpty()) {
            throw new Exception("Vision Scan requires a Gemini API key in IRIS Settings");
        }
        String primaryModel = sanitizeNativeGeminiModel(prefs.getString(KEY_MODEL, "gemini-2.5-flash"));
        if (primaryModel.toLowerCase().contains("gemma")) {
            primaryModel = "gemini-2.5-flash";
        }

        List<String> visionCandidates = new ArrayList<>();
        visionCandidates.add(primaryModel);
        for (String fb : new String[]{"gemini-2.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-flash-lite-latest"}) {
            if (!visionCandidates.contains(fb) && !isDiscontinuedNativeGeminiModel(fb)) {
                visionCandidates.add(fb);
            }
        }

        Exception lastErr = null;
        for (String modelId : visionCandidates) {
            try {
                return callGeminiVisionModel(geminiKey.trim(), modelId, visionPrompt, base64Jpeg);
            } catch (Exception err) {
                lastErr = err;
                if (isNonRetryableAuthOrQuotaError(err.getMessage())) {
                    throw err;
                }
                markNativeModelDiscontinued(modelId, err.getMessage());
            }
        }
        String discovered = discoverActiveGeminiModel(geminiKey.trim(), primaryModel);
        if (discovered != null && !visionCandidates.contains(discovered)) {
            return callGeminiVisionModel(geminiKey.trim(), discovered, visionPrompt, base64Jpeg);
        }
        throw lastErr != null ? lastErr : new Exception("Gemini Vision failed");
    }

    private String callGeminiVisionModel(String cleanKey, String modelId, String visionPrompt, String base64Jpeg) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://generativelanguage.googleapis.com/v1beta/models/" + modelId + ":generateContent");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("x-goog-api-key", cleanKey);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(18000);
            conn.setDoOutput(true);

            JSONArray parts = new JSONArray();
            parts.put(new JSONObject().put("text", visionPrompt + "\n\nExtracted Screen Text Context:\n" + lastExtractedContext));
            JSONObject inlineData = new JSONObject();
            inlineData.put("mime_type", "image/jpeg");
            inlineData.put("data", base64Jpeg);
            parts.put(new JSONObject().put("inline_data", inlineData));

            JSONArray contents = new JSONArray();
            contents.put(new JSONObject().put("role", "user").put("parts", parts));
            JSONObject body = new JSONObject().put("contents", contents);

            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes("UTF-8"));
            }

            int code = conn.getResponseCode();
            if (code == 200) {
                String resp = readStream(conn.getInputStream());
                JSONObject json = new JSONObject(resp);
                JSONArray candidates = json.optJSONArray("candidates");
                if (candidates != null && candidates.length() > 0) {
                    JSONObject contentObj = candidates.getJSONObject(0).optJSONObject("content");
                    if (contentObj != null) {
                        return extractAllGeminiPartsText(contentObj.optJSONArray("parts"));
                    }
                }
                return "";
            } else {
                throw new Exception("Gemini Vision HTTP " + code + ": " + readStream(conn.getErrorStream()));
            }
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    private void executeAction(String action) {
        if (moreToolsGrid != null) moreToolsGrid.setVisibility(View.GONE);
        loadingIndicator.setVisibility(View.VISIBLE);
        resultsContainer.removeAllViews();

        boolean showFilterRow = "REPLY".equals(action) || "REWRITE".equals(action) || action.startsWith("COMPOSE:");
        if (replyFilterScroll != null) {
            replyFilterScroll.setVisibility(showFilterRow ? View.VISIBLE : View.GONE);
        }
        if (showFilterRow) {
            lastActiveAction = action;
        }

        executor.execute(() -> {
            try {
                String styleDir = getPersonalStyleDirective();
                String lenDir = getFilterDirective();
                String bioDir = getUserBioDirective();
                String systemPrompt = "Analyze the active Android app screen context. Respond directly, concisely, and naturally without self-introductions or filler words." + styleDir + lenDir;
                String userPrompt = "";

                if (action.startsWith("INTERVIEW_LISTEN:")) {
                    String heardQuestion = action.substring("INTERVIEW_LISTEN:".length());
                    systemPrompt = "You are an elite Live Interview Wingman & Teleprompter. The interviewer just asked a question. Format your response so the candidate can glance at it and speak naturally while maintaining eye contact:\n"
                            + "🎯 OPENING HOOK: (1 strong sentence to start speaking immediately)\n"
                            + "• KEY POINT 1: (concise talking point)\n"
                            + "• KEY POINT 2: (concise talking point)\n"
                            + "• KEY POINT 3: (impact/result talking point)" + lenDir;
                    userPrompt = bioDir + "Interviewer Question: \"" + heardQuestion + "\"\nScreen Context:\n" + lastExtractedContext + "\nGenerate the Teleprompter answer now:";
                } else if ("INTERVIEW_ANSWER".equals(action)) {
                    systemPrompt = "You are an elite Live Interview Wingman & Teleprompter. Based on the interview question or topic visible on screen, format your response for instant eye-contact reading:\n"
                            + "🎯 OPENING HOOK: (1 strong sentence to start speaking immediately)\n"
                            + "• KEY POINT 1: (concise talking point)\n"
                            + "• KEY POINT 2: (concise talking point)\n"
                            + "• KEY POINT 3: (impact/result talking point)" + lenDir;
                    userPrompt = bioDir + lastExtractedContext + "\nGenerate the Teleprompter answer for the active interview question/screen:";
                } else if ("INTERVIEW_STAR".equals(action)) {
                    systemPrompt = "You are an elite Behavioral Interview Coach. Craft a high-impact STAR Method response tailored to the user's background and the screen context:\n"
                            + "📌 SITUATION: (1 line setting the scene)\n"
                            + "🎯 TASK: (1 line on the challenge)\n"
                            + "⚡ ACTION: (2 crisp bullets on what you did)\n"
                            + "🏆 RESULT: (1 line with measurable impact)" + lenDir;
                    userPrompt = bioDir + lastExtractedContext + "\nGenerate a STAR story for this interview context:";
                } else if ("INTERVIEW_CODE".equals(action)) {
                    systemPrompt = "You are a Staff Engineer Interview Wingman. Solve the coding or technical question on screen in 3 clean parts:\n"
                            + "1) 🗣️ WHAT TO SAY ALOUD: (Explain the optimal approach in 2 sentences)\n"
                            + "2) 💻 OPTIMAL CODE / SOLUTION: (Clean, bug-free solution)\n"
                            + "3) ⏱️ COMPLEXITY: (Time & Space Big-O complexity)";
                    userPrompt = lastExtractedContext + "\nSolve the technical/coding question on this screen:";
                } else if ("STUDENT_SOLVE".equals(action)) {
                    systemPrompt = "You are an expert Student Exam & Homework Solver. Analyze the question, multiple-choice problem (MCQ), math equation, or assignment on screen. Format strictly as:\n"
                            + "✅ DIRECT ANSWER: (State the exact correct option/answer immediately at the top)\n\n"
                            + "📐 STEP-BY-STEP EXPLANATION:\n"
                            + "- Step 1: ...\n- Step 2: ..." + lenDir;
                    userPrompt = lastExtractedContext + "\nSolve the question(s) on this screen:";
                } else if ("STUDENT_ELI5".equals(action)) {
                    systemPrompt = "You are an expert Study Tutor. Break down the complex topic or paragraph on this screen so it is effortless to understand:\n"
                            + "💡 SIMPLE ANALOGY: (Explain it like I'm 10 using a real-world analogy)\n"
                            + "🔑 3 EXAM KEY TERMS: (Bullet list of the 3 most important concepts to remember)" + lenDir;
                    userPrompt = lastExtractedContext + "\nSimplify and explain this screen:";
                } else if ("STUDENT_FLASHCARDS".equals(action)) {
                    systemPrompt = "You are an Active Recall Study Coach. Turn the key material on this screen into 3 high-yield study flashcards formatted as:\n"
                            + "🃏 Q1: [Question]\n✅ A1: [Concise Answer]\n\n"
                            + "🃏 Q2: [Question]\n✅ A2: [Concise Answer]\n\n"
                            + "🃏 Q3: [Question]\n✅ A3: [Concise Answer]";
                    userPrompt = lastExtractedContext + "\nCreate 3 study flashcards from this screen:";
                } else if ("REPLY".equals(action)) {
                    String toneInstr;
                    if ("AUTO".equals(replyFilter)) {
                        toneInstr = "Generate 3 distinct replies covering 3 styles in this exact order: "
                                + "1) Short & Casual (quick natural 1-liner matching [ME]'s texting style), "
                                + "2) Polite & Balanced (warm, clear, and natural), "
                                + "3) Detailed & Complete (thoughtful response addressing every point in the active topic).";
                    } else {
                        String tDesc = "POLITE".equals(replyFilter) ? "warm, polite, and courteous"
                                : "CASUAL".equals(replyFilter) ? "casual, friendly, and relaxed"
                                : "SHORT".equals(replyFilter) ? "ultra-short and direct (1 quick sentence)"
                                : "DETAILED".equals(replyFilter) ? "detailed, thorough, and well-explained (2-3 sentences)"
                                : "YES".equals(replyFilter) ? "agreeing / saying YES positively"
                                : "NO".equals(replyFilter) ? "politely declining / saying NO"
                                : "LATER".equals(replyFilter) ? "saying I am busy right now and will follow up later"
                                : "natural and context-appropriate";
                        toneInstr = "Generate 3 distinct replies all matching this style/stance: " + tDesc + ".";
                    }
                    systemPrompt = "You are a 1st-Person Human Ghostwriter writing the next text message strictly AS [ME] (the phone owner) to [PARTNER].\n"
                            + "CRITICAL RULES:\n"
                            + "1. IDENTITY: Write strictly in the first person (\"I\", \"me\", \"my\") as the human user [ME]. NEVER identify as an AI, NEVER mention \"Iris\" or \"Iris Copilot\", and NEVER sound like a customer-service bot.\n"
                            + "2. SPEAKER DIRECTION: [ME] is the phone owner sending this message. [PARTNER] is the other person. Answer [PARTNER]'s questions/comments from [ME]'s point of view. If [ME] sent the very last message on screen, write a natural follow-up from [ME] (do NOT answer [ME]'s own message as if you were [PARTNER]).\n"
                            + "3. TOPIC BOUNDARY ISOLATION: Focus 100% on the [ACTIVE CURRENT TOPIC] and the >>> LATEST ACTIVE TURN TO RESPOND TO <<<. Completely ignore any finished discussions inside [OLDER RESOLVED TOPIC — ENDED EARLIER]. Never mix old resolved topics with the new active topic.\n"
                            + "4. LANGUAGE & TONE MATCH: Match the exact language (English, Hinglish, Spanish, etc.), slang, formality, and rhythm used by [ME] in the chat.\n"
                            + toneInstr + styleDir
                            + "\nReturn ONLY a valid JSON array of 3 strings: [\"reply1\", \"reply2\", \"reply3\"]. No markdown wrapper, no explanation.";
                    userPrompt = lastExtractedContext + "\nGhostwrite 3 ready-to-send replies from [ME] for the active current topic now:";
                } else if ("SUMMARIZE".equals(action)) {
                    systemPrompt = "Summarize the key information on screen into 3 crisp, high-signal bullet points (- ), clearly separating any resolved earlier topic from the active current topic." + lenDir;
                    userPrompt = lastExtractedContext + "\nSummarize this screen:";
                } else if ("EXTRACT".equals(action)) {
                    systemPrompt = "Extract all key actionable items, dates/times, tasks, prices, specs, or important facts visible on this screen into a clean, structured bulleted list (- ).";
                    userPrompt = lastExtractedContext + "\nExtract key actionable items and facts from this screen:";
                } else if ("FACT_CHECK".equals(action)) {
                    String wikiContext = fetchWikipediaFacts(lastExtractedContext);
                    systemPrompt = "Verify the main claims, topics, or entities visible on this screen using the provided Live Web Encyclopedia Reference and your knowledge. Point out what is accurate, any context needed, and key facts.";
                    userPrompt = lastExtractedContext + wikiContext + "\nFact-check and explain the key claims/topics on this screen:";
                } else if (action.startsWith("CLIPBOARD_AI:")) {
                    String clipText = action.substring("CLIPBOARD_AI:".length());
                    systemPrompt = "The user [ME] copied this text to their clipboard. Provide: 1) A quick summary/explanation or translation if foreign, and 2) 2 smart 1st-person replies or improved rewrites written AS [ME] (never as an AI). Return a JSON array of 3 strings: [\"Insight / Translation: ...\", \"Reply/Rewrite 1\", \"Reply/Rewrite 2\"].";
                    userPrompt = "Copied Clipboard Text: \"" + clipText + "\"\nScreen Context:\n" + lastExtractedContext;
                } else if ("TRANSLATE".equals(action)) {
                    systemPrompt = "1) Translate the visible foreign messages/text in the [ACTIVE CURRENT TOPIC] into clear English. 2) If it's a chat, also provide 2 natural 1st-person replies written AS [ME] in [PARTNER]'s language (with English translation in parentheses).";
                    userPrompt = lastExtractedContext + "\nTranslate the screen content and suggest translated replies from [ME]:";
                } else if ("REWRITE".equals(action)) {
                    systemPrompt = "You are ghostwriting strictly AS the human user [ME]. Take [ME]'s Current Draft in Input Box (or [ME]'s latest message if no draft) and generate 3 improved 1st-person alternatives that fit the [ACTIVE CURRENT TOPIC]: 1. Short & Casual, 2. Polite & Professional, 3. Detailed & Articulate. NEVER mention Iris Copilot or sound like an AI. Return ONLY a JSON array of 3 strings: [\"version1\", \"version2\", \"version3\"].";
                    userPrompt = lastExtractedContext + "\nRewrite [ME]'s draft:";
                } else if (action.startsWith("REFINE_SHORT:")) {
                    String orig = action.substring("REFINE_SHORT:".length());
                    systemPrompt = "Rewrite the user's 1st-person message in 2 shorter, punchier human variations without losing its meaning. Return ONLY a JSON array of 2 strings: [\"short1\", \"short2\"].";
                    userPrompt = "Original message: \"" + orig + "\"\nMake it shorter and punchier:";
                } else if (action.startsWith("REFINE_DETAIL:")) {
                    String orig = action.substring("REFINE_DETAIL:".length());
                    systemPrompt = "Expand the user's 1st-person message into 2 more detailed, polite, and complete human variations. Return ONLY a JSON array of 2 strings: [\"detailed1\", \"detailed2\"].";
                    userPrompt = "Original message: \"" + orig + "\"\nMake it more detailed and complete:";
                } else if ("EXPLAIN".equals(action)) {
                    systemPrompt = "Explain the core concept, error, message, or content visible on this screen in clear terms." + lenDir;
                    userPrompt = lastExtractedContext + "\nExplain what is on this screen:";
                } else if (action.startsWith("COMPOSE:")) {
                    String rest = action.substring("COMPOSE:".length());
                    int colonIdx = rest.indexOf(':');
                    String instruction = colonIdx > 0 ? rest.substring(colonIdx + 1) : rest;
                    systemPrompt = "You are a 1st-Person Human Ghostwriter composing a message strictly AS [ME] (the phone owner) to [PARTNER]. Based on [ME]'s instruction and the [ACTIVE CURRENT TOPIC], generate 3 ready-to-send 1st-person message drafts: 1) Short & Casual, 2) Polite & Balanced, 3) Detailed & Complete. NEVER speak as an AI or mention Iris Copilot." + styleDir + lenDir + " Return ONLY a JSON array of 3 strings: [\"draft1\", \"draft2\", \"draft3\"]. No markdown wrapper, no filler.";
                    userPrompt = lastExtractedContext + "\nGhostwrite 3 messages from [ME] for this instruction: " + instruction;
                } else if (action.startsWith("ASK:")) {
                    String question = action.substring("ASK:".length());
                    String prevContext = !lastAiResponse.isEmpty() ? "\nPrevious Copilot Response:\n" + lastAiResponse + "\n" : "";
                    userPrompt = lastExtractedContext + prevContext + "\nUser Question: " + question;
                }

                String response = queryLLMDirect(systemPrompt, userPrompt);
                lastAiResponse = response != null ? response : "";
                mainHandler.post(() -> {
                    loadingIndicator.setVisibility(View.GONE);
                    displayResults(action, response);
                });
            } catch (Exception e) {
                Log.e(TAG, "Error executing Copilot AI action", e);
                mainHandler.post(() -> {
                    loadingIndicator.setVisibility(View.GONE);
                    displayError(e.getMessage());
                });
            }
        });
    }

    private void displayResults(String action, String text) {
        resultsContainer.removeAllViews();
        if (text == null || text.trim().isEmpty()) {
            displayError("No response generated");
            return;
        }

        String raw = text.trim();
        List<String> items = new ArrayList<>();

        try {
            int openBracket = raw.indexOf('[');
            int closeBracket = raw.lastIndexOf(']');
            if (openBracket != -1 && closeBracket > openBracket) {
                String jsonPart = raw.substring(openBracket, closeBracket + 1);
                JSONArray arr = new JSONArray(jsonPart);
                for (int i = 0; i < arr.length(); i++) {
                    String item = arr.getString(i).trim();
                    if (!item.isEmpty()) items.add(item);
                }
            }
        } catch (Exception ignored) {}

        boolean expectsSuggestions = "REPLY".equals(action) || "REWRITE".equals(action)
                || action.startsWith("COMPOSE:") || action.startsWith("REFINE_")
                || action.startsWith("CLIPBOARD_AI:");
        if (items.isEmpty() && (expectsSuggestions || raw.contains("\n1."))) {
            String[] lines = raw.split("\n");
            for (String line : lines) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) continue;
                String cleaned = trimmed.replaceFirst("^(?:\\d+[.)]|[-*•])\\s*", "").replaceAll("^\"|\"$", "").trim();
                if (cleaned.length() > 2) {
                    items.add(cleaned);
                }
            }
        }

        if (!items.isEmpty()) {
            String[] autoBadges = new String[]{"⚡ SHORT & CASUAL", "👔 POLITE & BALANCED", "📝 DETAILED & COMPLETE"};
            for (int i = 0; i < items.size(); i++) {
                String badgeLabel;
                if (("REPLY".equals(action) || "REWRITE".equals(action) || action.startsWith("COMPOSE:"))
                        && "AUTO".equals(replyFilter) && i < autoBadges.length) {
                    badgeLabel = autoBadges[i];
                } else if ("REPLY".equals(action)) {
                    badgeLabel = "STYLE: " + replyFilter;
                } else {
                    badgeLabel = "OPTION #" + (i + 1);
                }
                addSuggestionCard(items.get(i), badgeLabel);
            }
        } else {
            addTextCard(raw);
        }
    }

    private void saveToIrisItemQueue(String key, String content, String label) {
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(key, "[]"));
            arr.put(content);
            prefs.edit().putString(key, arr.toString()).apply();
            Toast.makeText(service, "✓ Saved to IRIS " + label, Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {}
    }

    private void addSuggestionCard(String suggestion, String styleBadge) {
        LinearLayout card = new LinearLayout(service);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));

        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(dpToPx(10));
        bg.setColor(Color.parseColor("#1C00F2FF"));
        bg.setStroke(dpToPx(1), Color.parseColor("#3300F2FF"));
        card.setBackground(bg);

        // Header Row inside card: Style Badge on Left + Primary Actions (⋯, INSERT ↵, SEND ➤) on Right
        LinearLayout topRow = new LinearLayout(service);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);
        topRow.setPadding(0, 0, 0, dpToPx(4));

        TextView badgeTv = new TextView(service);
        badgeTv.setText(styleBadge != null ? styleBadge : "SUGGESTION");
        badgeTv.setTextColor(Color.parseColor("#8800F2FF"));
        badgeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 7.5f);
        badgeTv.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        topRow.addView(badgeTv, badgeLp);

        // Secondary Drawer (Hidden until ⋯ is tapped)
        final LinearLayout extraRow = new LinearLayout(service);
        extraRow.setOrientation(LinearLayout.HORIZONTAL);
        extraRow.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        extraRow.setPadding(0, dpToPx(6), 0, 0);
        extraRow.setVisibility(View.GONE);

        // ⋯ More Toggle
        TextView moreBtn = new TextView(service);
        moreBtn.setText("⋯");
        moreBtn.setTextColor(Color.parseColor("#99FFFFFF"));
        moreBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        moreBtn.setPadding(dpToPx(8), dpToPx(2), dpToPx(8), dpToPx(2));
        moreBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            extraRow.setVisibility(extraRow.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
        });
        topRow.addView(moreBtn);

        // INSERT ↵
        TextView injectBtn = new TextView(service);
        injectBtn.setText("INSERT ↵");
        injectBtn.setTextColor(Color.BLACK);
        injectBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
        injectBtn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        injectBtn.setPadding(dpToPx(9), dpToPx(3.5f), dpToPx(9), dpToPx(3.5f));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setShape(GradientDrawable.RECTANGLE);
        btnBg.setCornerRadius(dpToPx(6));
        btnBg.setColor(Color.parseColor("#00F2FF"));
        injectBtn.setBackground(btnBg);
        injectBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            boolean success = injectText(suggestion);
            Toast.makeText(service, success ? "✓ Inserted into " + (currentAppLabel.isEmpty() ? "app" : currentAppLabel) : "Copied to clipboard (Tap & hold to paste)", Toast.LENGTH_SHORT).show();
            hideCard();
        });
        topRow.addView(injectBtn);

        // SEND ➤ (Shown when Send button is detected on screen)
        if (lastSendButtonNode != null) {
            TextView sendNowBtn = new TextView(service);
            sendNowBtn.setText("SEND ➤");
            sendNowBtn.setTextColor(Color.BLACK);
            sendNowBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
            sendNowBtn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
            sendNowBtn.setPadding(dpToPx(8), dpToPx(3.5f), dpToPx(8), dpToPx(3.5f));
            GradientDrawable sendBg = new GradientDrawable();
            sendBg.setShape(GradientDrawable.RECTANGLE);
            sendBg.setCornerRadius(dpToPx(6));
            sendBg.setColor(Color.parseColor("#10B981"));
            sendNowBtn.setBackground(sendBg);
            LinearLayout.LayoutParams sendLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            sendLp.setMargins(dpToPx(4), 0, 0, 0);
            sendNowBtn.setLayoutParams(sendLp);
            sendNowBtn.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                boolean injected = injectText(suggestion);
                hideCard();
                if (injected && lastSendButtonNode != null) {
                    mainHandler.postDelayed(() -> {
                        try {
                            lastSendButtonNode.refresh();
                            lastSendButtonNode.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                        } catch (Exception ignored) {}
                    }, 140);
                }
            });
            topRow.addView(sendNowBtn);
        }

        card.addView(topRow);

        // Suggestion Text (Tap text directly to copy)
        TextView tv = new TextView(service);
        tv.setText(suggestion);
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            copyToClipboard(suggestion);
            Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
        });
        card.addView(tv);

        // Populate Secondary Drawer (✂️ Shorter, ➕ Longer, ➕ Task, 📝 Note)
        extraRow.addView(createSecondaryCardAction("✂️ SHORTER", v -> executeAction("REFINE_SHORT:" + suggestion)));
        extraRow.addView(createSecondaryCardAction("➕ LONGER", v -> executeAction("REFINE_DETAIL:" + suggestion)));
        extraRow.addView(createSecondaryCardAction("➕ TASK", v -> saveToIrisItemQueue("copilot_saved_tasks", suggestion, "Tasks")));
        extraRow.addView(createSecondaryCardAction("📝 NOTE", v -> saveToIrisItemQueue("copilot_saved_notes", suggestion, "Notes")));
        card.addView(extraRow);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dpToPx(6));
        resultsContainer.addView(card, lp);
    }

    private View createSecondaryCardAction(String label, View.OnClickListener onClick) {
        TextView tv = new TextView(service);
        tv.setText(label);
        tv.setTextColor(Color.parseColor("#BBFFFFFF"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 7.5f);
        tv.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        tv.setPadding(dpToPx(6), dpToPx(3), dpToPx(6), dpToPx(3));
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            onClick.onClick(v);
        });
        return tv;
    }

    private void addTextCard(String content) {
        LinearLayout card = new LinearLayout(service);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));

        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(dpToPx(10));
        bg.setColor(Color.parseColor("#15FFFFFF"));
        card.setBackground(bg);

        TextView tv = new TextView(service);
        tv.setText(content);
        tv.setTextColor(Color.parseColor("#EEEEEE"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        tv.setLineSpacing(0, 1.2f);
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            copyToClipboard(content);
            Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
        });
        card.addView(tv);

        LinearLayout btnRow = new LinearLayout(service);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        btnRow.setPadding(0, dpToPx(6), 0, 0);

        btnRow.addView(createSecondaryCardAction("➕ TASK", v -> saveToIrisItemQueue("copilot_saved_tasks", content, "Tasks")));
        btnRow.addView(createSecondaryCardAction("📝 NOTE", v -> saveToIrisItemQueue("copilot_saved_notes", content, "Notes")));
        btnRow.addView(createSecondaryCardAction("COPY", v -> {
            copyToClipboard(content);
            Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
        }));

        TextView insertBtn = new TextView(service);
        insertBtn.setText("INSERT ↵");
        insertBtn.setTextColor(Color.parseColor("#00F2FF"));
        insertBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
        insertBtn.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
        insertBtn.setPadding(dpToPx(6), dpToPx(3), dpToPx(6), dpToPx(3));
        insertBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            boolean success = injectText(content);
            Toast.makeText(service, success ? "✓ Inserted into " + (currentAppLabel.isEmpty() ? "app" : currentAppLabel) : "Copied to clipboard (Tap & hold to paste)", Toast.LENGTH_SHORT).show();
            hideCard();
        });
        btnRow.addView(insertBtn);

        card.addView(btnRow);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        resultsContainer.addView(card, lp);
    }

    private void displayError(String msg) {
        LinearLayout errCard = new LinearLayout(service);
        errCard.setOrientation(LinearLayout.VERTICAL);
        errCard.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));

        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(dpToPx(8));
        bg.setColor(Color.parseColor("#22FF5252"));
        bg.setStroke(dpToPx(1), Color.parseColor("#66FF5252"));
        errCard.setBackground(bg);

        TextView tv = new TextView(service);
        tv.setText(msg != null ? msg : "Unknown error");
        tv.setTextColor(Color.parseColor("#FF8A80"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        errCard.addView(tv);

        if (msg != null && (msg.contains("API key") || msg.contains("No API key configured"))) {
            Button openSettingsBtn = new Button(service);
            openSettingsBtn.setText("OPEN IRIS SETTINGS");
            openSettingsBtn.setTextColor(Color.BLACK);
            openSettingsBtn.setBackgroundColor(Color.parseColor("#00F2FF"));
            openSettingsBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
            LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dpToPx(32));
            btnLp.setMargins(0, dpToPx(6), 0, 0);
            openSettingsBtn.setLayoutParams(btnLp);
            openSettingsBtn.setOnClickListener(v -> {
                try {
                    Intent intent = new Intent(service, MainActivity.class);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    intent.putExtra("navigate_to", "settings");
                    service.startActivity(intent);
                    hideCard();
                } catch (Exception e) {
                    Log.e(TAG, "Failed to launch settings", e);
                }
            });
            errCard.addView(openSettingsBtn);
        }

        resultsContainer.addView(errCard);
    }

    public boolean injectText(String text) {
        if (text == null) return false;
        copyToClipboard(text);

        AccessibilityNodeInfo target = lastTargetInputNode;
        if (target == null || !target.refresh() || !target.isEditable()) {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root != null) {
                target = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                if (target == null || !target.isEditable()) {
                    List<AccessibilityNodeInfo> fHolder = new ArrayList<>();
                    List<AccessibilityNodeInfo> eHolder = new ArrayList<>();
                    traverseTree(root, new ArrayList<>(), new ArrayList<>(), fHolder, eHolder, new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
                    if (!fHolder.isEmpty()) target = fHolder.get(0);
                    else if (!eHolder.isEmpty()) target = eHolder.get(0);
                }
            }
        }

        if (target != null && target.isEditable()) {
            Bundle args = new Bundle();
            args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
            boolean ok = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
            if (!ok) {
                ok = target.performAction(AccessibilityNodeInfo.ACTION_PASTE);
            }
            return ok;
        }
        return false;
    }

    private void copyToClipboard(String text) {
        try {
            lastInternalClipboard = text != null ? text.trim() : "";
            ClipboardManager cm = (ClipboardManager) service.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                ClipData clip = ClipData.newPlainText("IRIS Copilot", text);
                cm.setPrimaryClip(clip);
            }
        } catch (Exception ignored) {}
    }

    private String loadNativeMemoryBlock() {
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = readEncryptedPref(prefs, KEY_MEMORY_VAULT, "[]");
            JSONArray arr = new JSONArray(raw);
            if (arr.length() == 0) return "";
            StringBuilder sb = new StringBuilder("\n[PERSISTENT LONG-TERM USER MEMORY VAULT — FACTS YOU REMEMBER ABOUT THE USER]:\n");
            for (int i = 0; i < arr.length(); i++) {
                String fact = arr.optString(i, "").trim();
                if (!fact.isEmpty()) {
                    sb.append(i + 1).append(". ").append(fact).append("\n");
                }
            }
            return sb.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    private JSONArray loadNativeConversationHistory() {
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = readEncryptedPref(prefs, KEY_CONVERSATION_HISTORY, "[]");
            return new JSONArray(raw);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    private void recordNativeMemoryAndTurn(String userTurnText, String rawAiReply) {
        if ((userTurnText == null || userTurnText.isEmpty()) && (rawAiReply == null || rawAiReply.isEmpty())) return;
        try {
            SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray memories = new JSONArray(readEncryptedPref(prefs, KEY_MEMORY_VAULT, "[]"));
            List<String> memList = new ArrayList<>();
            for (int i = 0; i < memories.length(); i++) {
                String m = memories.optString(i, "").trim();
                if (!m.isEmpty()) memList.add(m);
            }

            if (userTurnText != null) {
                Matcher remMatcher = Pattern.compile("(?i)(?:remember\\s+(?:that\\s+)?|don'?t\\s+forget\\s+(?:that\\s+)?|my\\s+name\\s+is\\s+|call\\s+me\\s+)(.{3,180})").matcher(userTurnText.trim());
                if (remMatcher.find()) {
                    String fact = "User fact: " + remMatcher.group(0).trim();
                    if (!memList.contains(fact)) memList.add(fact);
                }
            }

            if (rawAiReply != null) {
                Matcher tagMatcher = Pattern.compile("(?i)\\[\\[MEMORY:\\s*([^\\]]+)\\]\\]").matcher(rawAiReply);
                while (tagMatcher.find()) {
                    String fact = tagMatcher.group(1).trim();
                    if (!fact.isEmpty() && !memList.contains(fact)) {
                        memList.add(fact);
                    }
                }
            }

            while (memList.size() > 40) {
                memList.remove(0);
            }
            JSONArray updatedMemArr = new JSONArray();
            for (String f : memList) updatedMemArr.put(f);

            JSONArray history = loadNativeConversationHistory();
            List<JSONObject> turns = new ArrayList<>();
            for (int i = 0; i < history.length(); i++) {
                JSONObject obj = history.optJSONObject(i);
                if (obj != null) turns.add(obj);
            }
            if (userTurnText != null && !userTurnText.trim().isEmpty()) {
                turns.add(new JSONObject().put("role", "user").put("text", userTurnText.trim()));
            }
            if (rawAiReply != null && !rawAiReply.trim().isEmpty()) {
                String cleanAi = rawAiReply
                        .replaceAll("(?i)\\[\\[MEMORY:\\s*[^\\]]*\\]\\]", "")
                        .replaceAll("(?i)\\[\\[INJECT_REPLY:\\s*[\\s\\S]*?\\]\\]", "")
                        .trim();
                if (!cleanAi.isEmpty()) {
                    turns.add(new JSONObject().put("role", "assistant").put("text", cleanAi));
                }
            }
            while (turns.size() > 16) {
                turns.remove(0);
            }
            JSONArray updatedHistArr = new JSONArray();
            for (JSONObject t : turns) updatedHistArr.put(t);

            SharedPreferences.Editor ed = prefs.edit();
            writeEncryptedPref(ed, KEY_MEMORY_VAULT, updatedMemArr.toString());
            writeEncryptedPref(ed, KEY_CONVERSATION_HISTORY, updatedHistArr.toString());
            ed.apply();
        } catch (Exception ignored) {}
    }

    private String queryLLMDirect(String systemPrompt, String userPrompt) throws Exception {
        return queryLLMDirect(systemPrompt, userPrompt, null);
    }

    private String queryLLMDirect(String systemPrompt, String userPrompt, String cleanUserTurnForHistory) throws Exception {
        String memoryBlock = loadNativeMemoryBlock();
        String enrichedSystemPrompt = systemPrompt + (memoryBlock.isEmpty() ? "" : ("\n" + memoryBlock));
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String backend = prefs.getString(KEY_BACKEND, "GEMINI");
        String rawApiKey = prefs.getString(KEY_API_KEY, "");
        String rawGeminiKey = prefs.getString(KEY_GEMINI_KEY, "");
        String rawGroqKey = prefs.getString(KEY_GROQ_KEY, "");
        if ((!rawApiKey.isEmpty() && !rawApiKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))
                || (!rawGeminiKey.isEmpty() && !rawGeminiKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))
                || (!rawGroqKey.isEmpty() && !rawGroqKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX))) {
            SharedPreferences.Editor ed = prefs.edit();
            if (!rawApiKey.isEmpty() && !rawApiKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString(KEY_API_KEY, IrisKeystorePlugin.encryptNative(rawApiKey));
            }
            if (!rawGeminiKey.isEmpty() && !rawGeminiKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString(KEY_GEMINI_KEY, IrisKeystorePlugin.encryptNative(rawGeminiKey));
            }
            if (!rawGroqKey.isEmpty() && !rawGroqKey.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) {
                ed.putString(KEY_GROQ_KEY, IrisKeystorePlugin.encryptNative(rawGroqKey));
            }
            ed.apply();
        }
        String apiKey = IrisKeystorePlugin.decryptNative(rawApiKey);
        String geminiKey = IrisKeystorePlugin.decryptNative(rawGeminiKey);
        String groqKey = IrisKeystorePlugin.decryptNative(rawGroqKey);
        String model = prefs.getString(KEY_MODEL, "gemini-2.5-flash");

        // Never leak a Gemini key to Groq or a Groq key to Gemini — switch effectiveBackend if needed
        String effectiveBackend = backend;
        String effectiveKey = "";
        if ("GROQ".equalsIgnoreCase(backend)) {
            if (!groqKey.isEmpty()) {
                effectiveKey = groqKey;
            } else if (!apiKey.isEmpty() && apiKey.startsWith("gsk_")) {
                effectiveKey = apiKey;
            } else if (!geminiKey.isEmpty()) {
                effectiveBackend = "GEMINI";
                effectiveKey = geminiKey;
            }
        } else {
            if (!geminiKey.isEmpty()) {
                effectiveKey = geminiKey;
            } else if (!apiKey.isEmpty() && !apiKey.startsWith("gsk_")) {
                effectiveKey = apiKey;
            } else if (!groqKey.isEmpty()) {
                effectiveBackend = "GROQ";
                effectiveKey = groqKey;
            }
        }

        if (effectiveKey == null || effectiveKey.trim().isEmpty()) {
            throw new Exception("No API key configured in IRIS Settings");
        }

        String rawResult;
        if ("GROQ".equalsIgnoreCase(effectiveBackend)) {
            String groqModel = prefs.getString(KEY_GROQ_MODEL, "llama-3.3-70b-versatile");
            try {
                rawResult = callGroqDirect(effectiveKey.trim(), groqModel, enrichedSystemPrompt, userPrompt);
            } catch (Exception firstErr) {
                if (isNonRetryableAuthOrQuotaError(firstErr.getMessage())) {
                    throw firstErr;
                }
                String fallback = discoverActiveGroqModel(effectiveKey.trim(), groqModel);
                if (fallback != null && !fallback.equals(groqModel)) {
                    prefs.edit().putString(KEY_GROQ_MODEL, fallback).apply();
                    rawResult = callGroqDirect(effectiveKey.trim(), fallback, enrichedSystemPrompt, userPrompt);
                } else {
                    throw firstErr;
                }
            }
        } else {
            String cleanModel = sanitizeNativeGeminiModel(model);
            if (!cleanModel.equals(model)) {
                prefs.edit().putString(KEY_MODEL, cleanModel).apply();
            }
            try {
                rawResult = callGeminiDirect(effectiveKey.trim(), cleanModel, enrichedSystemPrompt, userPrompt);
            } catch (Exception firstErr) {
                if (isNonRetryableAuthOrQuotaError(firstErr.getMessage())) {
                    throw firstErr;
                }
                markNativeModelDiscontinued(cleanModel, firstErr.getMessage());
                List<String> fallbackCandidates = new ArrayList<>();
                String discovered = discoverActiveGeminiModel(effectiveKey.trim(), cleanModel);
                if (discovered != null && !discovered.equals(cleanModel)) {
                    fallbackCandidates.add(discovered);
                }
                for (String evergreen : new String[]{"gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"}) {
                    if (!evergreen.equals(cleanModel) && !isDiscontinuedNativeGeminiModel(evergreen) && !fallbackCandidates.contains(evergreen)) {
                        fallbackCandidates.add(evergreen);
                    }
                }
                String recovered = null;
                for (String fbModel : fallbackCandidates) {
                    try {
                        recovered = callGeminiDirect(effectiveKey.trim(), fbModel, enrichedSystemPrompt, userPrompt);
                        prefs.edit().putString(KEY_MODEL, fbModel).apply();
                        break;
                    } catch (Exception fbErr) {
                        if (isNonRetryableAuthOrQuotaError(fbErr.getMessage())) {
                            throw fbErr;
                        }
                        markNativeModelDiscontinued(fbModel, fbErr.getMessage());
                    }
                }
                if (recovered == null) throw firstErr;
                rawResult = recovered;
            }
        }

        if (cleanUserTurnForHistory != null && !cleanUserTurnForHistory.isEmpty()) {
            recordNativeMemoryAndTurn(cleanUserTurnForHistory, rawResult);
        }
        return rawResult;
    }

    private String callGroqDirect(String apiKey, String modelId, String systemPrompt, String userPrompt) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://api.groq.com/openai/v1/chat/completions");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + apiKey);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(14000);
            conn.setDoOutput(true);

            JSONObject body = new JSONObject();
            body.put("model", modelId);
            JSONArray messages = new JSONArray();
            messages.put(new JSONObject().put("role", "system").put("content", systemPrompt));
            JSONArray history = loadNativeConversationHistory();
            int histStart = Math.max(0, history.length() - 10);
            for (int i = histStart; i < history.length(); i++) {
                JSONObject turn = history.optJSONObject(i);
                if (turn != null) {
                    String r = turn.optString("role", "");
                    String t = turn.optString("text", "");
                    if (("user".equals(r) || "assistant".equals(r)) && !t.isEmpty()) {
                        messages.put(new JSONObject().put("role", r).put("content", t));
                    }
                }
            }
            messages.put(new JSONObject().put("role", "user").put("content", userPrompt));
            body.put("messages", messages);
            body.put("max_tokens", 800);

            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes("UTF-8"));
            }

            int code = conn.getResponseCode();
            if (code == 200) {
                String resp = readStream(conn.getInputStream());
                JSONObject json = new JSONObject(resp);
                return json.getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
            } else {
                throw new Exception("Groq HTTP " + code + ": " + readStream(conn.getErrorStream()));
            }
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    private String callGeminiDirect(String apiKey, String modelId, String systemPrompt, String userPrompt) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://generativelanguage.googleapis.com/v1beta/models/" + modelId + ":generateContent");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("x-goog-api-key", apiKey);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(14000);
            conn.setDoOutput(true);

            JSONObject body = new JSONObject();
            JSONArray contents = new JSONArray();
            JSONArray history = loadNativeConversationHistory();
            int histStart = Math.max(0, history.length() - 10);
            boolean isGemma = modelId != null && modelId.toLowerCase().contains("gemma");
            if (isGemma) {
                String combinedPrompt = "[System Instructions]:\n" + systemPrompt + "\n\n[User Request]:\n" + userPrompt;
                contents.put(new JSONObject().put("role", "user").put("parts", new JSONArray().put(new JSONObject().put("text", combinedPrompt))));
                body.put("contents", contents);
            } else {
                // Guarantee strict user/model alternation starting with "user" so Gemini never returns HTTP 400
                String lastRole = "";
                for (int i = histStart; i < history.length(); i++) {
                    JSONObject turn = history.optJSONObject(i);
                    if (turn != null) {
                        String r = turn.optString("role", "");
                        String t = turn.optString("text", "");
                        if (!t.isEmpty() && ("user".equals(r) || "assistant".equals(r))) {
                            String gemRole = "user".equals(r) ? "user" : "model";
                            if (contents.length() == 0 && "model".equals(gemRole)) continue;
                            if (gemRole.equals(lastRole)) continue;
                            contents.put(new JSONObject().put("role", gemRole).put("parts", new JSONArray().put(new JSONObject().put("text", t))));
                            lastRole = gemRole;
                        }
                    }
                }
                if ("user".equals(lastRole) && contents.length() > 0) {
                    contents.remove(contents.length() - 1);
                }
                contents.put(new JSONObject().put("role", "user").put("parts", new JSONArray().put(new JSONObject().put("text", userPrompt))));
                body.put("contents", contents);
                body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", systemPrompt))));
            }

            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes("UTF-8"));
            }

            int code = conn.getResponseCode();
            if (code == 200) {
                String resp = readStream(conn.getInputStream());
                JSONObject json = new JSONObject(resp);
                JSONArray candidates = json.optJSONArray("candidates");
                if (candidates != null && candidates.length() > 0) {
                    JSONObject contentObj = candidates.getJSONObject(0).optJSONObject("content");
                    if (contentObj != null) {
                        return extractAllGeminiPartsText(contentObj.optJSONArray("parts"));
                    }
                }
                return "";
            } else {
                throw new Exception("Gemini HTTP " + code + ": " + readStream(conn.getErrorStream()));
            }
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    private double scoreNativeGeminiModel(String id) {
        if (id == null) return 0.0;
        String lower = id.trim().toLowerCase().replace("models/", "");
        if (lower.equals("gemini-flash-latest")) return 145.0;
        if (lower.equals("gemini-flash-lite-latest")) return 143.0;
        Matcher m = Pattern.compile("^gemini-(\\d+(?:\\.\\d+)?)-(flash-lite|flash|pro)(.*)$").matcher(lower);
        if (m.find()) {
            double ver = 2.5;
            try { ver = Double.parseDouble(m.group(1)); } catch (Exception ignored) {}
            String tier = m.group(2);
            String suffix = m.group(3) != null ? m.group(3) : "";
            boolean isPreviewOrExp = suffix.contains("preview") || suffix.contains("exp");
            double base = 100.0 + ver * 20.0;
            double tierBonus = "flash".equals(tier) ? 6.0 : "flash-lite".equals(tier) ? 4.0 : -14.0;
            double stabilityOffset = isPreviewOrExp ? -18.0 : 0.0;
            return base + tierBonus + stabilityOffset;
        }
        if (lower.startsWith("gemma-3-27b")) return 95.0;
        if (lower.startsWith("gemma-3-")) return 90.0;
        if (lower.contains("flash")) return 85.0;
        return 50.0;
    }

    private String discoverActiveGeminiModel(String apiKey, String failedModel) {
        try {
            URL url = new URL("https://generativelanguage.googleapis.com/v1beta/models");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("x-goog-api-key", apiKey);
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            if (conn.getResponseCode() == 200) {
                JSONObject json = new JSONObject(readStream(conn.getInputStream()));
                JSONArray models = json.optJSONArray("models");
                if (models != null) {
                    String bestModel = null;
                    double bestScore = -1.0;
                    for (int i = 0; i < models.length(); i++) {
                        JSONObject m = models.getJSONObject(i);
                        String rawName = m.optString("name", "").replace("models/", "");
                        JSONArray methods = m.optJSONArray("supportedGenerationMethods");
                        boolean supportsGen = false;
                        if (methods != null) {
                            for (int j = 0; j < methods.length(); j++) {
                                if ("generateContent".equals(methods.getString(j))) {
                                    supportsGen = true;
                                    break;
                                }
                            }
                        }
                        if (!supportsGen || rawName.equals(failedModel) || isDiscontinuedNativeGeminiModel(rawName)) {
                            continue;
                        }
                        double score = scoreNativeGeminiModel(rawName);
                        if (score > bestScore) {
                            bestScore = score;
                            bestModel = rawName;
                        }
                    }
                    return bestModel;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String discoverActiveGroqModel(String apiKey, String failedModel) {
        try {
            URL url = new URL("https://api.groq.com/openai/v1/models");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Authorization", "Bearer " + apiKey);
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            if (conn.getResponseCode() == 200) {
                JSONObject json = new JSONObject(readStream(conn.getInputStream()));
                JSONArray data = json.optJSONArray("data");
                if (data != null) {
                    String bestVersatile = null;
                    String bestAny = null;
                    for (int i = 0; i < data.length(); i++) {
                        String id = data.getJSONObject(i).optString("id", "");
                        String lower = id.toLowerCase();
                        if (id.isEmpty() || id.equals(failedModel) || lower.contains("whisper")
                                || lower.contains("guard") || lower.contains("tts") || lower.contains("playai")) {
                            continue;
                        }
                        if (id.equals("llama-3.3-70b-versatile")) return id;
                        if ((lower.contains("versatile") || lower.contains("70b")) && bestVersatile == null) {
                            bestVersatile = id;
                        }
                        if (bestAny == null) bestAny = id;
                    }
                    return bestVersatile != null ? bestVersatile : bestAny;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String readStream(InputStream is) {
        if (is == null) return "";
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(is, "UTF-8"))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append("\n");
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private String resolveAppLabel(String pkg) {
        if (pkg == null || pkg.isEmpty()) return "App";
        try {
            PackageManager pm = service.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(ai);
            if (label != null) return label.toString();
        } catch (Exception ignored) {}
        return pkg;
    }
}
