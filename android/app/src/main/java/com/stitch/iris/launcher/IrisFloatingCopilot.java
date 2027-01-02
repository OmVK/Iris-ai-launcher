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
    public static final String KEY_USER_NAME = "copilot_user_name";
    public static final String KEY_CLIPBOARD_TRIGGER = "copilot_clipboard_trigger";
    public static final String KEY_COPILOT_STYLE = "copilot_display_style";
    public static final String KEY_AUTO_REPLIES = "copilot_auto_replies";
    private static final String KEY_BACKEND = "copilot_backend";
    private static final String KEY_API_KEY = "copilot_api_key";
    private static final String KEY_GEMINI_KEY = "copilot_gemini_key";
    private static final String KEY_GROQ_KEY = "copilot_groq_key";
    private static final String KEY_NVIDIA_KEY = "copilot_nvidia_key";
    private static final String KEY_NVIDIA_MODELS = "copilot_nvidia_models";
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
    private static final String KEY_FREE_DRAG_X = "copilot_free_drag_x";
    private static final String KEY_FREE_DRAG_Y = "copilot_free_drag_y";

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
    private int freeDragX = -1;
    private int freeDragY = -1;
    private GradientDrawable kbBarBgDrawable;
    private CopilotTextAnalyzer.ChatProfile lastChatProfile = new CopilotTextAnalyzer.ChatProfile("", "English", "LATIN", "");
    private CopilotTextAnalyzer.ReminderCandidate cachedKbBarReminder = null;
    private boolean autoKeyboard = true;
    private boolean onlyWhenTyping = false;
    private String userStyle = "NATURAL";
    private String personaMode = "AUTO";
    private String userBio = "";
    private String userName = "";
    private static final android.graphics.Typeface TYPEFACE_REGULAR =
            android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.NORMAL);
    private static final android.graphics.Typeface TYPEFACE_MEDIUM =
            android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL);

    private boolean clipboardTrigger = true;
    private volatile boolean autoReplies = false;
    private String copilotStyle = "KEYBOARD_BAR"; // KEYBOARD_BAR, MINI_ORB, EDGE_HANDLE
    private boolean interviewListenTrigger = false;
    private int lastKnownImeTopPx = 0;

    // Trigger & Keyboard-Docked Obsidian AI Bar state
    private FrameLayout pillInnerVisual;
    private android.widget.ImageView pillSparkleIcon;
    private View pillEdgeCoreBar;
    private volatile long previewOverrideUntilMs = 0L;
    private final Runnable endPreviewRunnable = this::endPreview;
    private LinearLayout kbBarView;
    private LinearLayout kbBarChipsRow;
    private TextView kbBarVibeBtn;
    private WindowManager.LayoutParams kbBarParams;
    private boolean isKbBarAttached = false;
    private boolean isKbBarEvalScheduled = false;
    private boolean isKbBarInFlight = false;
    private long lastKbBarEvalMs = 0L;
    private String lastKbBarKey = "";
    private String kbBarVibe = "AUTO";
    private long lastUserTypingKeystrokeMs = 0L;
    private final List<String> cachedKbBarReplies = new ArrayList<>();
    private final java.util.Map<String, List<String>> kbBarLruCache = new java.util.LinkedHashMap<String, List<String>>(28, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(java.util.Map.Entry<String, List<String>> eldest) {
            return size() > 24;
        }
    };
    private String pendingAuroraUtteranceText = null;
    private String pendingAuroraUtteranceId = null;
    private final Runnable idleTtsShutdownRunnable = this::shutdownIdleAuroraTts;
    private final java.util.concurrent.atomic.AtomicInteger kbBarSeq = new java.util.concurrent.atomic.AtomicInteger(0);
    private final Runnable kbBarCheckRunnable = () -> {
        isKbBarEvalScheduled = false;
        evaluateKeyboardBarContent(false);
    };

    private boolean isPillAttached = false;
    private boolean isCardAttached = false;
    private boolean hasActiveDraft = false;
    private String currentPackage = "";
    private String currentContactName = "";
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
        createKeyboardBarView();
        // Lazy-deferred until first use to save ~20 MB background RAM & avoid binding TTS at boot:
        // createCardView(), createAuroraOverlayView(), and initAuroraTts() run on demand.
        updateVisualStyles();
        registerClipboardTrigger();
        registerLockStateReceiver();
        updateWristShakeSensorState();
    }

    private void ensureCardViewCreated() {
        if (cardView == null) {
            createCardView();
            updateVisualStyles();
        }
    }

    private void ensureAuroraOverlayCreated() {
        if (auroraOverlayRoot == null) {
            createAuroraOverlayView();
        }
    }

    private void shutdownIdleAuroraTts() {
        if (!isAuroraAttached && auroraTts != null) {
            try {
                auroraTts.stop();
                auroraTts.shutdown();
            } catch (Exception ignored) {}
            auroraTts = null;
            isAuroraTtsReady = false;
        }
    }

    private void ensureAuroraTtsInitialized() {
        mainHandler.removeCallbacks(idleTtsShutdownRunnable);
        if (auroraTts == null) {
            initAuroraTts();
        }
    }

    public boolean hasActiveOverlayOrRecentInput() {
        if (!isEnabled) return false;
        if (isPillAttached || isKbBarAttached || isCardAttached || isAuroraAttached) return true;
        if (!onlyWhenTyping && !"KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) return true;
        long now = System.currentTimeMillis();
        return (now - lastEditableSignalMs < 3500L) || (now - lastImeEventSignalMs < 2000L);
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
                            hideInlineNotifBanner();
                            hideKeyboardBar();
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
        if (pkg.equals(service.getPackageName())) {
            if (showOnHome) return false;
            return System.currentTimeMillis() >= previewOverrideUntilMs;
        }
        String lower = pkg.toLowerCase();
        // Home Launchers, SystemUI & Pure Non-Text Hardware Utilities
        if (lower.contains("launcher") || lower.contains("miui.home") || lower.contains("systemui")
                || lower.contains("camera") || lower.contains("deskclock") || lower.contains(".clock")
                || lower.contains("calculator") || lower.contains("incallui")
                || lower.contains("authenticator") || lower.contains("bitwarden")
                || lower.contains("1password") || lower.contains("dashlane") || lower.contains("keepass")) {
            return true;
        }
        // Banking, UPI & Payment Apps (strict security boundary)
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
        this.showOnHome = prefs.getBoolean(KEY_SHOW_ON_HOME, false);
        this.pillSize = prefs.getString(KEY_PILL_SIZE, "NORMAL");
        this.edgeSide = prefs.getString(KEY_EDGE_SIDE, "RIGHT");
        this.freeDragX = prefs.getInt(KEY_FREE_DRAG_X, -1);
        this.freeDragY = prefs.getInt(KEY_FREE_DRAG_Y, -1);
        this.autoKeyboard = prefs.getBoolean(KEY_AUTO_KEYBOARD, true);
        this.onlyWhenTyping = prefs.getBoolean(KEY_ONLY_TYPING, false);
        this.userStyle = prefs.getString(KEY_USER_STYLE, "NATURAL");
        this.personaMode = prefs.getString(KEY_PERSONA_MODE, "AUTO");
        this.userBio = prefs.getString(KEY_USER_BIO, "");
        this.userName = prefs.getString(KEY_USER_NAME, "");
        this.clipboardTrigger = prefs.getBoolean(KEY_CLIPBOARD_TRIGGER, true);
        this.autoReplies = prefs.getBoolean(KEY_AUTO_REPLIES, false);
        String rawStyle = prefs.getString(KEY_COPILOT_STYLE, "KEYBOARD_BAR");
        this.copilotStyle = "SIDE_PILL".equalsIgnoreCase(rawStyle) ? "EDGE_HANDLE" : rawStyle;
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
            boolean hadAutoReplies = autoReplies;
            loadSettingsFromPrefs();
            if (hadAutoReplies != autoReplies) {
                lastKbBarKey = "";
                if (!autoReplies) hideInlineNotifBanner();
            }
            updateVisualStyles();
            if (!isEnabled) {
                hidePill();
                hideKeyboardBar();
                hideCard();
                hideInlineNotifBanner();
            } else {
                if ("KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) hidePill();
                else hideKeyboardBar();
                syncKeyboardState(null, false);
            }
        });
    }

    private void endPreview() {
        previewOverrideUntilMs = 0L;
        if (service != null && service.getPackageName().equals(this.currentPackage)) {
            hideKeyboardBar();
            hidePill();
        }
    }

    public void previewSelectedTrigger() {
        mainHandler.post(() -> {
            loadSettingsFromPrefs();
            updateVisualStyles();
            if (!isEnabled) {
                Toast.makeText(service, "Enable Floating Copilot first", Toast.LENGTH_SHORT).show();
                return;
            }
            if (this.currentPackage == null || this.currentPackage.isEmpty()) {
                this.currentPackage = service.getPackageName();
            }
            previewOverrideUntilMs = System.currentTimeMillis() + 6500L;
            mainHandler.removeCallbacks(endPreviewRunnable);
            mainHandler.postDelayed(endPreviewRunnable, 6500L);

            DisplayMetrics dm = service.getResources().getDisplayMetrics();
            int screenH = dm.heightPixels > 0 ? dm.heightPixels : 2340;
            if ("KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) {
                hidePill();
                if (kbBarParams != null) {
                    kbBarParams.y = Math.max(dpToPx(120), screenH - dpToPx(340));
                    if (kbBarView != null && kbBarView.getParent() != null) {
                        try { windowManager.updateViewLayout(kbBarView, kbBarParams); } catch (Exception ignored) {}
                    }
                }
                if (kbBarChipsRow != null && kbBarChipsRow.getChildCount() == 0) {
                    renderKbBarReplies(java.util.Arrays.asList("Sounds good", "On my way", "Let me check"), null);
                }
                showKeyboardBar();
            } else {
                hideKeyboardBar();
                if (pillParams != null) {
                    pillParams.y = Math.max(dpToPx(140), screenH - dpToPx(380));
                    if (pillView != null && pillView.getParent() != null) {
                        try { windowManager.updateViewLayout(pillView, pillParams); } catch (Exception ignored) {}
                    }
                }
                showPill();
            }
        });
    }

    private int getMiniOrbVisualDp() {
        if ("COMPACT".equalsIgnoreCase(pillSize)) return 34;
        if ("LARGE".equalsIgnoreCase(pillSize)) return 48;
        return 40;
    }

    private int getPillWidthDp() {
        if ("MINI_ORB".equalsIgnoreCase(copilotStyle)) return getMiniOrbVisualDp() + 6;
        return 24;
    }

    private int getPillHeightDp() {
        if ("MINI_ORB".equalsIgnoreCase(copilotStyle)) return getMiniOrbVisualDp() + 6;
        if ("COMPACT".equalsIgnoreCase(pillSize)) return 48;
        if ("LARGE".equalsIgnoreCase(pillSize)) return 70;
        return 58;
    }

    private void applyEdgeTabCornerRadii(boolean isLeft) {
        int triggerAlpha = Math.max(38, Math.min(245, Math.round(pillOpacity / 100.0f * 255f)));
        GradientDrawable fresh = new GradientDrawable();
        fresh.setShape(GradientDrawable.RECTANGLE);
        if ("MINI_ORB".equalsIgnoreCase(copilotStyle)) {
            float orbRadius = dpToPx((getMiniOrbVisualDp() / 2f) + 1f);
            fresh.setCornerRadius(orbRadius);
            fresh.setColor(Color.argb(triggerAlpha, 13, 16, 23));
            fresh.setStroke(dpToPx(1.5f), Color.parseColor("#8800F2FF"));
        } else {
            float r = dpToPx(6);
            fresh.setCornerRadii(isLeft
                    ? new float[]{0, 0, r, r, r, r, 0, 0}
                    : new float[]{r, r, 0, 0, 0, 0, r, r});
            fresh.setColor(Color.argb(triggerAlpha, 13, 16, 23));
            fresh.setStroke(dpToPx(1.5f), Color.parseColor("#AA00F2FF"));
        }
        pillBgDrawable = fresh;
        if (pillInnerVisual != null) {
            pillInnerVisual.setBackground(pillBgDrawable);
            pillInnerVisual.invalidate();
        }
    }

    private void updateVisualStyles() {
        boolean isFree = "FREE".equalsIgnoreCase(edgeSide);
        boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        boolean isMiniOrb = "MINI_ORB".equalsIgnoreCase(copilotStyle);
        applyEdgeTabCornerRadii(isLeft);
        int triggerAlpha = Math.max(38, Math.min(245, Math.round(pillOpacity / 100.0f * 255f)));
        if (kbBarBgDrawable != null) {
            kbBarBgDrawable.setColor(Color.argb(Math.max(110, triggerAlpha), 13, 16, 23));
        }
        int cardOpacity = Math.max(88, Math.min(98, pillOpacity + 36));
        int cardAlpha = (int) (cardOpacity / 100.0f * 255);
        if (cardBgDrawable != null) {
            cardBgDrawable.setColor(Color.argb(cardAlpha, 13, 16, 23));
            cardBgDrawable.setStroke(dpToPx(1), Color.parseColor("#1FFFFFFF"));
        }

        int orbVisualDp = getMiniOrbVisualDp();
        if (pillInnerVisual != null) {
            FrameLayout.LayoutParams vlp = new FrameLayout.LayoutParams(
                    dpToPx(isMiniOrb ? orbVisualDp : 8),
                    dpToPx(isMiniOrb ? orbVisualDp : getPillHeightDp() - 6),
                    isMiniOrb ? Gravity.CENTER : (Gravity.CENTER_VERTICAL | (isLeft ? Gravity.START : Gravity.END))
            );
            pillInnerVisual.setLayoutParams(vlp);
        }
        if (pillSparkleIcon != null) {
            pillSparkleIcon.setVisibility(isMiniOrb ? View.VISIBLE : View.GONE);
        }
        if (pillEdgeCoreBar != null) {
            pillEdgeCoreBar.setVisibility(isMiniOrb ? View.GONE : View.VISIBLE);
        }

        if (pillParams != null) {
            pillParams.width = dpToPx(getPillWidthDp());
            pillParams.height = dpToPx(getPillHeightDp());
            if (isFree) {
                pillParams.gravity = Gravity.TOP | Gravity.START;
                if (freeDragX >= 0) pillParams.x = freeDragX;
                if (freeDragY >= 0) pillParams.y = freeDragY;
            } else {
                pillParams.gravity = Gravity.TOP | (isLeft ? Gravity.START : Gravity.END);
                pillParams.x = isMiniOrb ? dpToPx(8) : 0;
            }
            if (pillView != null && pillView.getParent() != null) {
                isPillAttached = true;
                try {
                    windowManager.updateViewLayout(pillView, pillParams);
                } catch (Exception ignored) {}
            }
        }
    }

    private void scheduleAutoHide() {
        mainHandler.removeCallbacks(autoHideRunnable);
        if (timeoutSec > 0 && !isCardAttached && !"KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) {
            mainHandler.postDelayed(autoHideRunnable, timeoutSec * 1000L);
        }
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
            boolean anyOverlayUp = isPillAttached || isKbBarAttached || isCardAttached
                    || (pillView != null && pillView.getParent() != null)
                    || (kbBarView != null && kbBarView.getParent() != null);
            if (!anyOverlayUp && (System.currentTimeMillis() - lastEditableSignalMs > 2500L)) {
                return;
            }
            syncKeyboardState(null, false);
            if (isPillAttached || isKbBarAttached || (System.currentTimeMillis() - lastEditableSignalMs <= 2500L)) {
                mainHandler.postDelayed(this, 700L);
            }
        }
    };

    private final Runnable followup140Runnable = () -> syncKeyboardState(null, false);
    private final Runnable followup450Runnable = () -> syncKeyboardState(null, false);

    private void scheduleFollowupSync() {
        mainHandler.removeCallbacks(followup140Runnable);
        mainHandler.removeCallbacks(followup450Runnable);
        mainHandler.postDelayed(followup140Runnable, 140L);
        mainHandler.postDelayed(followup450Runnable, 450L);
    }

    public void onAccessibilitySignal(int eventType, String evtPkg, boolean isEditableSignal) {
        long now = System.currentTimeMillis();
        if (eventType == android.view.accessibility.AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED) {
            lastUserTypingKeystrokeMs = now;
            if (isKbBarAttached && "KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) {
                scheduleKeyboardBarEval();
            }
        }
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
                hideKeyboardBar();
                hideCard();
                return;
            }

            long now = System.currentTimeMillis();
            if (now < previewOverrideUntilMs && service.getPackageName().equals(currentPackage)) {
                return;
            }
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
                                if (!wPkg.equals(service.getPackageName())) {
                                    if (detectedAppPkg.isEmpty() || w.isActive() || w.isFocused()) {
                                        detectedAppPkg = wPkg;
                                    }
                                    if (primaryAppBounds.isEmpty() || w.isActive() || w.isFocused()) {
                                        primaryAppBounds.set(wb);
                                    }
                                } else if (detectedAppPkg.isEmpty() && MainActivity.isIrisHomeResumed && (w.isActive() || w.isFocused())) {
                                    detectedAppPkg = wPkg;
                                }
                            }
                        } else if (type == AccessibilityWindowInfo.TYPE_APPLICATION && wb.height() > dpToPx(200) && (w.isActive() || w.isFocused())) {
                            if (primaryAppBounds.isEmpty()) {
                                primaryAppBounds.set(wb);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}

            // Sensor 3: Active application window bottom compressed by adjustResize keyboard (works even with Samsung MultiWindow / Edge Panels)
            if (!realImeWindowOpen && !primaryAppBounds.isEmpty()) {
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
                        if (focusedEditBounds.bottom > dpToPx(120) && editBottomGap > dpToPx(165) && focusedEditBounds.top > (screenHeight / 3)) {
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

            // Sensor 5: Detect transition when real IME window closes so bar/pill hides immediately
            if (realImeWindowOpen) {
                wasRealImeWindowOpen = true;
            } else if (wasRealImeWindowOpen) {
                wasRealImeWindowOpen = false;
                lastEditableSignalMs = 0L;
                lastImeEventSignalMs = 0L;
            }

            boolean recentEditableOrImeSignal =
                    (hasFocusedEditableNode && (now - lastEditableSignalMs < 3500L))
                    || (now - lastImeEventSignalMs < 1600L);

            boolean keyboardActive = realImeWindowOpen
                    || adjustedAppWindowForIme
                    || focusedEditableAboveIme
                    || recentEditableOrImeSignal;

            if (keyboardActive) {
                notificationShadeOpen = false;
            }

            if (notificationShadeOpen || currentPackage.isEmpty() || !isCopilotTargetApp(currentPackage)) {
                hidePill();
                hideKeyboardBar();
                if (notificationShadeOpen || currentPackage.equals(service.getPackageName())) {
                    hideCard();
                }
                return;
            }

            if (keyboardActive) {
                int refTop = imeBounds.top > dpToPx(160)
                        ? imeBounds.top
                        : (focusedEditBounds.top > dpToPx(160) ? focusedEditBounds.top : (screenHeight - dpToPx(310)));
                lastKnownImeTopPx = refTop;

                // Keep open Copilot Sheet anchored cleanly right above the keyboard
                if (isCardAttached && cardParams != null && !"INTERVIEW".equalsIgnoreCase(personaMode)) {
                    int bottomOffset = Math.max(dpToPx(12), screenHeight - refTop + dpToPx(8));
                    if (Math.abs(cardParams.y - bottomOffset) > dpToPx(8)) {
                        cardParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                        cardParams.y = bottomOffset;
                        try { windowManager.updateViewLayout(cardView, cardParams); } catch (Exception ignored) {}
                    }
                }

                // Determine whether focusedEditBounds is a bottom chat typing bar right above the keyboard
                boolean isBottomChatInput = focusedEditBounds.top > dpToPx(200)
                        && (imeBounds.top <= 0 || (focusedEditBounds.top < imeBounds.top && (imeBounds.top - focusedEditBounds.top) <= dpToPx(130)));
                int anchorTop = isBottomChatInput
                        ? focusedEditBounds.top
                        : (imeBounds.top > dpToPx(160) ? imeBounds.top : (screenHeight - dpToPx(320)));

                if ("KEYBOARD_BAR".equalsIgnoreCase(copilotStyle) && !isCardAttached && !isAuroraAttached) {
                    hidePill();
                    int barY = Math.max(dpToPx(72), anchorTop - dpToPx(48));
                    if (kbBarParams != null && Math.abs(kbBarParams.y - barY) > dpToPx(4)) {
                        kbBarParams.y = barY;
                        if (kbBarView != null && kbBarView.getParent() != null) {
                            try { windowManager.updateViewLayout(kbBarView, kbBarParams); } catch (Exception ignored) {}
                        }
                    }
                    showKeyboardBar();
                    scheduleKeyboardBarEval();
                } else {
                    hideKeyboardBar();
                    if (!isCardAttached && pillParams != null && !("FREE".equalsIgnoreCase(edgeSide) && freeDragY >= 0)) {
                        int offsetDp = "MINI_ORB".equalsIgnoreCase(copilotStyle) ? 54 : 84;
                        int targetY = Math.max(dpToPx(84), anchorTop - dpToPx(offsetDp));
                        if (Math.abs(pillParams.y - targetY) > dpToPx(6)) {
                            pillParams.y = targetY;
                            if (pillView != null && pillView.getParent() != null) {
                                try { windowManager.updateViewLayout(pillView, pillParams); } catch (Exception ignored) {}
                            }
                        }
                    }
                    if (!isCardAttached) showPill();
                }
                mainHandler.removeCallbacks(keyboardWatchRunnable);
                mainHandler.postDelayed(keyboardWatchRunnable, 700L);
            } else {
                lastKnownImeTopPx = 0;
                mainHandler.removeCallbacks(keyboardWatchRunnable);
                hideKeyboardBar();
                if (!onlyWhenTyping && !"KEYBOARD_BAR".equalsIgnoreCase(copilotStyle) && !isCardAttached && !isAuroraAttached) {
                    if (pillParams != null && !("FREE".equalsIgnoreCase(edgeSide) && freeDragY >= 0)) {
                        int idleY = Math.max(dpToPx(160), (int) (screenHeight * 0.44f));
                        if (Math.abs(pillParams.y - idleY) > dpToPx(12)) {
                            pillParams.y = idleY;
                            if (pillView != null && pillView.getParent() != null) {
                                try { windowManager.updateViewLayout(pillView, pillParams); } catch (Exception ignored) {}
                            }
                        }
                    }
                    showPill();
                } else {
                    hidePill();
                }
                if (isCardAttached && cardParams != null && !"INTERVIEW".equalsIgnoreCase(personaMode)) {
                    int restingBottom = dpToPx(18);
                    if (Math.abs(cardParams.y - restingBottom) > dpToPx(8)) {
                        cardParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                        cardParams.y = restingBottom;
                        try { windowManager.updateViewLayout(cardView, cardParams); } catch (Exception ignored) {}
                    }
                }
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
            if (!showOnHome || onlyWhenTyping || "KEYBOARD_BAR".equalsIgnoreCase(copilotStyle)) {
                hidePill();
            } else {
                syncKeyboardState(service.getPackageName(), false);
            }
            hideKeyboardBar();
            hideCard();
            hideInlineNotifBanner();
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
        putKey(editor, KEY_API_KEY, apiKey);
        putKey(editor, KEY_GEMINI_KEY, geminiKey);
        putKey(editor, KEY_GROQ_KEY, groqKey);
        if (model != null && !model.isEmpty()) editor.putString(KEY_MODEL, model);
        if (groqModel != null && !groqModel.isEmpty()) editor.putString(KEY_GROQ_MODEL, groqModel);
        editor.apply();
    }

    static void syncNvidia(Context context, String key, String models) {
        SharedPreferences.Editor editor = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        putKey(editor, KEY_NVIDIA_KEY, key);
        if (models != null && !models.isEmpty()) editor.putString(KEY_NVIDIA_MODELS, models);
        editor.apply();
    }

    private static void putKey(SharedPreferences.Editor editor, String name, String key) {
        if (key == null || key.isEmpty()) return;
        String encrypted = IrisKeystorePlugin.encryptNative(key);
        if (encrypted.isEmpty()) Log.w(TAG, "Could not encrypt " + name + ", keeping the saved one");
        else editor.putString(name, encrypted);
    }

    static void encryptPlainKeys(SharedPreferences prefs) {
        SharedPreferences.Editor editor = null;
        for (String name : new String[]{KEY_API_KEY, KEY_GEMINI_KEY, KEY_GROQ_KEY}) {
            String saved = prefs.getString(name, "");
            if (saved.isEmpty() || saved.startsWith(IrisKeystorePlugin.NATIVE_ENC_PREFIX)) continue;
            if (editor == null) editor = prefs.edit();
            putKey(editor, name, saved);
        }
        if (editor != null) editor.apply();
    }

    static void clearKeys(Context context, boolean gemini, boolean groq, boolean nvidia) {
        SharedPreferences.Editor editor = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        if (gemini) editor.remove(KEY_GEMINI_KEY);
        if (groq) editor.remove(KEY_GROQ_KEY);
        if (nvidia) editor.remove(KEY_NVIDIA_KEY);
        if (gemini || groq) editor.remove(KEY_API_KEY);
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
        boolean isMiniOrb = "MINI_ORB".equalsIgnoreCase(copilotStyle);

        pillInnerVisual = new FrameLayout(service);
        applyEdgeTabCornerRadii(isLeft);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            pillInnerVisual.setElevation(dpToPx(10));
        }

        pillSparkleIcon = CopilotVectorIcons.iconView(
                service, CopilotVectorIcons.IconType.SPARKLE, 18f, Color.parseColor("#00F2FF"));
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(dpToPx(18), dpToPx(18), Gravity.CENTER);
        pillSparkleIcon.setVisibility(isMiniOrb ? View.VISIBLE : View.GONE);
        pillInnerVisual.addView(pillSparkleIcon, iconLp);

        pillEdgeCoreBar = new View(service);
        GradientDrawable coreBg = new GradientDrawable();
        coreBg.setCornerRadius(dpToPx(2));
        coreBg.setColor(Color.parseColor("#00F2FF"));
        pillEdgeCoreBar.setBackground(coreBg);
        pillEdgeCoreBar.setVisibility(isMiniOrb ? View.GONE : View.VISIBLE);
        pillInnerVisual.addView(pillEdgeCoreBar, new FrameLayout.LayoutParams(dpToPx(2.5f), dpToPx(24), Gravity.CENTER));

        // Keep pillIconText bound as an invisible anchor
        pillIconText = new TextView(service);
        pillIconText.setText("");
        pillIconText.setVisibility(View.GONE);
        frame.addView(pillIconText, new FrameLayout.LayoutParams(1, 1));

        FrameLayout.LayoutParams innerLp = new FrameLayout.LayoutParams(
                dpToPx(isMiniOrb ? 40 : 8),
                dpToPx(isMiniOrb ? 40 : getPillHeightDp() - 6),
                isMiniOrb ? Gravity.CENTER : (Gravity.CENTER_VERTICAL | (isLeft ? Gravity.START : Gravity.END))
        );
        frame.addView(pillInnerVisual, innerLp);

        pillParams = new WindowManager.LayoutParams(
                wPx, hPx,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        pillParams.gravity = isLeft ? (Gravity.TOP | Gravity.START) : (Gravity.TOP | Gravity.END);
        pillParams.x = isMiniOrb ? dpToPx(8) : 0;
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
                            if ("FREE".equalsIgnoreCase(edgeSide)) {
                                freeDragX = pillParams.x;
                                freeDragY = pillParams.y;
                                SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                                prefs.edit().putInt(KEY_FREE_DRAG_X, freeDragX).putInt(KEY_FREE_DRAG_Y, freeDragY).apply();
                            } else {
                                pillParams.x = "MINI_ORB".equalsIgnoreCase(copilotStyle) ? dpToPx(8) : 0;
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
        layout.setPadding(dpToPx(16), dpToPx(10), dpToPx(16), dpToPx(14));

        cardBgDrawable = new GradientDrawable();
        cardBgDrawable.setShape(GradientDrawable.RECTANGLE);
        cardBgDrawable.setCornerRadius(dpToPx(24));
        cardBgDrawable.setColor(Color.parseColor("#F50D1017"));
        cardBgDrawable.setStroke(dpToPx(1), Color.parseColor("#1FFFFFFF"));
        layout.setBackground(cardBgDrawable);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            layout.setElevation(dpToPx(22));
        }

        // Top Sheet Handle
        LinearLayout dragHandleContainer = new LinearLayout(service);
        dragHandleContainer.setOrientation(LinearLayout.VERTICAL);
        dragHandleContainer.setGravity(Gravity.CENTER_HORIZONTAL);
        dragHandleContainer.setPadding(0, dpToPx(2), 0, dpToPx(8));

        View dragPill = new View(service);
        GradientDrawable dragPillBg = new GradientDrawable();
        dragPillBg.setShape(GradientDrawable.RECTANGLE);
        dragPillBg.setCornerRadius(dpToPx(2.5f));
        dragPillBg.setColor(Color.parseColor("#33FFFFFF"));
        dragPill.setBackground(dragPillBg);
        dragHandleContainer.addView(dragPill, new LinearLayout.LayoutParams(dpToPx(36), dpToPx(4)));
        layout.addView(dragHandleContainer);

        // Clean Executive Header Row: [Sparkle Icon] [IRIS Copilot + Subtitle] [Mode Pill] [Refresh] [Close]
        LinearLayout header = new LinearLayout(service);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        FrameLayout brandBadge = new FrameLayout(service);
        GradientDrawable brandBg = new GradientDrawable();
        brandBg.setCornerRadius(dpToPx(10));
        brandBg.setColor(Color.parseColor("#1A00F2FF"));
        brandBg.setStroke(dpToPx(1), Color.parseColor("#3800F2FF"));
        brandBadge.setBackground(brandBg);
        android.widget.ImageView sparkleIv = CopilotVectorIcons.iconView(
                service, CopilotVectorIcons.IconType.SPARKLE, 15f, Color.parseColor("#00F2FF"));
        brandBadge.addView(sparkleIv, new FrameLayout.LayoutParams(dpToPx(15), dpToPx(15), Gravity.CENTER));
        LinearLayout.LayoutParams brandLp = new LinearLayout.LayoutParams(dpToPx(30), dpToPx(30));
        brandLp.setMarginEnd(dpToPx(10));
        header.addView(brandBadge, brandLp);

        LinearLayout titleCol = new LinearLayout(service);
        titleCol.setOrientation(LinearLayout.VERTICAL);
        cardTitle = new TextView(service);
        cardTitle.setText("IRIS Copilot");
        cardTitle.setTextColor(Color.WHITE);
        cardTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        cardTitle.setTypeface(TYPEFACE_MEDIUM);
        cardTitle.setSingleLine(true);
        titleCol.addView(cardTitle);

        cardSubTitle = new TextView(service);
        cardSubTitle.setText("Ready");
        cardSubTitle.setTextColor(Color.parseColor("#8E9BAE"));
        cardSubTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        cardSubTitle.setTypeface(TYPEFACE_REGULAR);
        cardSubTitle.setSingleLine(true);
        cardSubTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        cardSubTitle.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            if (contextPreviewView != null) {
                boolean show = contextPreviewView.getVisibility() != View.VISIBLE;
                contextPreviewView.setVisibility(show ? View.VISIBLE : View.GONE);
            }
        });
        titleCol.addView(cardSubTitle);
        header.addView(titleCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // Clean Mode Pill (Auto / Interview / Study)
        modeBadgeView = new TextView(service);
        modeBadgeView.setText("Auto");
        modeBadgeView.setTextColor(Color.parseColor("#00F2FF"));
        modeBadgeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        modeBadgeView.setTypeface(TYPEFACE_MEDIUM);
        modeBadgeView.setPadding(dpToPx(10), dpToPx(4), dpToPx(10), dpToPx(4));
        GradientDrawable modeBg = new GradientDrawable();
        modeBg.setCornerRadius(dpToPx(12));
        modeBg.setColor(Color.parseColor("#1600F2FF"));
        modeBg.setStroke(dpToPx(1), Color.parseColor("#3800F2FF"));
        modeBadgeView.setBackground(modeBg);
        modeBadgeView.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            cyclePersonaMode();
        });
        header.addView(modeBadgeView);

        // Vector Refresh Icon Button
        FrameLayout refreshBtn = createVectorCircleButton(CopilotVectorIcons.IconType.REFRESH, 15f, "#94A3B8");
        LinearLayout.LayoutParams refLp = new LinearLayout.LayoutParams(dpToPx(30), dpToPx(30));
        refLp.setMarginStart(dpToPx(6));
        refreshBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            deepScanBuffer.clear();
            refreshContext();
            runContextualDefaultAction();
        });
        header.addView(refreshBtn, refLp);

        // Vector Close Icon Button
        FrameLayout closeBtn = createVectorCircleButton(CopilotVectorIcons.IconType.CLOSE, 14f, "#94A3B8");
        LinearLayout.LayoutParams clsLp = new LinearLayout.LayoutParams(dpToPx(30), dpToPx(30));
        clsLp.setMarginStart(dpToPx(4));
        closeBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            hideCard();
        });
        header.addView(closeBtn, clsLp);

        LinearLayout.LayoutParams hdrLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hdrLp.bottomMargin = dpToPx(10);
        layout.addView(header, hdrLp);

        // Drag support on top handle + header title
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
                        int dy = (int) (event.getRawY() - initialTouchY);
                        boolean bottomAnchored = (cardParams.gravity & Gravity.VERTICAL_GRAVITY_MASK) == Gravity.BOTTOM;
                        cardParams.x = initialX + (int) (event.getRawX() - initialTouchX);
                        cardParams.y = Math.max(dpToPx(8), bottomAnchored ? (initialY - dy) : (initialY + dy));
                        if (isCardAttached && cardView != null) {
                            windowManager.updateViewLayout(cardView, cardParams);
                        }
                        return true;
                }
                return false;
            }
        };
        dragHandleContainer.setOnTouchListener(cardDragListener);
        titleCol.setOnTouchListener(cardDragListener);

        // Collapsible Live Context Preview Box (Clean Subtle Slate)
        contextPreviewView = new TextView(service);
        contextPreviewView.setTextColor(Color.parseColor("#CBD5E1"));
        contextPreviewView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        contextPreviewView.setTypeface(TYPEFACE_REGULAR);
        contextPreviewView.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));
        contextPreviewView.setMaxLines(5);
        GradientDrawable previewBg = new GradientDrawable();
        previewBg.setCornerRadius(dpToPx(12));
        previewBg.setColor(Color.parseColor("#12FFFFFF"));
        previewBg.setStroke(dpToPx(1), Color.parseColor("#1FFFFFFF"));
        contextPreviewView.setBackground(previewBg);
        contextPreviewView.setVisibility(View.GONE);
        LinearLayout.LayoutParams prevLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        prevLp.setMargins(0, 0, 0, dpToPx(8));
        layout.addView(contextPreviewView, prevLp);

        // Detected Smart Entities + Clipboard Strip
        entitiesScroll = new HorizontalScrollView(service);
        entitiesScroll.setHorizontalScrollBarEnabled(false);
        entitiesScroll.setVisibility(View.GONE);
        entitiesBar = new LinearLayout(service);
        entitiesBar.setOrientation(LinearLayout.HORIZONTAL);
        entitiesBar.setPadding(0, 0, 0, dpToPx(8));
        entitiesScroll.addView(entitiesBar);
        layout.addView(entitiesScroll);

        // Segmented Action Switcher Bar
        quickActionsBar = new LinearLayout(service);
        quickActionsBar.setOrientation(LinearLayout.HORIZONTAL);
        quickActionsBar.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable segBg = new GradientDrawable();
        segBg.setCornerRadius(dpToPx(14));
        segBg.setColor(Color.parseColor("#10FFFFFF"));
        segBg.setStroke(dpToPx(1), Color.parseColor("#18FFFFFF"));
        quickActionsBar.setBackground(segBg);
        quickActionsBar.setPadding(dpToPx(3), dpToPx(3), dpToPx(3), dpToPx(3));
        layout.addView(quickActionsBar);

        // Clean Expandable Secondary Tools Grid
        moreToolsGrid = new LinearLayout(service);
        moreToolsGrid.setOrientation(LinearLayout.VERTICAL);
        moreToolsGrid.setPadding(0, dpToPx(8), 0, dpToPx(2));
        moreToolsGrid.setVisibility(View.GONE);
        buildMoreToolsGrid();
        layout.addView(moreToolsGrid);

        // Segmented Tone Filter Strip (Zero emojis — clean executive labels)
        replyFilterScroll = new HorizontalScrollView(service);
        replyFilterScroll.setHorizontalScrollBarEnabled(false);
        replyFilterScroll.setPadding(0, dpToPx(8), 0, dpToPx(2));
        replyFilterScroll.setVisibility(View.GONE);

        replyFilterRow = new LinearLayout(service);
        replyFilterRow.setOrientation(LinearLayout.HORIZONTAL);
        String[][] filters = new String[][]{
                {"AUTO", "Natural"},
                {"WITTY", "Witty"},
                {"POLITE", "Professional"},
                {"SHORT", "Concise"},
                {"CASUAL", "Friendly"},
                {"DETAILED", "Detailed"},
                {"YES", "Agree"},
                {"NO", "Decline"},
                {"LATER", "Defer"}
        };
        replyFilterChipViews.clear();
        for (String[] f : filters) {
            final String fKey = f[0];
            TextView chip = new TextView(service);
            chip.setText(f[1]);
            chip.setTag(fKey);
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
            chip.setTypeface(TYPEFACE_MEDIUM);
            chip.setPadding(dpToPx(12), dpToPx(5), dpToPx(12), dpToPx(5));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMargins(0, 0, dpToPx(6), 0);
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

        // Smooth 3-Bar Shimmer Skeleton Loader (replaces text spinner)
        loadingIndicator = CopilotVectorIcons.createSkeletonLoader(service);
        loadingIndicator.setVisibility(View.GONE);
        layout.addView(loadingIndicator);

        // Results Scroll Container
        ScrollView resultsScroll = new ScrollView(service) {
            @Override
            protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
                int maxHeightPx = dpToPx(250);
                int cappedHeightSpec = MeasureSpec.makeMeasureSpec(maxHeightPx, MeasureSpec.AT_MOST);
                super.onMeasure(widthMeasureSpec, cappedHeightSpec);
            }
        };
        resultsScroll.setVerticalScrollBarEnabled(false);
        resultsContainer = new LinearLayout(service);
        resultsContainer.setOrientation(LinearLayout.VERTICAL);
        resultsContainer.setPadding(0, dpToPx(8), 0, 0);
        resultsScroll.addView(resultsContainer);
        layout.addView(resultsScroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // Sleek Capsule Input Bar with Vector Mic, Vision & Send Icons
        LinearLayout inputBar = new LinearLayout(service);
        inputBar.setOrientation(LinearLayout.HORIZONTAL);
        inputBar.setGravity(Gravity.CENTER_VERTICAL);
        inputBar.setPadding(dpToPx(12), dpToPx(5), dpToPx(6), dpToPx(5));
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setCornerRadius(dpToPx(18));
        inputBg.setColor(Color.parseColor("#14FFFFFF"));
        inputBg.setStroke(dpToPx(1), Color.parseColor("#24FFFFFF"));
        inputBar.setBackground(inputBg);
        LinearLayout.LayoutParams inputBarLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        inputBarLp.setMargins(0, dpToPx(10), 0, 0);

        customQuestionInput = new EditText(service);
        customQuestionInput.setHint("Ask AI or describe what to write...");
        customQuestionInput.setHintTextColor(Color.parseColor("#78909C"));
        customQuestionInput.setTextColor(Color.WHITE);
        customQuestionInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        customQuestionInput.setTypeface(TYPEFACE_REGULAR);
        customQuestionInput.setBackgroundColor(Color.TRANSPARENT);
        customQuestionInput.setPadding(dpToPx(2), dpToPx(6), dpToPx(6), dpToPx(6));
        customQuestionInput.setSingleLine(true);
        customQuestionInput.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_DOWN) {
                enableKeyboardFocus();
            }
            return false;
        });
        inputBar.addView(customQuestionInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // Vector Voice Mic Button (uses compound drawable so voiceMicBtn stays a TextView)
        voiceMicBtn = new TextView(service);
        voiceMicBtn.setText("");
        voiceMicBtn.setGravity(Gravity.CENTER);
        voiceMicBtn.setPadding(dpToPx(7), dpToPx(6), dpToPx(7), dpToPx(6));
        setVoiceMicListeningState(false);
        voiceMicBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            interviewListenTrigger = false;
            toggleVoiceComposeRecognition();
        });
        inputBar.addView(voiceMicBtn);

        // Vector Vision Scan Button
        FrameLayout visionBtn = createVectorCircleButton(CopilotVectorIcons.IconType.VISION, 16f, "#94A3B8");
        LinearLayout.LayoutParams visLp = new LinearLayout.LayoutParams(dpToPx(32), dpToPx(32));
        visLp.setMarginEnd(dpToPx(4));
        visionBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            String effMode = !"AUTO".equalsIgnoreCase(personaMode) ? personaMode.toUpperCase() : currentScreenMode;
            performVisionScan(effMode);
        });
        inputBar.addView(visionBtn, visLp);

        // Vector Send Action Button
        FrameLayout sendPromptBtn = new FrameLayout(service);
        GradientDrawable sendBtnBg = new GradientDrawable();
        sendBtnBg.setCornerRadius(dpToPx(14));
        sendBtnBg.setColor(Color.parseColor("#00F2FF"));
        sendPromptBtn.setBackground(sendBtnBg);
        android.widget.ImageView sendIv = CopilotVectorIcons.iconView(
                service, CopilotVectorIcons.IconType.SEND, 15f, Color.parseColor("#061018"));
        sendPromptBtn.addView(sendIv, new FrameLayout.LayoutParams(dpToPx(15), dpToPx(15), Gravity.CENTER));
        sendPromptBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            submitUnifiedInput();
        });
        inputBar.addView(sendPromptBtn, new LinearLayout.LayoutParams(dpToPx(32), dpToPx(32)));

        layout.addView(inputBar, inputBarLp);

        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int innerWidth = Math.min(dpToPx(392), dm.widthPixels - dpToPx(20));

        this.cardInnerLayout = layout;
        FrameLayout cardArena = new FrameLayout(service);
        cardArena.setClipChildren(false);
        cardArena.setClipToPadding(false);
        cardArena.setBackgroundColor(Color.TRANSPARENT);
        cardArena.setPadding(dpToPx(10), dpToPx(10), dpToPx(10), dpToPx(6));

        FrameLayout.LayoutParams innerLp = new FrameLayout.LayoutParams(
                innerWidth,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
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
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        cardParams.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN;
        cardParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        cardParams.x = 0;
        cardParams.y = dpToPx(18);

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

    private FrameLayout createVectorCircleButton(CopilotVectorIcons.IconType iconType, float iconDp, String hexColor) {
        FrameLayout box = new FrameLayout(service);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dpToPx(15));
        bg.setColor(Color.parseColor("#12FFFFFF"));
        box.setBackground(bg);
        android.widget.ImageView iv = CopilotVectorIcons.iconView(service, iconType, iconDp, Color.parseColor(hexColor));
        box.addView(iv, new FrameLayout.LayoutParams(dpToPx(iconDp), dpToPx(iconDp), Gravity.CENTER));
        return box;
    }

    private void setVoiceMicListeningState(boolean listening) {
        if (voiceMicBtn == null) return;
        int color = Color.parseColor(listening ? "#FF5252" : "#94A3B8");
        android.graphics.drawable.Drawable mic = CopilotVectorIcons.create(
                service, CopilotVectorIcons.IconType.MIC, 16f, color);
        mic.setBounds(0, 0, dpToPx(16), dpToPx(16));
        voiceMicBtn.setCompoundDrawables(mic, null, null, null);
    }

    private void buildMoreToolsGrid() {
        if (moreToolsGrid == null) return;
        moreToolsGrid.removeAllViews();

        String[][][] rows = new String[][][]{
                {{"Summarize", "SUMMARIZE"}, {"Extract Key Info", "EXTRACT"}},
                {{"Fact Check", "FACT_CHECK"}, {"Scam & Link Check", "SCAM_CHECK"}},
                {{"Deep Scroll Scan", "DEEP_SCAN"}, {"Polish Draft", "REWRITE"}},
                {{"Solve Problem", "STUDENT_SOLVE"}, {"Study Flashcards", "STUDENT_FLASHCARDS"}},
                {{"Explain Simply", "STUDENT_ELI5"}, {"STAR Interview", "INTERVIEW_STAR"}},
                {{"Technical Code", "INTERVIEW_CODE"}, {"Translate", "TRANSLATE"}}
        };

        for (String[][] rowDef : rows) {
            LinearLayout row = new LinearLayout(service);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, 0, 0, dpToPx(5));
            for (String[] item : rowDef) {
                final String label = item[0];
                final String act = item[1];
                TextView btn = new TextView(service);
                btn.setText(label);
                btn.setTextColor(Color.parseColor("#E2E8F0"));
                btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                btn.setTypeface(TYPEFACE_MEDIUM);
                btn.setGravity(Gravity.CENTER);
                btn.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));

                GradientDrawable bg = new GradientDrawable();
                bg.setCornerRadius(dpToPx(12));
                bg.setColor(Color.parseColor("#12FFFFFF"));
                bg.setStroke(dpToPx(1), Color.parseColor("#1FFFFFFF"));
                btn.setBackground(bg);

                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                lp.setMargins(dpToPx(3), 0, dpToPx(3), 0);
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
            Toast.makeText(service, "Interview Teleprompter Mode", Toast.LENGTH_SHORT).show();
        } else if ("STUDENT".equalsIgnoreCase(personaMode)) {
            Toast.makeText(service, "Study & Problem Solver Mode", Toast.LENGTH_SHORT).show();
        } else {
            Toast.makeText(service, "Auto Context Mode", Toast.LENGTH_SHORT).show();
        }
        updateModeBadgeAndActions();
    }

    private void updateModeBadgeAndActions() {
        String effectiveMode = !"AUTO".equalsIgnoreCase(personaMode) ? personaMode.toUpperCase() : currentScreenMode;
        if (modeBadgeView != null) {
            GradientDrawable modeBg = new GradientDrawable();
            modeBg.setCornerRadius(dpToPx(12));
            if ("INTERVIEW".equals(effectiveMode)) {
                modeBadgeView.setText("Interview");
                modeBadgeView.setTextColor(Color.parseColor("#34D399"));
                modeBg.setColor(Color.parseColor("#1810B981"));
                modeBg.setStroke(dpToPx(1), Color.parseColor("#4410B981"));
            } else if ("STUDENT".equals(effectiveMode)) {
                modeBadgeView.setText("Study");
                modeBadgeView.setTextColor(Color.parseColor("#FBBF24"));
                modeBg.setColor(Color.parseColor("#18F59E0B"));
                modeBg.setStroke(dpToPx(1), Color.parseColor("#44F59E0B"));
            } else {
                String niceLabel = "CHAT".equals(effectiveMode) ? "Chat"
                        : "EMAIL".equals(effectiveMode) ? "Mail"
                        : "BROWSER".equals(effectiveMode) ? "Web"
                        : "Auto";
                modeBadgeView.setText(niceLabel);
                modeBadgeView.setTextColor(Color.parseColor("#00F2FF"));
                modeBg.setColor(Color.parseColor("#1600F2FF"));
                modeBg.setStroke(dpToPx(1), Color.parseColor("#3800F2FF"));
            }
            modeBadgeView.setBackground(modeBg);
        }
        rebuildActionPillsForMode(effectiveMode);
    }

    private void rebuildActionPillsForMode(String mode) {
        if (quickActionsBar == null) return;
        quickActionsBar.removeAllViews();

        if ("INTERVIEW".equals(mode)) {
            quickActionsBar.addView(createActionPill("Listen Q", true, v -> startInterviewVoiceCatcher()));
            quickActionsBar.addView(createActionPill("Teleprompter", false, v -> executeAction("INTERVIEW_ANSWER")));
            quickActionsBar.addView(createActionPill("STAR", false, v -> executeAction("INTERVIEW_STAR")));
        } else if ("STUDENT".equals(mode)) {
            quickActionsBar.addView(createActionPill("Solve", true, v -> executeAction("STUDENT_SOLVE")));
            quickActionsBar.addView(createActionPill("Explain", false, v -> executeAction("STUDENT_ELI5")));
            quickActionsBar.addView(createActionPill("Cards", false, v -> executeAction("STUDENT_FLASHCARDS")));
        } else if ("BROWSER".equals(mode)) {
            quickActionsBar.addView(createActionPill("Summarize", true, v -> executeAction("SUMMARIZE")));
            quickActionsBar.addView(createActionPill("Explain", false, v -> executeAction("EXPLAIN")));
            quickActionsBar.addView(createActionPill("Translate", false, v -> executeAction("TRANSLATE")));
        } else {
            boolean draftMode = hasActiveDraft;
            quickActionsBar.addView(createActionPill("Reply", !draftMode, v -> executeAction("REPLY")));
            quickActionsBar.addView(createActionPill("Rewrite", draftMode, v -> executeAction("REWRITE")));
            quickActionsBar.addView(createActionPill("Translate", false, v -> executeAction("TRANSLATE")));
        }

        quickActionsBar.addView(createActionPill("More", false, v -> {
            if (moreToolsGrid != null) {
                boolean show = moreToolsGrid.getVisibility() != View.VISIBLE;
                moreToolsGrid.setVisibility(show ? View.VISIBLE : View.GONE);
            }
        }));
    }

    private View createActionPill(String title, boolean primary, View.OnClickListener onClick) {
        TextView tv = new TextView(service);
        tv.setText(title);
        tv.setTextColor(primary ? Color.parseColor("#061018") : Color.parseColor("#CBD5E1"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        tv.setTypeface(TYPEFACE_MEDIUM);
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(dpToPx(8), dpToPx(7), dpToPx(8), dpToPx(7));

        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setCornerRadius(dpToPx(11));
        pillBg.setColor(primary ? Color.parseColor("#00F2FF") : Color.TRANSPARENT);
        tv.setBackground(pillBg);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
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
            chipBg.setCornerRadius(dpToPx(14));
            chipBg.setColor(active ? Color.parseColor("#2400F2FF") : Color.parseColor("#0FFFFFFF"));
            chipBg.setStroke(dpToPx(1), active ? Color.parseColor("#8800F2FF") : Color.parseColor("#1AFFFFFF"));
            chip.setBackground(chipBg);
            chip.setTextColor(active ? Color.parseColor("#00F2FF") : Color.parseColor("#94A3B8"));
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
                setVoiceMicListeningState(false);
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
                        setVoiceMicListeningState(false);
                    }
                    @Override public void onError(int error) {
                        isVoiceListening = false;
                        interviewListenTrigger = false;
                        setVoiceMicListeningState(false);
                    }
                    @Override
                    public void onResults(Bundle results) {
                        isVoiceListening = false;
                        setVoiceMicListeningState(false);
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
            setVoiceMicListeningState(true);
            Toast.makeText(service, interviewListenTrigger ? "Listening to question..." : "Speak now...", Toast.LENGTH_SHORT).show();
            speechRecognizer.startListening(intent);
        } catch (Exception e) {
            isVoiceListening = false;
            interviewListenTrigger = false;
            setVoiceMicListeningState(false);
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
        final View target = pillInnerVisual != null ? pillInnerVisual : pillView;
        if (target == null) return;
        stopPillSpring();

        final boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
        boolean isMiniOrb = "MINI_ORB".equalsIgnoreCase(copilotStyle);
        target.setPivotX(isMiniOrb ? dpToPx(20) : (isLeft ? 0f : dpToPx(8)));
        target.setPivotY(dpToPx(isMiniOrb ? 20 : (getPillHeightDp() - 6) * 0.5f));

        final float[] state = new float[]{
                startTx, targetTx, initVTx,
                startSx, targetSx, initVSx,
                startSy, targetSy, initVSy
        };
        final long[] lastNs = new long[]{0L};

        pillSpringCallback = new Choreographer.FrameCallback() {
            @Override
            public void doFrame(long frameTimeNanos) {
                if (target == null || (!isPillAttached && (pillView == null || pillView.getParent() == null))) {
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
        if (pillView == null || pillParams == null) return;
        pillView.setVisibility(View.VISIBLE);
        pillView.setAlpha(1f);
        View target = pillInnerVisual != null ? pillInnerVisual : pillView;
        target.setVisibility(View.VISIBLE);
        target.setAlpha(1f);

        boolean freshlyAttached = false;
        if (pillView.getParent() == null) {
            cancelAutoHide();
            try {
                boolean isLeft = "LEFT".equalsIgnoreCase(edgeSide);
                float startTx = isLeft ? -dpToPx(20) : dpToPx(20);
                target.setTranslationX(startTx);
                target.setScaleX(0.55f);
                target.setScaleY(0.70f);
                windowManager.addView(pillView, pillParams);
                isPillAttached = true;
                freshlyAttached = true;
                runPillSpring(startTx, 0f, 0.55f, 1.0f, 0.70f, 1.0f, isLeft ? 480f : -480f, 4.4f, 3.6f);
            } catch (Exception e) {
                isPillAttached = pillView.getParent() != null;
                target.setTranslationX(0f);
                target.setScaleX(1f);
                target.setScaleY(1f);
                Log.e(TAG, "Error adding pill view", e);
            }
        } else {
            isPillAttached = true;
            if (!isCardAttached && pillSpringCallback == null) {
                if (target.getScaleX() < 0.9f || target.getScaleY() < 0.9f || Math.abs(target.getTranslationX()) > 1f) {
                    target.setTranslationX(0f);
                    target.setScaleX(1f);
                    target.setScaleY(1f);
                }
            }
            try {
                windowManager.updateViewLayout(pillView, pillParams);
            } catch (Exception ignored) {}
        }
        if (freshlyAttached) {
            scheduleAutoHide();
        }
    }

    public void hidePill() {
        cancelAutoHide();
        stopPillSpring();
        if (pillView != null && (isPillAttached || pillView.getParent() != null)) {
            try {
                windowManager.removeViewImmediate(pillView);
            } catch (Exception e) {
                try { windowManager.removeView(pillView); } catch (Exception ignored) {}
            } finally {
                isPillAttached = false;
            }
        } else {
            isPillAttached = false;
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

    private void runContextualDefaultAction() {
        String effMode = !"AUTO".equalsIgnoreCase(personaMode) ? personaMode.toUpperCase() : currentScreenMode;
        if ("INTERVIEW".equals(effMode)) {
            executeAction("INTERVIEW_ANSWER");
        } else if ("STUDENT".equals(effMode)) {
            executeAction("STUDENT_SOLVE");
        } else if (hasActiveDraft) {
            executeAction("REWRITE");
        } else if ("CHAT".equals(effMode) || "EMAIL".equals(effMode)) {
            executeAction("REPLY");
        } else if ("BROWSER".equals(effMode)) {
            executeAction("SUMMARIZE");
        }
    }

    public void showCard() {
        if (isScreenLocked(service)) {
            hideCard();
            hidePill();
            hideKeyboardBar();
            return;
        }
        cancelAutoHide();
        hideKeyboardBar();
        hideInlineNotifBanner();
        hidePill();
        stopCardSpring();
        ensureCardViewCreated();
        if (cardView != null && cardView.getParent() == null) {
            try {
                IrisAccessibilityService.setCopilotOverlayOpen(true);
                refreshContext();
                DisplayMetrics dm = service.getResources().getDisplayMetrics();
                int screenH = dm.heightPixels > 0 ? dm.heightPixels : 2200;
                if (!"INTERVIEW".equalsIgnoreCase(personaMode)) {
                    cardParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                    cardParams.x = 0;
                    cardParams.y = lastKnownImeTopPx > dpToPx(160)
                            ? Math.max(dpToPx(12), screenH - lastKnownImeTopPx + dpToPx(8))
                            : dpToPx(18);
                }
                cardParams.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
                View target = cardInnerLayout != null ? cardInnerLayout : cardView;
                cardView.setScaleX(1f);
                cardView.setScaleY(1f);
                cardView.setAlpha(1f);
                target.setScaleX(0.92f);
                target.setScaleY(0.92f);
                target.setAlpha(0.15f);
                windowManager.addView(cardView, cardParams);
                isCardAttached = true;
                syncAccessibilityViewFlag();
                runCardConnectedSpring(true, null);
                // Zero-extra-tap intelligence: immediately run the primary action for this screen
                runContextualDefaultAction();
            } catch (Exception e) {
                isCardAttached = cardView.getParent() != null;
                syncAccessibilityViewFlag();
                Log.e(TAG, "Error adding card view", e);
            }
        } else if (cardView != null) {
            isCardAttached = true;
            syncAccessibilityViewFlag();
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
                        syncAccessibilityViewFlag();
                    } catch (Exception e) {
                        Log.e(TAG, "Error removing card view", e);
                    }
                }
            });
        }
        scheduleAutoHide();
    }

    private void syncAccessibilityViewFlag() {
        IrisAccessibilityService.setCopilotOverlayOpen(isCardAttached || isKbBarAttached || isAuroraAttached);
    }

    private void cleanup() {
        mainHandler.removeCallbacksAndMessages(null);
        unregisterWristShakeSensor();
        stopPillSpring();
        stopCardSpring();
        stopTopIslandSpring();
        hideAuroraScreenOverlay();
        hideInlineNotifBanner();
        hideKeyboardBar();
        if (isCardAttached && cardView != null) {
            try { windowManager.removeViewImmediate(cardView); } catch (Exception ignored) {}
            isCardAttached = false;
        }
        if (isPillAttached && pillView != null) {
            try { windowManager.removeViewImmediate(pillView); } catch (Exception ignored) {}
            isPillAttached = false;
        }
        IrisAccessibilityService.setCopilotOverlayOpen(false);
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

    private void createKeyboardBarView() {
        kbBarView = new LinearLayout(service);
        kbBarView.setOrientation(LinearLayout.HORIZONTAL);
        kbBarView.setGravity(Gravity.CENTER_VERTICAL);
        kbBarView.setPadding(dpToPx(7), dpToPx(5), dpToPx(7), dpToPx(5));

        int kbAlpha = Math.max(110, Math.min(245, Math.round(pillOpacity / 100.0f * 255f)));
        kbBarBgDrawable = new GradientDrawable();
        kbBarBgDrawable.setCornerRadius(dpToPx(20));
        kbBarBgDrawable.setColor(Color.argb(kbAlpha, 13, 16, 23));
        kbBarBgDrawable.setStroke(dpToPx(1), Color.parseColor("#24FFFFFF"));
        kbBarView.setBackground(kbBarBgDrawable);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            kbBarView.setElevation(dpToPx(14));
        }

        // Left: Crisp Vector Sparkle Button -> opens full anchored IRIS Copilot Sheet
        FrameLayout orbBtn = new FrameLayout(service);
        GradientDrawable orbBg = new GradientDrawable();
        orbBg.setCornerRadius(dpToPx(15));
        orbBg.setColor(Color.parseColor("#1C00F2FF"));
        orbBg.setStroke(dpToPx(1), Color.parseColor("#4D00F2FF"));
        orbBtn.setBackground(orbBg);
        android.widget.ImageView orbIcon = CopilotVectorIcons.iconView(
                service, CopilotVectorIcons.IconType.SPARKLE, 15f, Color.parseColor("#00F2FF"));
        orbBtn.addView(orbIcon, new FrameLayout.LayoutParams(dpToPx(15), dpToPx(15), Gravity.CENTER));
        orbBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            hideKeyboardBar();
            showCard();
        });
        LinearLayout.LayoutParams orbLp = new LinearLayout.LayoutParams(dpToPx(30), dpToPx(30));
        orbLp.setMarginEnd(dpToPx(7));
        kbBarView.addView(orbBtn, orbLp);

        // Center: Horizontal Scrollable Single-Line Pills (Replies or Draft Rewrite Tools)
        HorizontalScrollView scroll = new HorizontalScrollView(service);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
        kbBarChipsRow = new LinearLayout(service);
        kbBarChipsRow.setOrientation(LinearLayout.HORIZONTAL);
        kbBarChipsRow.setGravity(Gravity.CENTER_VERTICAL);
        scroll.addView(kbBarChipsRow);
        kbBarView.addView(scroll, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // Right: Clean Segmented Tone Cycle Pill (Natural -> Pro -> Concise -> Friendly)
        kbBarVibeBtn = new TextView(service);
        kbBarVibeBtn.setText("Natural");
        kbBarVibeBtn.setTextColor(Color.parseColor("#CBD5E1"));
        kbBarVibeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        kbBarVibeBtn.setTypeface(TYPEFACE_MEDIUM);
        kbBarVibeBtn.setPadding(dpToPx(10), dpToPx(5), dpToPx(10), dpToPx(5));
        GradientDrawable vibeBg = new GradientDrawable();
        vibeBg.setCornerRadius(dpToPx(14));
        vibeBg.setColor(Color.parseColor("#12FFFFFF"));
        vibeBg.setStroke(dpToPx(1), Color.parseColor("#22FFFFFF"));
        kbBarVibeBtn.setBackground(vibeBg);
        kbBarVibeBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            if ("AUTO".equals(kbBarVibe)) { kbBarVibe = "WITTY"; kbBarVibeBtn.setText("Witty"); }
            else if ("WITTY".equals(kbBarVibe)) { kbBarVibe = "PRO"; kbBarVibeBtn.setText("Pro"); }
            else if ("PRO".equals(kbBarVibe)) { kbBarVibe = "SHORT"; kbBarVibeBtn.setText("Concise"); }
            else if ("SHORT".equals(kbBarVibe)) { kbBarVibe = "CHILL"; kbBarVibeBtn.setText("Friendly"); }
            else { kbBarVibe = "AUTO"; kbBarVibeBtn.setText("Natural"); }
            lastKbBarKey = "";
            evaluateKeyboardBarContent(false);
        });
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vlp.setMarginStart(dpToPx(6));
        kbBarView.addView(kbBarVibeBtn, vlp);

        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int barW = Math.max(dpToPx(280), dm.widthPixels - dpToPx(16));
        kbBarParams = new WindowManager.LayoutParams(
                barW,
                WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        kbBarParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        kbBarParams.x = 0;
        kbBarParams.y = Math.max(dpToPx(120), (int) (dm.heightPixels * 0.52f));
    }

    private void showKeyboardBar() {
        if (kbBarView == null || kbBarParams == null || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
        kbBarView.setVisibility(View.VISIBLE);
        if (kbBarChipsRow != null && kbBarChipsRow.getChildCount() == 0) {
            String[][] quickSeed = {{"Smart Reply", "REPLY"}, {"Proofread", "REWRITE"}, {"Translate", "TRANSLATE"}};
            for (final String[] qs : quickSeed) {
                TextView p = makeKbBarPill(qs[0], "REPLY".equals(qs[1]));
                p.setOnClickListener(v -> {
                    v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    hideKeyboardBar();
                    showCard();
                    executeAction(qs[1]);
                });
                kbBarChipsRow.addView(p);
            }
        }
        if (kbBarView.getParent() == null) {
            try {
                kbBarView.animate().cancel();
                kbBarView.setAlpha(0f);
                kbBarView.setTranslationY(dpToPx(6));
                windowManager.addView(kbBarView, kbBarParams);
                isKbBarAttached = true;
                syncAccessibilityViewFlag();
                kbBarView.animate().alpha(1f).translationY(0f).setDuration(150L).start();
            } catch (Exception e) {
                isKbBarAttached = kbBarView.getParent() != null;
                syncAccessibilityViewFlag();
                kbBarView.setAlpha(1f);
                kbBarView.setTranslationY(0f);
                Log.e(TAG, "Failed to attach kbBarView", e);
            }
        } else {
            isKbBarAttached = true;
            syncAccessibilityViewFlag();
            if (kbBarView.getAlpha() < 0.95f) {
                kbBarView.animate().alpha(1f).translationY(0f).setDuration(110L).start();
            }
            try {
                windowManager.updateViewLayout(kbBarView, kbBarParams);
            } catch (Exception ignored) {}
        }
    }

    public void hideKeyboardBar() {
        mainHandler.removeCallbacks(kbBarCheckRunnable);
        isKbBarEvalScheduled = false;
        if (isKbBarInFlight) lastKbBarKey = "";
        isKbBarInFlight = false;
        kbBarSeq.incrementAndGet();
        if (kbBarView != null && (isKbBarAttached || kbBarView.getParent() != null)) {
            try {
                kbBarView.animate().cancel();
                windowManager.removeViewImmediate(kbBarView);
            } catch (Exception e) {
                try { windowManager.removeView(kbBarView); } catch (Exception ignored) {}
            } finally {
                isKbBarAttached = false;
                syncAccessibilityViewFlag();
            }
        } else {
            isKbBarAttached = false;
            syncAccessibilityViewFlag();
        }
    }

    private void scheduleKeyboardBarEval() {
        if (!isEnabled || !"KEYBOARD_BAR".equalsIgnoreCase(copilotStyle) || !isKbBarAttached) return;
        long now = System.currentTimeMillis();
        long sinceKeystroke = now - lastUserTypingKeystrokeMs;
        if (sinceKeystroke < 480L) {
            mainHandler.removeCallbacks(kbBarCheckRunnable);
            isKbBarEvalScheduled = true;
            mainHandler.postDelayed(kbBarCheckRunnable, 480L - sinceKeystroke);
            return;
        }
        if (isKbBarEvalScheduled) return;
        long elapsed = now - lastKbBarEvalMs;
        long delay = elapsed < 450L ? (450L - elapsed) : 180L;
        isKbBarEvalScheduled = true;
        mainHandler.postDelayed(kbBarCheckRunnable, delay);
    }

    private TextView makeKbBarPill(String label, boolean accent) {
        TextView chip = new TextView(service);
        chip.setText(label);
        chip.setTextColor(accent ? Color.parseColor("#00F2FF") : Color.parseColor("#F1F5F9"));
        chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        chip.setTypeface(accent ? TYPEFACE_MEDIUM : TYPEFACE_REGULAR);
        chip.setSingleLine(true);
        chip.setEllipsize(android.text.TextUtils.TruncateAt.END);
        chip.setMaxWidth(dpToPx(220));
        chip.setPadding(dpToPx(12), dpToPx(6), dpToPx(12), dpToPx(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dpToPx(14));
        bg.setColor(accent ? Color.parseColor("#1A00F2FF") : Color.parseColor("#12FFFFFF"));
        bg.setStroke(dpToPx(1), accent ? Color.parseColor("#4400F2FF") : Color.parseColor("#1FFFFFFF"));
        chip.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMarginEnd(dpToPx(6));
        chip.setLayoutParams(lp);
        return chip;
    }

    private void renderKbBarDraftTools(final String draftText, final CopilotTextAnalyzer.ChatProfile chatProfile) {
        if (kbBarChipsRow == null) return;
        kbBarChipsRow.removeAllViews();
        final String targetLang = (chatProfile != null && !chatProfile.detectedLanguageLabel.isEmpty())
                ? chatProfile.detectedLanguageLabel
                : "clear English";
        String[][] tools = {
                {"Proofread", "Fix spelling and grammar cleanly while keeping [ME]'s exact draft language and natural voice.", "800"},
                {"Witty", "Rewrite with clever, playful, sharp wit and natural charm while keeping [ME]'s exact draft language.", "850"},
                {"Professional", "Rewrite in a clear, polite, professional tone while keeping [ME]'s exact draft language.", "850"},
                {"Concise", "Make it crisp and concise (max 10 words) in [ME]'s exact draft language.", "600"},
                {"Friendly", "Rewrite in a warm, natural, friendly tone in [ME]'s exact draft language.", "800"},
                {"Detailed", "Expand into a thorough, articulate 4 to 6 sentence (~55-90 words) response in [ME]'s exact draft language.", "1400"},
                {"Translate", "Translate [ME]'s draft naturally into the chat partner's latest language (" + targetLang + "), or into clear English if both are already the same.", "900"}
        };
        for (final String[] tool : tools) {
            TextView pill = makeKbBarPill(tool[0], true);
            pill.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                Toast.makeText(service, tool[0] + "...", Toast.LENGTH_SHORT).show();
                final int seq = kbBarSeq.incrementAndGet();
                final int maxTok = Integer.parseInt(tool[2]);
                executor.execute(() -> {
                    try {
                        String sys = "You are a 1st-Person Human Ghostwriter rewriting [ME]'s draft text. " + tool[1]
                                + " Output ONLY the single final text ready to send, no quotes, no explanation.";
                        String out = queryLLMDirect(sys, "Draft: \"" + draftText + "\"", null, maxTok);
                        if (out != null && !out.trim().isEmpty()) {
                            final String cleaned = out.trim().replaceAll("^[\"']|[\"']$", "");
                            mainHandler.post(() -> {
                                if (seq != kbBarSeq.get()) return;
                                injectText(cleaned);
                                copyToClipboard(cleaned);
                            });
                        }
                    } catch (Exception ignored) {}
                });
            });
            kbBarChipsRow.addView(pill);
        }
    }

    private void renderKbBarReplies(List<String> replies, final CopilotTextAnalyzer.ReminderCandidate reminder) {
        if (kbBarChipsRow == null) return;
        kbBarChipsRow.removeAllViews();
        for (final String reply : replies) {
            if (reply == null || reply.trim().isEmpty()) continue;
            final String cleanReply = reply.trim();
            TextView pill = makeKbBarPill(cleanReply, false);
            pill.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                boolean inserted = injectText(cleanReply);
                copyToClipboard(cleanReply);
                if (!inserted) {
                    Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
                }
            });
            pill.setOnLongClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                boolean inserted = injectText(cleanReply);
                copyToClipboard(cleanReply);
                if (inserted) {
                    mainHandler.postDelayed(() -> {
                        try {
                            AccessibilityNodeInfo sendBtn = lastSendButtonNode;
                            if (sendBtn != null) {
                                sendBtn.refresh();
                                sendBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                            }
                        } catch (Exception ignored) {}
                    }, 140L);
                }
                return true;
            });
            kbBarChipsRow.addView(pill);
        }
        if (reminder != null) {
            TextView remPill = makeKbBarPill(reminder.chipLabel, true);
            remPill.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                saveToIrisItemQueue("copilot_saved_tasks", reminder.toJsonString(), "IRIS Tasks");
            });
            kbBarChipsRow.addView(remPill);
        }
    }

    private void renderKbBarReplyOffer(CopilotTextAnalyzer.ReminderCandidate reminder) {
        if (kbBarChipsRow == null) return;
        renderKbBarReplies(java.util.Collections.emptyList(), reminder);
        TextView offer = makeKbBarPill("Suggest replies", true);
        offer.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            evaluateKeyboardBarContent(true);
        });
        kbBarChipsRow.addView(offer, 0);
    }

    private void evaluateKeyboardBarContent(boolean requestedByUser) {
        lastKbBarEvalMs = System.currentTimeMillis();
        if (!isEnabled || !"KEYBOARD_BAR".equalsIgnoreCase(copilotStyle) || !isKbBarAttached) return;

        final ScreenContextData data = extractScreenContext();
        if (data == null) return;
        if (data.sendNode != null) this.lastSendButtonNode = data.sendNode;

        final List<String> allTurns = new ArrayList<>();
        allTurns.addAll(data.olderResolvedTopic);
        allTurns.addAll(data.activeCurrentTopic);
        if (allTurns.isEmpty()) allTurns.addAll(data.texts);
        final String draftText = data.currentDraft != null ? data.currentDraft.trim() : "";
        final CopilotTextAnalyzer.ChatProfile chatProfile = CopilotTextAnalyzer.analyzeChat(allTurns, draftText);
        this.lastChatProfile = chatProfile;
        this.currentContactName = (data.partnerName != null && !data.partnerName.trim().isEmpty())
                ? data.partnerName.trim()
                : (data.lastSenderName != null ? data.lastSenderName.trim() : "");

        if (draftText.length() >= 3) {
            String draftKey = "DRAFT|" + draftText + "|" + chatProfile.detectedLanguageLabel;
            if (!draftKey.equals(lastKbBarKey)) {
                lastKbBarKey = draftKey;
                isKbBarInFlight = false;
                renderKbBarDraftTools(draftText, chatProfile);
            }
            return;
        }

        if (!"CHAT".equals(data.screenMode)) {
            String genKey = "GENERAL|" + data.packageName;
            if (!genKey.equals(lastKbBarKey)) {
                lastKbBarKey = genKey;
                if (kbBarChipsRow != null) {
                    kbBarChipsRow.removeAllViews();
                    String[][] genTools = {{"Summarize", "SUMMARIZE"}, {"Translate", "TRANSLATE"}, {"Open Copilot", "OPEN"}};
                    for (final String[] gt : genTools) {
                        TextView p = makeKbBarPill(gt[0], "OPEN".equals(gt[1]));
                        p.setOnClickListener(v -> {
                            hideKeyboardBar();
                            showCard();
                            if (!"OPEN".equals(gt[1])) executeAction(gt[1]);
                        });
                        kbBarChipsRow.addView(p);
                    }
                }
            }
            return;
        }

        String latestTurn = (data.latestActiveTurn != null && !data.latestActiveTurn.trim().isEmpty())
                ? data.latestActiveTurn.trim() : "";
        if (latestTurn.isEmpty() && !data.texts.isEmpty()) {
            int s = Math.max(0, data.texts.size() - 4);
            latestTurn = android.text.TextUtils.join(" | ", data.texts.subList(s, data.texts.size())).trim();
        }
        final String partnerName = data.partnerName != null ? data.partnerName.trim() : "";
        final String lastRole = data.lastSpeakerRole != null ? data.lastSpeakerRole : "";
        final CopilotTextAnalyzer.ReminderCandidate reminder =
                !"ME".equals(lastRole)
                        ? CopilotTextAnalyzer.detectChatReminder(chatProfile.latestPartnerTurn, partnerName, System.currentTimeMillis())
                        : null;
        final String msgKey = "CHAT|" + data.packageName + "|" + partnerName + "|" + lastRole + "|" + kbBarVibe + "|" + latestTurn;

        if (msgKey.equals(lastKbBarKey) && !(requestedByUser && !isKbBarInFlight)) {
            if (!isKbBarInFlight && !cachedKbBarReplies.isEmpty() && kbBarChipsRow != null && kbBarChipsRow.getChildCount() == 0) {
                renderKbBarReplies(cachedKbBarReplies, cachedKbBarReminder);
            }
            return;
        }

        List<String> lruHit = kbBarLruCache.get(msgKey);
        if (lruHit != null && !lruHit.isEmpty()) {
            lastKbBarKey = msgKey;
            isKbBarInFlight = false;
            cachedKbBarReplies.clear();
            cachedKbBarReplies.addAll(lruHit);
            cachedKbBarReminder = reminder;
            renderKbBarReplies(lruHit, reminder);
            return;
        }

        lastKbBarKey = msgKey;
        cachedKbBarReplies.clear();
        cachedKbBarReminder = reminder;
        if (!autoReplies && !requestedByUser) {
            kbBarSeq.incrementAndGet();
            isKbBarInFlight = false;
            renderKbBarReplyOffer(reminder);
            return;
        }
        isKbBarInFlight = true;
        if (kbBarChipsRow != null) {
            kbBarChipsRow.removeAllViews();
            TextView thinkingPill = makeKbBarPill("Generating replies...", true);
            thinkingPill.setAlpha(0.75f);
            kbBarChipsRow.addView(thinkingPill);
        }

        final int seq = kbBarSeq.incrementAndGet();
        final String dossierBlock = loadContactDossierBlock(partnerName);
        final String styleDir = getPersonalStyleDirective();
        final String memoryBlock = loadNativeMemoryBlock();
        final String nowTimeStr = new java.text.SimpleDateFormat("EEEE, h:mm a", java.util.Locale.getDefault()).format(new java.util.Date());
        final StringBuilder ctxBuilder = new StringBuilder();
        for (String line : data.activeCurrentTopic) ctxBuilder.append("  ").append(line).append("\n");
        if (ctxBuilder.length() == 0) ctxBuilder.append("  ").append(latestTurn).append("\n");
        final String snippet = ctxBuilder.toString().trim();
        final String finalLatestTurn = latestTurn;
        final String vibe = kbBarVibe;
        final String langLockRule = CopilotTextAnalyzer.buildLanguageLockRule("REPLY", false, chatProfile);

        executor.execute(() -> {
            List<String> parsed = new ArrayList<>();
            try {
                String vibeRule = "WITTY".equals(vibe) ? "Clever, playful, sharp wit with natural human charm—light banter without sounding corny."
                        : "CHILL".equals(vibe) ? "Friendly, warm, relaxed."
                        : "PRO".equals(vibe) ? "Polite, clear, professional."
                        : "SHORT".equals(vibe) ? "Ultra-concise (2 to 6 words)."
                        : "1) Concise & Natural, 2) Warm & Balanced, 3) Clear & Complete.";
                String sys = "You are a 1st-Person Human Ghostwriter writing strictly AS [ME] to [PARTNER].\n"
                        + "CURRENT REAL TIME: " + nowTimeStr + "\n" + dossierBlock
                        + (chatProfile.meStyleFingerprint.isEmpty() ? "" : chatProfile.meStyleFingerprint + "\n")
                        + "If [ME] sent the last message, write natural follow-ups from [ME] (never reply to [ME] as [PARTNER]).\n"
                        + langLockRule + "\n"
                        + "Keep each reply crisp (3 to 12 words).\n"
                        + "Style: " + vibeRule + styleDir
                        + (memoryBlock.isEmpty() ? "" : "\n" + memoryBlock)
                        + "\nReturn ONLY a valid JSON array of 3 strings: [\"r1\", \"r2\", \"r3\"].";
                String usr = "Chat with " + partnerName + " (Last speaker: " + ("ME".equals(lastRole) ? "ME" : "PARTNER") + "):\n"
                        + snippet + "\nLatest: " + finalLatestTurn + "\n3 replies from [ME]:";
                String raw = queryLLMDirect(sys, usr);
                if (raw != null) {
                    int sIdx = raw.indexOf('[');
                    int eIdx = raw.lastIndexOf(']');
                    if (sIdx >= 0 && eIdx > sIdx) {
                        JSONArray arr = new JSONArray(raw.substring(sIdx, eIdx + 1));
                        for (int i = 0; i < arr.length() && parsed.size() < 3; i++) {
                            String item = arr.optString(i, "").replaceAll("^\\[ME\\]:?\\s*", "").trim();
                            if (item.length() >= 2 && item.length() <= 140) parsed.add(item);
                        }
                    }
                }
            } catch (Exception ignored) {}
            if (parsed.isEmpty()) {
                if ("ME".equals(lastRole)) {
                    parsed.add("Any update?");
                    parsed.add("Let me know when free");
                    parsed.add("No rush");
                } else {
                    parsed.add("Sounds good");
                    parsed.add("Got it, thanks");
                    parsed.add("Give me a moment");
                }
            }
            mainHandler.post(() -> {
                if (seq != kbBarSeq.get()) return;
                isKbBarInFlight = false;
                kbBarLruCache.put(msgKey, new ArrayList<>(parsed));
                if (!isKbBarAttached) return;
                cachedKbBarReplies.clear();
                cachedKbBarReplies.addAll(parsed);
                cachedKbBarReminder = reminder;
                renderKbBarReplies(parsed, reminder);
            });
        });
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
        if (!isEnabled || !autoReplies || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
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
        if (!isEnabled || !autoReplies || isScreenLocked(service) || isCardAttached || isAuroraAttached) return;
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
                        if (pendingAuroraUtteranceText != null) {
                            final String queuedText = pendingAuroraUtteranceText;
                            final String queuedId = pendingAuroraUtteranceId;
                            pendingAuroraUtteranceText = null;
                            pendingAuroraUtteranceId = null;
                            mainHandler.post(() -> speakAuroraText(queuedText, queuedId));
                        }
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
        if (auroraTts == null) {
            pendingAuroraUtteranceText = cleanSpoken;
            pendingAuroraUtteranceId = utteranceId != null ? utteranceId : ("AURORA_TURN_" + System.currentTimeMillis());
            ensureAuroraTtsInitialized();
            return;
        }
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
        ensureAuroraOverlayCreated();
        ensureAuroraTtsInitialized();
        hideKeyboardBar();
        hideInlineNotifBanner();
        lastAuroraShownAtMs = System.currentTimeMillis();
        IrisAccessibilityService.setCopilotOverlayOpen(true);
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

        if (auroraOverlayRoot != null && auroraOverlayRoot.getParent() == null) {
            try {
                auroraOverlayRoot.setAlpha(1f);
                windowManager.addView(auroraOverlayRoot, auroraParams);
                isAuroraAttached = true;
            } catch (Exception e) {
                isAuroraAttached = auroraOverlayRoot.getParent() != null;
                Log.e(TAG, "Failed to attach Top Bar Island overlay", e);
            }
        } else if (auroraOverlayRoot != null) {
            isAuroraAttached = true;
            auroraOverlayRoot.setAlpha(1f);
        }
        // Spring open the Top Bar Island right over the status bar / punch-hole camera!
        morphTopIslandToState(true, true);
        startAuroraVoiceListening(false);
    }

    public void hideAuroraScreenOverlay() {
        stopAuroraVoiceListening();
        stopAuroraTts();
        stopTopIslandSpring();
        if (auroraOverlayRoot != null && (isAuroraAttached || auroraOverlayRoot.getParent() != null)) {
            try {
                windowManager.removeViewImmediate(auroraOverlayRoot);
            } catch (Exception e) {
                try { windowManager.removeView(auroraOverlayRoot); } catch (Exception ignored) {}
            } finally {
                isAuroraAttached = false;
                syncAccessibilityViewFlag();
            }
        } else {
            isAuroraAttached = false;
            syncAccessibilityViewFlag();
        }
        mainHandler.removeCallbacks(idleTtsShutdownRunnable);
        mainHandler.postDelayed(idleTtsShutdownRunnable, 180_000L);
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
        ensureAuroraOverlayCreated();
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

        if (auroraOverlayRoot != null && auroraOverlayRoot.getParent() == null) {
            try {
                auroraOverlayRoot.setAlpha(1f);
                windowManager.addView(auroraOverlayRoot, auroraParams);
                isAuroraAttached = true;
            } catch (Exception ignored) {
                isAuroraAttached = auroraOverlayRoot.getParent() != null;
            }
        } else if (auroraOverlayRoot != null) {
            isAuroraAttached = true;
            auroraOverlayRoot.setAlpha(1f);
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
            while (allDossiers.length() >= 35 && !allDossiers.has(cleanPartner)) {
                String oldestKey = null;
                long oldestTs = Long.MAX_VALUE;
                java.util.Iterator<String> it = allDossiers.keys();
                while (it.hasNext()) {
                    String k = it.next();
                    JSONObject item = allDossiers.optJSONObject(k);
                    long ts = item != null ? item.optLong("updatedAt", 0L) : 0L;
                    if (oldestKey == null || ts < oldestTs) {
                        oldestTs = ts;
                        oldestKey = k;
                    }
                }
                if (oldestKey != null) allDossiers.remove(oldestKey);
                else break;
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
                                    auroraAiResponseView.setText(CopilotModels.explain(e.getMessage()));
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
                    if (auroraAiResponseView != null) auroraAiResponseView.setText("Could not summarize notifications. " + CopilotModels.explain(e.getMessage()));
                    morphTopIslandToState(true, false);
                });
            }
        });
    }

    // SUPERPOWER 1: Universal Autonomous Multi-Step App & OS Action Agent ("Do It For Me" Mode)
    private static List<ContactMatcher.Entry> readContactEntries(Context ctx) {
        if (androidx.core.content.ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.READ_CONTACTS)
                != PackageManager.PERMISSION_GRANTED) {
            return null;
        }
        try (android.database.Cursor cursor = ctx.getContentResolver().query(
                android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[]{
                        android.provider.ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                        android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                        android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER,
                        android.provider.ContactsContract.CommonDataKinds.Phone.TYPE,
                        android.provider.ContactsContract.CommonDataKinds.Phone.IS_SUPER_PRIMARY
                },
                null, null, null
        )) {
            if (cursor == null) return null;
            List<ContactMatcher.Entry> entries = new ArrayList<>();
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                String number = cursor.getString(2);
                if (name == null || number == null) continue;
                int type = cursor.getInt(3);
                boolean mobile = type == android.provider.ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
                        || type == android.provider.ContactsContract.CommonDataKinds.Phone.TYPE_WORK_MOBILE;
                entries.add(new ContactMatcher.Entry(cursor.getString(0), name, number, mobile, cursor.getInt(4) != 0));
            }
            return entries;
        } catch (Exception e) {
            Log.w(TAG, "Contacts could not be read", e);
            return null;
        }
    }

    private static String toWhatsAppNumber(String number) {
        String digits = number.replaceAll("[^0-9+]", "");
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

    private static String findWhatsAppPackage(Context ctx) {
        PackageManager pm = ctx.getPackageManager();
        if (pm.getLaunchIntentForPackage("com.whatsapp") != null) return "com.whatsapp";
        if (pm.getLaunchIntentForPackage("com.whatsapp.w4b") != null) return "com.whatsapp.w4b";
        return null;
    }

    private static String lockedAppMessage(Context ctx, String pkg) {
        if (pkg == null) return null;
        Set<String> live = LauncherPlugin.getVaultPackages();
        boolean locked = live != null && live.contains(pkg);
        if (!locked) {
            locked = ctx.getSharedPreferences(IrisNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE)
                    .getStringSet(IrisNotificationListenerService.KEY_LOCKED_PACKAGES, Collections.emptySet())
                    .contains(pkg);
        }
        if (!locked) return null;
        String label = pkg;
        try {
            PackageManager pm = ctx.getPackageManager();
            label = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception ignored) {}
        return label + " is locked. Open it from IRIS with your PIN.";
    }

    private static String refuse(boolean[] refused, String message) {
        refused[0] = true;
        return message;
    }

    private static String startUnlessLocked(Context ctx, Intent intent, String startedMessage, boolean[] refused) {
        String pkg = intent.getPackage();
        if (pkg == null) {
            android.content.pm.ResolveInfo target = ctx.getPackageManager().resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY);
            if (target != null && target.activityInfo != null) pkg = target.activityInfo.packageName;
        }
        String locked = lockedAppMessage(ctx, pkg);
        if (locked != null) return refuse(refused, locked);
        ctx.startActivity(intent);
        return startedMessage;
    }

    private static String startWhatsAppMessage(Context ctx, String spokenName, String spokenBody, boolean nameMayContinue, boolean autoSend, boolean[] refused) {
        final IrisFloatingCopilot copilot = getInstance();
        final String waPkg = findWhatsAppPackage(ctx);
        String locked = lockedAppMessage(ctx, waPkg);
        if (locked != null) return refuse(refused, locked);

        List<ContactMatcher.Entry> contacts = readContactEntries(ctx);
        String name = spokenName;
        String body = spokenBody;
        ContactMatcher.Result found = null;
        if (contacts != null) {
            found = ContactMatcher.match(name, contacts);
            String[] bodyWords = spokenBody.split("\\s+");
            for (int extra = Math.min(2, bodyWords.length - 1); nameMayContinue && extra > 0; extra--) {
                String longerName = spokenName + " " + String.join(" ", java.util.Arrays.copyOfRange(bodyWords, 0, extra));
                ContactMatcher.Result longer = ContactMatcher.match(longerName, contacts);
                if (longer.kind != ContactMatcher.Kind.NONE) {
                    found = longer;
                    name = longerName;
                    body = String.join(" ", java.util.Arrays.copyOfRange(bodyWords, extra, bodyWords.length));
                    break;
                }
            }
        }

        final String finalBody = body;
        String problem = null;
        if (waPkg == null) {
            problem = "WhatsApp is not installed.";
        } else if (found != null && found.kind == ContactMatcher.Kind.SEVERAL) {
            problem = "More than one contact matches " + name + ": " + ContactMatcher.describe(found.names) + ". Nothing was sent. Say the full name.";
        } else if (found != null && found.kind == ContactMatcher.Kind.CLEAR && found.number == null) {
            problem = found.name + " has several numbers and I can't tell which one to use. Nothing was sent.";
        } else if (copilot == null && found == null) {
            problem = "I can't read your contacts, so I can't find " + name + ". Nothing was sent.";
        } else if (copilot == null && found.kind == ContactMatcher.Kind.NONE) {
            problem = "No contact is named " + name + ". Nothing was sent.";
        }
        if (problem != null) {
            if (copilot != null) {
                copilot.mainHandler.post(() -> copilot.copyToClipboard(finalBody));
                problem += " I copied your message to the clipboard.";
            }
            return refuse(refused, problem);
        }

        final boolean clear = found != null && found.kind == ContactMatcher.Kind.CLEAR;
        final String contact = clear ? found.name : name;
        final String phone = clear ? toWhatsAppNumber(found.number) : null;
        if (copilot != null) {
            final String note = found != null && !clear ? "No contact is named " + name + ". " : "";
            final boolean maySend = autoSend && note.isEmpty();
            copilot.mainHandler.post(() -> copilot.runAutonomousWhatsAppFlow(waPkg, contact, phone, finalBody, maySend, note));
            return note.isEmpty()
                    ? "Opening WhatsApp to message " + contact + "."
                    : note + "Looking for a WhatsApp chat with that name. I won't send anything.";
        }
        try {
            return startUnlessLocked(ctx, buildWhatsAppChatIntent(waPkg, phone, finalBody),
                    "Opened WhatsApp for " + contact + " with your message ready. Nothing was sent yet.", refused);
        } catch (Exception e) {
            return refuse(refused, "WhatsApp could not be opened. Nothing was sent.");
        }
    }

    private static Intent buildWhatsAppChatIntent(String waPkg, String phone, String body) throws Exception {
        String waUrl = "https://api.whatsapp.com/send?phone=" + phone + "&text=" + URLEncoder.encode(body, "UTF-8");
        Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(waUrl));
        intent.setPackage(waPkg);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return intent;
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
        return executeAutonomousCommand(ctx, rawInput, new boolean[1]);
    }

    private static String executeAutonomousCommand(Context ctx, final String rawInput, final boolean[] refused) {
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
        boolean waNameMayContinue = false;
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
            waNameMayContinue = cleanInput.substring(waDirectEnd.end(1), waDirectEnd.start(2)).trim().isEmpty();
        } else if (waSendTo.find()) {
            waBody = waSendTo.group(1).trim();
            waContact = waSendTo.group(2).trim();
        } else if (waSaying.find()) {
            waContact = waSaying.group(1).trim();
            waBody = waSaying.group(2).trim();
        } else if (waOpenFirst.find()) {
            waContact = waOpenFirst.group(1).trim();
            waBody = waOpenFirst.group(2).trim();
            waNameMayContinue = cleanInput.substring(waOpenFirst.end(1), waOpenFirst.start(2)).trim().isEmpty();
        }

        if (waContact != null && waBody != null && !waBody.isEmpty()) {
            waBody = waBody.replaceAll("(?i)\\s+(?:on|in)\\s+whatsapp\\s*$", "")
                    .replaceAll("(?i)\\s+and\\s+send\\s*[.!]?$", "")
                    .trim();
            if (!waBody.isEmpty()) {
                return startWhatsAppMessage(ctx, waContact, waBody, waNameMayContinue, waAutoSend, refused);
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
            String lockedYouTube = lockedAppMessage(ctx, "com.google.android.youtube");
            if (lockedYouTube != null) return refuse(refused, lockedYouTube);
            if (copilot != null) {
                copilot.mainHandler.post(() -> copilot.runAutonomousYouTubeFlow(q, autoPlay));
                return "Searching YouTube for " + q + ".";
            }
            try {
                Intent ytIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=" + URLEncoder.encode(q, "UTF-8")));
                ytIntent.setPackage("com.google.android.youtube");
                ytIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                return startUnlessLocked(ctx, ytIntent, "Searching YouTube for " + q + ".", refused);
            } catch (Exception e) {
                try {
                    Intent webYt = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=" + URLEncoder.encode(q, "UTF-8")));
                    webYt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    return startUnlessLocked(ctx, webYt, "Searching YouTube for " + q + ".", refused);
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
                return startUnlessLocked(ctx, spIntent, "Playing " + q + " on Spotify.", refused);
            } catch (Exception e) {
                try {
                    Intent spUri = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("spotify:search:" + URLEncoder.encode(q, "UTF-8")));
                    spUri.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    return startUnlessLocked(ctx, spUri, "Searching Spotify for " + q + ".", refused);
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
                return startUnlessLocked(ctx, mapIntent, (isNav ? "Starting Google Maps navigation to " : "Searching Google Maps for ") + place + ".", refused);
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
                return startUnlessLocked(ctx, webIntent, "Searching Google for " + q + ".", refused);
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
                return startUnlessLocked(ctx, psIntent, "Searching Play Store for " + q + ".", refused);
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
                return startUnlessLocked(ctx, shopIntent, "Searching " + store + " for " + q + ".", refused);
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
                    return startUnlessLocked(ctx, mailIntent, "Opened email compose for " + recipient + ".", refused);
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
                return startUnlessLocked(ctx, tgIntent, "Opening the Telegram username @" + user + ". Check that it is the right person before you send.", refused);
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
                return startUnlessLocked(ctx, foodIntent, "Searching " + app + " for " + q + ".", refused);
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
                return startUnlessLocked(ctx, xIntent, "Searching X for " + q + ".", refused);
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
                return startUnlessLocked(ctx, uberIntent, "Opening Uber ride to " + dest + ".", refused);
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
                String locked = lockedAppMessage(ctx, pkg);
                if (locked != null) return refuse(refused, locked);
                if (copilot != null) {
                    copilot.mainHandler.post(() -> copilot.runGenericAppSearchFlow(pkg, appName, q));
                    return "Opening " + appName + " and searching for " + q + ".";
                }
            }
        }

        return null;
    }

    public boolean tryExecuteAutonomousAgentCommand(final String cleanInput) {
        final boolean[] refused = new boolean[1];
        String res = executeAutonomousCommand(service, cleanInput, refused);
        if (res != null) {
            mainHandler.post(() -> {
                if (auroraAiResponseView != null) {
                    auroraAiResponseView.setVisibility(View.VISIBLE);
                    auroraAiResponseView.setText(refused[0] ? res : "⚡ " + res);
                }
                if (refused[0] && auroraStatusBadge != null) auroraStatusBadge.setText("READY");
                morphTopIslandToState(true, false);
                if (refused[0]) speakAuroraText(res, "AURORA_AGENT_REFUSED");
            });
            return true;
        }
        return false;
    }

    private void finishAgentFlow(String badge, String shown, String spoken, String utteranceId) {
        if (auroraStatusBadge != null) auroraStatusBadge.setText(badge);
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText(shown);
        }
        morphTopIslandToState(true, false);
        speakAuroraText(spoken, utteranceId);
    }

    private void finishGenericSearch(boolean searched, String message) {
        finishAgentFlow(searched ? "✓ DONE" : "READY", searched ? "✓ " + message : message, message, "AURORA_GENERIC_SEARCH");
    }

    private void runGenericAppSearchFlow(final String targetPkg, final String appName, final String query) {
        try {
            Intent launch = service.getPackageManager().getLaunchIntentForPackage(targetPkg);
            if (launch == null) {
                finishGenericSearch(false, appName + " could not be opened.");
                return;
            }
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            service.startActivity(launch);
        } catch (Exception e) {
            finishGenericSearch(false, appName + " could not be opened.");
            return;
        }
        mainHandler.postDelayed(() -> {
            if (!targetPkg.equals(currentPackage)) {
                finishGenericSearch(false, appName + " did not open in time, so I did not search.");
                return;
            }
            clickSearchControlInCurrentApp();
            mainHandler.postDelayed(() -> {
                if (!targetPkg.equals(currentPackage)) {
                    finishGenericSearch(false, appName + " is no longer open, so I did not search.");
                    return;
                }
                lastTargetInputNode = null;
                if (!injectText(query)) {
                    finishGenericSearch(false, "Opened " + appName + ", but I could not find its search box. I copied " + query + " to the clipboard.");
                    return;
                }
                mainHandler.postDelayed(() -> {
                    boolean submitted = false;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && targetPkg.equals(currentPackage)) {
                        try {
                            AccessibilityNodeInfo focused = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                            submitted = focused != null
                                    && focused.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                        } catch (Exception ignored) {}
                    }
                    finishGenericSearch(submitted, submitted
                            ? "Searched " + appName + " for " + query + "."
                            : "Typed " + query + " in " + appName + ". Press Enter to search.");
                }, 250L);
            }, 600L);
        }, 1300L);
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

    private AccessibilityNodeInfo findWhatsAppNode(String waPkg, String id) {
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null || !waPkg.contentEquals(root.getPackageName() != null ? root.getPackageName() : "")) return null;
            List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByViewId(waPkg + ":id/" + id);
            if (nodes != null) {
                for (AccessibilityNodeInfo node : nodes) {
                    if (node != null && node.isVisibleToUser()) return node;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String readWhatsAppChatTitle(String waPkg) {
        AccessibilityNodeInfo title = findWhatsAppNode(waPkg, "conversation_contact_name");
        return title != null && title.getText() != null ? title.getText().toString().trim() : null;
    }

    private boolean pressWhatsAppSend(String waPkg, String chatName, String messageBody) {
        if (!ContactMatcher.sameName(chatName, readWhatsAppChatTitle(waPkg))) return false;
        AccessibilityNodeInfo entry = findWhatsAppNode(waPkg, "entry");
        if (entry == null || entry.getText() == null
                || !entry.getText().toString().trim().equals(messageBody.trim())) return false;
        AccessibilityNodeInfo send = findWhatsAppNode(waPkg, "send");
        return send != null && send.isEnabled() && send.performAction(AccessibilityNodeInfo.ACTION_CLICK);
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
            boolean startedApp = true;
            try {
                service.startActivity(intent);
            } catch (Exception fallbackEx) {
                startedApp = false;
                Intent webIntent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(ytUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                service.startActivity(webIntent);
            }
            final boolean openedInApp = startedApp;

            mainHandler.postDelayed(() -> {
                boolean inFront = "com.google.android.youtube".equals(currentPackage);
                if (openedInApp && !inFront) {
                    finishAgentFlow("READY", "YouTube did not open in time for “" + query + "”.",
                            "YouTube did not open in time.", "AURORA_YT");
                    return;
                }
                if (autoPlay && inFront && clickFirstYouTubeVideoResult()) {
                    finishAgentFlow("✓ DONE", "▶ Playing “" + query + "”.", "Playing " + query + ".", "AURORA_YT");
                    return;
                }
                String hint = autoPlay ? " I could not start a video, so tap one to play it." : "";
                finishAgentFlow("✓ DONE", "✓ YouTube results for “" + query + "”." + hint,
                        "Here are the YouTube results for " + query + "." + hint, "AURORA_YT");
            }, 1600L);
        } catch (Exception e) {
            finishAgentFlow("READY", "Could not launch YouTube: " + e.getMessage(), "YouTube could not be opened.", "AURORA_YT");
        }
    }

    private boolean clickFirstYouTubeVideoResult() {
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null) return false;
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
                        return node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    }
                }
                for (int i = 0; i < node.getChildCount(); i++) {
                    queue.add(node.getChild(i));
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    private void finishWhatsAppFlow(boolean sent, boolean ready, String messageBody, String shown, String spoken) {
        lastAuroraDraftReply = messageBody;
        copyToClipboard(messageBody);
        if (ready && auroraInjectButton != null) auroraInjectButton.setVisibility(View.VISIBLE);
        finishAgentFlow(sent ? "✓ SENT" : (ready ? "✓ READY" : "READY"), shown, spoken, "AURORA_WA_DONE");
    }

    private void stopWhatsAppFlow(String messageBody, String reason) {
        finishWhatsAppFlow(false, false, messageBody, "📋 " + reason + " Nothing was sent. Message copied.",
                reason + " Nothing was sent. I copied your message.");
    }

    private void runAutonomousWhatsAppFlow(final String waPkg, final String contactName, final String phone,
                                           final String messageBody, final boolean autoSend, final String note) {
        if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 1/3");
        if (auroraAiResponseView != null) {
            auroraAiResponseView.setVisibility(View.VISIBLE);
            auroraAiResponseView.setText("⚡ Step 1/3: Opening WhatsApp for " + contactName + "...");
        }
        morphTopIslandToState(true, false);

        if (phone != null && !phone.isEmpty()) {
            try {
                service.startActivity(buildWhatsAppChatIntent(waPkg, phone, messageBody));
                mainHandler.postDelayed(() -> finishDirectWhatsAppChat(waPkg, contactName, messageBody, autoSend, 0), 1450L);
            } catch (Exception e) {
                stopWhatsAppFlow(messageBody, "WhatsApp could not open the chat with " + contactName + ".");
            }
            return;
        }

        // Fallback path (for group chats or missing contacts permission): launch WhatsApp & search via Accessibility
        try {
            Intent launch = service.getPackageManager().getLaunchIntentForPackage(waPkg);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            service.startActivity(launch);
        } catch (Exception e) {
            stopWhatsAppFlow(messageBody, note + "WhatsApp could not be opened.");
            return;
        }

        mainHandler.postDelayed(() -> {
            if (!waPkg.equals(currentPackage)) {
                stopWhatsAppFlow(messageBody, note + "WhatsApp did not open in time.");
                return;
            }
            if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 2/3");
            if (auroraAiResponseView != null) {
                auroraAiResponseView.setText("⚡ Step 2/3: Locating chat with " + contactName + "...");
            }
            morphTopIslandToState(true, false);

            if (openWhatsAppChatRow(waPkg, contactName, messageBody, autoSend, note, true)) return;
            if (readWhatsAppChatTitle(waPkg) != null || !clickSearchControlInCurrentApp()) {
                stopWhatsAppFlow(messageBody, note + "I could not search WhatsApp for " + contactName + ".");
                return;
            }
            mainHandler.postDelayed(() -> {
                lastTargetInputNode = null;
                if (!waPkg.equals(currentPackage) || readWhatsAppChatTitle(waPkg) != null || !injectText(contactName)) {
                    stopWhatsAppFlow(messageBody, note + "I could not search WhatsApp for " + contactName + ".");
                    return;
                }
                mainHandler.postDelayed(() -> openWhatsAppChatRow(waPkg, contactName, messageBody, autoSend, note, false), 800L);
            }, 500L);
        }, 1150L);
    }

    private void finishDirectWhatsAppChat(final String waPkg, final String contactName, final String messageBody,
                                          final boolean autoSend, final int attempt) {
        boolean inFront = waPkg.equals(currentPackage);
        String title = inFront ? readWhatsAppChatTitle(waPkg) : null;
        boolean rightChat = ContactMatcher.sameName(contactName, title);
        boolean sent = autoSend && rightChat && pressWhatsAppSend(waPkg, contactName, messageBody);
        if (!sent && (!rightChat || autoSend) && attempt < 4) {
            mainHandler.postDelayed(() -> finishDirectWhatsAppChat(waPkg, contactName, messageBody, autoSend, attempt + 1), 500L);
            return;
        }
        if (sent) {
            finishWhatsAppFlow(true, true, messageBody, "✓ Sent WhatsApp to " + contactName + ": “" + messageBody + "”",
                    "Sent message to " + contactName + ".");
        } else if (rightChat) {
            String hint = autoSend ? " I could not press Send." : "";
            finishWhatsAppFlow(false, true, messageBody, "✓ Opened " + contactName + "'s WhatsApp chat with: “" + messageBody + "”" + hint,
                    "Message ready for " + contactName + " in WhatsApp." + hint);
        } else if (!inFront) {
            stopWhatsAppFlow(messageBody, "WhatsApp did not open in time.");
        } else if (title != null) {
            stopWhatsAppFlow(messageBody, "WhatsApp shows the chat " + title + ", not " + contactName + ".");
        } else {
            stopWhatsAppFlow(messageBody, "WhatsApp is open, but I could not confirm the chat with " + contactName + ".");
        }
    }

    private List<AccessibilityNodeInfo> findWhatsAppChatRows(String waPkg, String query) {
        List<AccessibilityNodeInfo> rows = new ArrayList<>();
        try {
            AccessibilityNodeInfo root = service.getRootInActiveWindow();
            if (root == null || !waPkg.contentEquals(root.getPackageName() != null ? root.getPackageName() : "")) return rows;
            List<AccessibilityNodeInfo> found = new ArrayList<>(root.findAccessibilityNodeInfosByViewId(waPkg + ":id/conversations_row_contact_name"));
            found.addAll(root.findAccessibilityNodeInfosByViewId(waPkg + ":id/contactpicker_row_name"));
            if (found.isEmpty()) found.addAll(root.findAccessibilityNodeInfosByText(query));
            for (AccessibilityNodeInfo node : found) {
                if (node != null && node.isVisibleToUser() && !node.isEditable() && node.getText() != null) rows.add(node);
            }
        } catch (Exception ignored) {}
        return rows;
    }

    private boolean openWhatsAppChatRow(final String waPkg, final String query, final String messageBody,
                                        final boolean autoSend, final String note, final boolean exactOnly) {
        List<AccessibilityNodeInfo> rows = findWhatsAppChatRows(waPkg, query);
        List<ContactMatcher.Entry> chats = new ArrayList<>();
        for (AccessibilityNodeInfo row : rows) {
            String title = row.getText().toString();
            chats.add(new ContactMatcher.Entry(String.join(" ", ContactMatcher.words(title)), title, null, false, false));
        }
        final ContactMatcher.Result found = ContactMatcher.match(query, chats);
        if (exactOnly && !(found.kind == ContactMatcher.Kind.CLEAR && found.exact)) return false;
        if (found.kind == ContactMatcher.Kind.NONE) {
            stopWhatsAppFlow(messageBody, note + "No WhatsApp chat is named " + query + ".");
            return true;
        }
        if (found.kind == ContactMatcher.Kind.SEVERAL) {
            stopWhatsAppFlow(messageBody, note + "More than one WhatsApp chat matches " + query + ": " + ContactMatcher.describe(found.names) + ".");
            return true;
        }

        AccessibilityNodeInfo target = null;
        int sameTitle = 0;
        for (AccessibilityNodeInfo row : rows) {
            if (!ContactMatcher.sameName(found.name, row.getText().toString())) continue;
            if (target == null) target = row;
            sameTitle++;
        }
        boolean clicked = false;
        for (int depth = 0; depth < 5 && target != null && !clicked; depth++) {
            if (target.isClickable()) {
                clicked = target.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                break;
            }
            target = target.getParent();
        }
        if (!clicked) {
            stopWhatsAppFlow(messageBody, note + "I could not open the chat with " + found.name + ".");
            return true;
        }
        final boolean maySend = autoSend && found.exact && sameTitle == 1;
        mainHandler.postDelayed(() -> typeInWhatsAppChat(waPkg, found.name, messageBody, autoSend, maySend, note, 0), 950L);
        return true;
    }

    private void typeInWhatsAppChat(final String waPkg, final String chatName, final String messageBody,
                                    final boolean autoSend, final boolean maySend, final String note, final int attempt) {
        if (!ContactMatcher.sameName(chatName, readWhatsAppChatTitle(waPkg))) {
            if (attempt < 3) {
                mainHandler.postDelayed(() -> typeInWhatsAppChat(waPkg, chatName, messageBody, autoSend, maySend, note, attempt + 1), 500L);
            } else {
                stopWhatsAppFlow(messageBody, note + "I could not confirm the chat with " + chatName + ".");
            }
            return;
        }
        if (auroraStatusBadge != null) auroraStatusBadge.setText("⚡ STEP 3/3");
        AccessibilityNodeInfo entry = findWhatsAppNode(waPkg, "entry");
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, messageBody);
        if (entry == null || !entry.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
            finishWhatsAppFlow(false, true, messageBody, "📋 " + note + "Copied message for " + chatName + " — tap input box to paste.",
                    note + "I opened the chat with " + chatName + " and copied your message. Nothing was sent.");
            return;
        }
        mainHandler.postDelayed(() -> {
            if (maySend && pressWhatsAppSend(waPkg, chatName, messageBody)) {
                finishWhatsAppFlow(true, true, messageBody, "✓ Sent WhatsApp to " + chatName + ": “" + messageBody + "”",
                        "Sent message to " + chatName + ".");
                return;
            }
            String hint = autoSend ? " I did not press Send. Check the chat first." : "";
            finishWhatsAppFlow(false, true, messageBody, "✓ " + note + "Typed message to " + chatName + ": “" + messageBody + "”" + hint,
                    note + "Message ready for " + chatName + "." + hint);
        }, 400L);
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
            this.currentContactName = ctx.partnerName.trim();
            updateContactDossier(ctx.partnerName, ctx.detectedWritingDna, ctx.activeCurrentTopic);
        } else if (ctx.lastSenderName != null && !ctx.lastSenderName.trim().isEmpty()) {
            this.currentContactName = ctx.lastSenderName.trim();
        } else {
            this.currentContactName = "";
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
                        auroraAiResponseView.setText(CopilotModels.explain(e.getMessage()));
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
            Toast.makeText(service, "Deep scanning multi-screen content...", Toast.LENGTH_SHORT).show();
            firstPass.scrollableNode.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);
            mainHandler.postDelayed(() -> {
                ScreenContextData secondPass = extractScreenContext();
                deepScanBuffer.addAll(secondPass.texts);
                refreshContext();
                Toast.makeText(service, "Stitched " + deepScanBuffer.size() + " screen nodes", Toast.LENGTH_SHORT).show();
                executeAction("SUMMARIZE");
            }, 550);
        } else {
            refreshContext();
            Toast.makeText(service, "Buffered " + deepScanBuffer.size() + " screen nodes", Toast.LENGTH_SHORT).show();
            executeAction("SUMMARIZE");
        }
    }

    private void extractEntities(String corpus, Map<String, String> out) {
        if (corpus != null && !corpus.isEmpty()) {
            List<String> foundUrls = new ArrayList<>();
            Matcher preUrlM = URL_PATTERN.matcher(corpus);
            while (preUrlM.find() && foundUrls.size() < 8) {
                foundUrls.add(preUrlM.group());
            }
            if (CopilotTextAnalyzer.detectScamSignals(corpus, foundUrls)) {
                out.put("Scam & Link Check", "__SCAM_CHECK__");
            }
        }
        if (clipboardTrigger && !latestExternalClipboard.isEmpty()) {
            String preview = latestExternalClipboard.length() > 22
                    ? latestExternalClipboard.substring(0, 22) + "…"
                    : latestExternalClipboard;
            out.put("CLIP: " + preview, "__CLIPBOARD__:" + latestExternalClipboard);
        }
        if (corpus == null || corpus.isEmpty()) return;

        Matcher otpM = OTP_PATTERN.matcher(corpus);
        if (otpM.find()) {
            String code = otpM.group(1) != null ? otpM.group(1) : otpM.group(2);
            if (code != null) out.put("OTP: " + code, code);
        }

        Matcher urlM = URL_PATTERN.matcher(corpus);
        while (urlM.find() && out.size() < 6) {
            String url = urlM.group();
            String shortUrl = url.length() > 22 ? url.substring(0, 22) + "…" : url;
            out.put("URL: " + shortUrl, url);
        }

        Matcher emailM = EMAIL_PATTERN.matcher(corpus);
        while (emailM.find() && out.size() < 6) {
            String email = emailM.group();
            out.put("MAIL: " + email, email);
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
        List<String> chatTurnsForProfile = new ArrayList<>();
        chatTurnsForProfile.addAll(data.olderResolvedTopic);
        chatTurnsForProfile.addAll(data.activeCurrentTopic);
        if (chatTurnsForProfile.isEmpty()) chatTurnsForProfile.addAll(data.texts);
        this.lastChatProfile = CopilotTextAnalyzer.analyzeChat(chatTurnsForProfile, data.currentDraft);

        cardTitle.setText("IRIS Copilot");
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

        String appDisplay = (data.appName != null && !data.appName.isEmpty()) ? data.appName : "Active Screen";
        StringBuilder subSb = new StringBuilder(appDisplay);
        if (data.partnerName != null && !data.partnerName.isEmpty()) {
            subSb.append("  \u00B7  ").append(data.partnerName);
        } else if (hasActiveDraft) {
            subSb.append("  \u00B7  Draft ready");
        } else if (!deepScanBuffer.isEmpty()) {
            subSb.append("  \u00B7  Multi-page context");
        }
        cardSubTitle.setText(subSb.toString());

        if (entitiesBar != null && entitiesScroll != null) {
            entitiesBar.removeAllViews();
            if (!data.entities.isEmpty()) {
                for (Map.Entry<String, String> entry : data.entities.entrySet()) {
                    TextView chip = new TextView(service);
                    chip.setText(entry.getKey());
                    final String val = entry.getValue();
                    boolean isClip = val.startsWith("__CLIPBOARD__:");
                    boolean isScamGuard = "__SCAM_CHECK__".equals(val);
                    chip.setTextColor(Color.parseColor(isScamGuard ? "#FCA5A5" : (isClip ? "#7DD3FC" : "#A7F3D0")));
                    chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f);
                    chip.setTypeface(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD);
                    chip.setPadding(dpToPx(8), dpToPx(3), dpToPx(8), dpToPx(3));
                    GradientDrawable eb = new GradientDrawable();
                    eb.setShape(GradientDrawable.RECTANGLE);
                    eb.setCornerRadius(dpToPx(8));
                    eb.setColor(Color.parseColor(isScamGuard ? "#28EF4444" : (isClip ? "#220284C7" : "#2210B981")));
                    eb.setStroke(dpToPx(1), Color.parseColor(isScamGuard ? "#88EF4444" : (isClip ? "#6638BDF8" : "#6610B981")));
                    chip.setBackground(eb);
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    lp.setMargins(0, 0, dpToPx(5), 0);
                    chip.setLayoutParams(lp);
                    chip.setOnClickListener(v -> {
                        v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                        if (isScamGuard) {
                            executeAction("SCAM_CHECK");
                        } else if (isClip) {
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
        if (!data.detectedWritingDna.isEmpty() && !"DETAILED".equalsIgnoreCase(replyFilter)) {
            sb.append(data.detectedWritingDna).append("\n");
        }
        if (lastChatProfile != null && !lastChatProfile.meStyleFingerprint.isEmpty() && !"DETAILED".equalsIgnoreCase(replyFilter)) {
            sb.append(lastChatProfile.meStyleFingerprint).append("\n");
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
        if (resultsContainer != null) {
            resultsContainer.removeAllViews();
        }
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
        String cleanName = userName != null ? userName.trim() : "";
        String cleanBio = userBio != null ? userBio.trim() : "";
        if (cleanName.isEmpty() && cleanBio.isEmpty()) return "";
        StringBuilder sb = new StringBuilder("\n[USER IDENTITY — WHO [ME] IS]: ");
        if (!cleanName.isEmpty()) {
            sb.append("Name/Aliases: \"").append(cleanName).append("\". ");
        }
        if (!cleanBio.isEmpty()) {
            sb.append("Role/Profile: \"").append(cleanBio).append("\".");
        }
        sb.append("\n");
        return sb.toString();
    }

    private String fetchWikipediaFacts(String queryText) {
        return CopilotWebHelper.fetchWikipediaFacts(queryText);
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
                            setSkeletonVisible(true);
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
                                    setSkeletonVisible(false);
                                    displayResults("VISION_SCAN", resp);
                                });
                            }
                        } catch (Exception e) {
                            mainHandler.post(() -> {
                                setSkeletonVisible(false);
                                displayError(CopilotModels.explain(e.getMessage()));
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
        return false;
    }

    private void markNativeModelDiscontinued(String modelId, String errMsg) {
        if (modelId == null || errMsg == null) return;
        String id = modelId.trim().toLowerCase().replace("models/", "");
        if (id.isEmpty() || id.equals("gemini-flash-latest") || id.equals("gemini-flash-lite-latest")) return;
        if (!CopilotModels.isModelGone(errMsg)) return;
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
        if (modelId == null) return CopilotModels.GEMINI_LATEST;
        String cleaned = modelId.trim().replace("models/", "").replaceAll("\\s+", "-");
        if (cleaned.isEmpty() || isDiscontinuedNativeGeminiModel(cleaned)) {
            return CopilotModels.GEMINI_LATEST;
        }
        return cleaned;
    }

    private static boolean isNonRetryableAuthOrQuotaError(String msg) {
        return CopilotModels.isKeyProblem(msg) || CopilotModels.isLimit(msg) || (msg != null && msg.contains("HTTP 403"));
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
        String primaryModel = sanitizeNativeGeminiModel(prefs.getString(KEY_MODEL, CopilotModels.GEMINI_LATEST));
        if (primaryModel.toLowerCase().contains("gemma")) {
            primaryModel = CopilotModels.GEMINI_LATEST;
        }

        List<String> visionCandidates = new ArrayList<>();
        visionCandidates.add(primaryModel);
        for (String fb : new String[]{CopilotModels.GEMINI_LATEST, CopilotModels.GEMINI_LITE_LATEST}) {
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

    private void setSkeletonVisible(boolean visible) {
        if (loadingIndicator == null) return;
        loadingIndicator.setVisibility(visible ? View.VISIBLE : View.GONE);
        Object tag = loadingIndicator.getTag();
        if (tag instanceof android.animation.ValueAnimator) {
            android.animation.ValueAnimator anim = (android.animation.ValueAnimator) tag;
            if (visible && !anim.isStarted()) anim.start();
            else if (!visible && anim.isRunning()) anim.cancel();
        }
    }

    private void executeAction(String action) {
        if (moreToolsGrid != null) moreToolsGrid.setVisibility(View.GONE);
        setSkeletonVisible(true);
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
                CopilotTextAnalyzer.ToneSpec toneSpec = CopilotTextAnalyzer.buildToneAndLengthDirective(action, replyFilter);
                String styleDir = toneSpec.overrideShortHabit ? "" : getPersonalStyleDirective();
                String lenDir = getFilterDirective();
                String bioDir = getUserBioDirective();
                String langLockRule = CopilotTextAnalyzer.buildLanguageLockRule(action, hasActiveDraft, lastChatProfile);
                String liveFingerprintLine = (!toneSpec.overrideShortHabit && lastChatProfile != null && !lastChatProfile.meStyleFingerprint.isEmpty())
                        ? ("\n" + lastChatProfile.meStyleFingerprint + "\n")
                        : "";
                String contactToneHint = CopilotToneMemory.buildToneHint(service, currentPackage, currentContactName);
                String contactToneSuffix = contactToneHint.isEmpty() ? "" : (" " + contactToneHint);
                int requestedMaxTokens = toneSpec.recommendedMaxTokens;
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
                    String effectiveContext = toneSpec.overrideShortHabit
                            ? lastExtractedContext.replaceAll("(?m)^(?:Detected \\[ME\\] Writing DNA|\\[LIVE ME TEXTING FINGERPRINT\\]).*$\\n?", "")
                            : lastExtractedContext;
                    systemPrompt = "You are a 1st-Person Human Ghostwriter writing the next text message strictly AS [ME] (the phone owner) to [PARTNER].\n"
                            + "CRITICAL RULES:\n"
                            + "1. IDENTITY: Write strictly in the first person (\"I\", \"me\", \"my\") as the human user [ME]. NEVER identify as an AI, NEVER mention \"Iris\" or \"Iris Copilot\", and NEVER sound like a customer-service bot.\n"
                            + "2. SPEAKER DIRECTION: [ME] is the phone owner sending this message. [PARTNER] is the other person. Answer [PARTNER]'s questions/comments from [ME]'s point of view. If [ME] sent the very last message on screen, write a natural follow-up from [ME] (do NOT answer [ME]'s own message as if you were [PARTNER]).\n"
                            + "3. TOPIC BOUNDARY ISOLATION: Focus 100% on the [ACTIVE CURRENT TOPIC] and the >>> LATEST ACTIVE TURN TO RESPOND TO <<<. Completely ignore any finished discussions inside [OLDER RESOLVED TOPIC — ENDED EARLIER]. Never mix old resolved topics with the new active topic.\n"
                            + "3b. @MENTIONS & BLAME GUARD: Write strictly from [ME]'s own name/role. If a message @tags or addresses another person by name (not [ME]), do NOT reply on their behalf or claim their task—stay in [ME]'s role (acknowledge, coordinate, or ask them for an update). Do NOT automatically apologize or accept personal blame for team/group issues unless the chat clearly shows [ME] is personally responsible.\n"
                            + "4. " + langLockRule + "\n"
                            + "5. TONE & LENGTH: " + toneSpec.promptDirective + contactToneSuffix + styleDir + liveFingerprintLine
                            + "\nReturn ONLY a valid JSON array of 3 strings: [\"reply1\", \"reply2\", \"reply3\"]. No markdown wrapper, no explanation.";
                    userPrompt = bioDir + effectiveContext + "\nGhostwrite 3 ready-to-send replies from [ME] for the active current topic now:";
                } else if ("SCAM_CHECK".equals(action)) {
                    requestedMaxTokens = 950;
                    systemPrompt = "You are an elite Cybersecurity & Anti-Phishing Analyst protecting the phone user. Analyze the messages, sender cues, pressure tactics, payment/OTP requests, and URLs visible on this screen.\n"
                            + "Format strictly as:\n"
                            + "VERDICT: [SAFE | CAUTION | HIGH-RISK SCAM]\n\n"
                            + "RED FLAGS SPOTTED:\n"
                            + "- (List exact domain, urgency, impersonation, KYC/payment, or link anomalies—or state none found)\n\n"
                            + "RECOMMENDED ACTION:\n"
                            + "- (1 clear, practical step for the user right now)";
                    userPrompt = lastExtractedContext + "\nAudit this screen for scams, phishing, and suspicious links:";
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
                    systemPrompt = langLockRule;
                    userPrompt = lastExtractedContext + (hasActiveDraft
                            ? "\nTranslate [ME]'s Current Draft into 3 ready-to-send options now:"
                            : "\nTranslate the screen content and suggest translated replies from [ME]:");
                } else if ("REWRITE".equals(action)) {
                    String effectiveContext = toneSpec.overrideShortHabit
                            ? lastExtractedContext.replaceAll("(?m)^(?:Detected \\[ME\\] Writing DNA|\\[LIVE ME TEXTING FINGERPRINT\\]).*$\\n?", "")
                            : lastExtractedContext;
                    systemPrompt = "You are ghostwriting strictly AS the human user [ME]. Take [ME]'s Current Draft in Input Box (or [ME]'s latest message if no draft) and generate 3 improved 1st-person alternatives that fit the [ACTIVE CURRENT TOPIC].\n"
                            + "1. " + langLockRule + "\n"
                            + "2. TONE & LENGTH: " + toneSpec.promptDirective + contactToneSuffix + styleDir + liveFingerprintLine
                            + "\nNEVER mention Iris Copilot or sound like an AI. Return ONLY a JSON array of 3 strings: [\"version1\", \"version2\", \"version3\"].";
                    userPrompt = bioDir + effectiveContext + "\nRewrite [ME]'s draft:";
                } else if (action.startsWith("REFINE_SHORT:")) {
                    String orig = action.substring("REFINE_SHORT:".length());
                    systemPrompt = "Rewrite the user's 1st-person message in 2 shorter, punchier human variations in the exact same language without losing its meaning. Return ONLY a JSON array of 2 strings: [\"short1\", \"short2\"].";
                    userPrompt = "Original message: \"" + orig + "\"\nMake it shorter and punchier:";
                } else if (action.startsWith("REFINE_DETAIL:")) {
                    requestedMaxTokens = 1400;
                    String orig = action.substring("REFINE_DETAIL:".length());
                    systemPrompt = "Expand the user's 1st-person message into 2 thorough, detailed, articulate human variations (4 to 6 sentences each) in the exact same language. Return ONLY a JSON array of 2 strings: [\"detailed1\", \"detailed2\"].";
                    userPrompt = "Original message: \"" + orig + "\"\nMake it detailed and comprehensive:";
                } else if ("EXPLAIN".equals(action)) {
                    systemPrompt = "Explain the core concept, error, message, or content visible on this screen in clear terms." + lenDir;
                    userPrompt = lastExtractedContext + "\nExplain what is on this screen:";
                } else if (action.startsWith("COMPOSE:")) {
                    String rest = action.substring("COMPOSE:".length());
                    int colonIdx = rest.indexOf(':');
                    String instruction = colonIdx > 0 ? rest.substring(colonIdx + 1) : rest;
                    String effectiveContext = toneSpec.overrideShortHabit
                            ? lastExtractedContext.replaceAll("(?m)^(?:Detected \\[ME\\] Writing DNA|\\[LIVE ME TEXTING FINGERPRINT\\]).*$\\n?", "")
                            : lastExtractedContext;
                    systemPrompt = "You are a 1st-Person Human Ghostwriter composing a message strictly AS [ME] (the phone owner) to [PARTNER]. Based on [ME]'s instruction and the [ACTIVE CURRENT TOPIC]:\n"
                            + "1. " + langLockRule + "\n"
                            + "2. TONE & LENGTH: " + toneSpec.promptDirective + contactToneSuffix + styleDir + liveFingerprintLine
                            + "\nNEVER speak as an AI or mention Iris Copilot. Return ONLY a JSON array of 3 strings: [\"draft1\", \"draft2\", \"draft3\"]. No markdown wrapper, no filler.";
                    userPrompt = bioDir + effectiveContext + "\nGhostwrite 3 messages from [ME] for this instruction: " + instruction;
                } else if (action.startsWith("ASK:")) {
                    String question = action.substring("ASK:".length());
                    String prevContext = !lastAiResponse.isEmpty() ? "\nPrevious Copilot Response:\n" + lastAiResponse + "\n" : "";
                    userPrompt = lastExtractedContext + prevContext + "\nUser Question: " + question;
                }

                boolean includeHistory = action.startsWith("ASK:") || action.startsWith("INTERVIEW_");
                String response = queryLLMDirect(systemPrompt, userPrompt, null, requestedMaxTokens, includeHistory);
                lastAiResponse = response != null ? response : "";
                mainHandler.post(() -> {
                    setSkeletonVisible(false);
                    displayResults(action, response);
                });
            } catch (Exception e) {
                Log.e(TAG, "Error executing Copilot AI action", e);
                mainHandler.post(() -> {
                    setSkeletonVisible(false);
                    displayError(CopilotModels.explain(e.getMessage()));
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

        boolean isToneFilteredAction = "REPLY".equals(action) || "REWRITE".equals(action) || action.startsWith("COMPOSE:");
        boolean expectsSuggestions = isToneFilteredAction
                || ("TRANSLATE".equals(action) && hasActiveDraft)
                || action.startsWith("REFINE_")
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
            String[] autoBadges = new String[]{"CONCISE", "BALANCED", "COMPLETE"};
            String[] translateBadges = new String[]{"NATURAL", "POLITE", "CONCISE"};
            CopilotTextAnalyzer.ToneSpec activeTone = CopilotTextAnalyzer.buildToneAndLengthDirective(action, replyFilter);
            for (int i = 0; i < items.size(); i++) {
                String badgeLabel;
                if (isToneFilteredAction && "AUTO".equals(replyFilter) && i < autoBadges.length) {
                    badgeLabel = autoBadges[i];
                } else if (isToneFilteredAction) {
                    badgeLabel = activeTone.badgeLabel;
                } else if ("TRANSLATE".equals(action) && hasActiveDraft && i < translateBadges.length) {
                    badgeLabel = "TRANSLATED · " + translateBadges[i];
                } else {
                    badgeLabel = "OPTION " + (i + 1);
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
            Toast.makeText(service, "Saved to " + label, Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {}
    }

    private void addSuggestionCard(final String suggestion, String styleBadge) {
        LinearLayout card = new LinearLayout(service);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dpToPx(13), dpToPx(10), dpToPx(12), dpToPx(10));

        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dpToPx(14));
        bg.setColor(Color.parseColor("#14FFFFFF"));
        bg.setStroke(dpToPx(1), Color.parseColor("#22FFFFFF"));
        card.setBackground(bg);

        // Top Row: Subtle Category Label + More (•••) + [Insert] + [Send ↗]
        LinearLayout topRow = new LinearLayout(service);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);
        topRow.setPadding(0, 0, 0, dpToPx(5));

        TextView badgeTv = new TextView(service);
        badgeTv.setText(styleBadge != null ? styleBadge : "SUGGESTION");
        badgeTv.setTextColor(Color.parseColor("#7DD3FC"));
        badgeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        badgeTv.setTypeface(TYPEFACE_MEDIUM);
        badgeTv.setLetterSpacing(0.06f);
        topRow.addView(badgeTv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        final LinearLayout extraRow = new LinearLayout(service);
        extraRow.setOrientation(LinearLayout.HORIZONTAL);
        extraRow.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        extraRow.setPadding(0, dpToPx(8), 0, 0);
        extraRow.setVisibility(View.GONE);

        TextView moreBtn = new TextView(service);
        moreBtn.setText("\u2022\u2022\u2022");
        moreBtn.setTextColor(Color.parseColor("#94A3B8"));
        moreBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        moreBtn.setPadding(dpToPx(8), dpToPx(3), dpToPx(8), dpToPx(3));
        moreBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            extraRow.setVisibility(extraRow.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
        });
        topRow.addView(moreBtn);

        // Insert Pill
        TextView injectBtn = new TextView(service);
        injectBtn.setText("Insert");
        injectBtn.setTextColor(Color.parseColor("#00F2FF"));
        injectBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        injectBtn.setTypeface(TYPEFACE_MEDIUM);
        injectBtn.setPadding(dpToPx(10), dpToPx(4), dpToPx(10), dpToPx(4));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setCornerRadius(dpToPx(10));
        btnBg.setColor(Color.parseColor("#1C00F2FF"));
        btnBg.setStroke(dpToPx(1), Color.parseColor("#4D00F2FF"));
        injectBtn.setBackground(btnBg);
        injectBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            boolean success = injectText(suggestion);
            if (!success) {
                Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
            }
            hideCard();
        });
        topRow.addView(injectBtn);

        // Crisp Vector Send Button (when Send node is available)
        if (lastSendButtonNode != null) {
            LinearLayout sendNowBtn = new LinearLayout(service);
            sendNowBtn.setOrientation(LinearLayout.HORIZONTAL);
            sendNowBtn.setGravity(Gravity.CENTER);
            sendNowBtn.setPadding(dpToPx(9), dpToPx(4), dpToPx(9), dpToPx(4));
            GradientDrawable sendBg = new GradientDrawable();
            sendBg.setCornerRadius(dpToPx(10));
            sendBg.setColor(Color.parseColor("#00F2FF"));
            sendNowBtn.setBackground(sendBg);

            TextView sendLbl = new TextView(service);
            sendLbl.setText("Send ");
            sendLbl.setTextColor(Color.parseColor("#061018"));
            sendLbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
            sendLbl.setTypeface(TYPEFACE_MEDIUM);
            sendNowBtn.addView(sendLbl);

            android.widget.ImageView arrowIv = CopilotVectorIcons.iconView(
                    service, CopilotVectorIcons.IconType.SEND, 12f, Color.parseColor("#061018"));
            sendNowBtn.addView(arrowIv);

            LinearLayout.LayoutParams sendLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            sendLp.setMargins(dpToPx(6), 0, 0, 0);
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

        // Clean Readable Body Text — 1-tap inserts directly into the app!
        TextView tv = new TextView(service);
        tv.setText(suggestion);
        tv.setTextColor(Color.parseColor("#F8FAFC"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        tv.setTypeface(TYPEFACE_REGULAR);
        tv.setLineSpacing(0, 1.26f);
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            boolean success = injectText(suggestion);
            if (!success) {
                Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
            }
            hideCard();
        });
        card.addView(tv);

        // Clean Secondary Actions Row
        extraRow.addView(createSecondaryCardAction("Shorter", v -> executeAction("REFINE_SHORT:" + suggestion)));
        extraRow.addView(createSecondaryCardAction("Expand", v -> executeAction("REFINE_DETAIL:" + suggestion)));
        extraRow.addView(createSecondaryCardAction("Copy", v -> {
            copyToClipboard(suggestion);
            Toast.makeText(service, "Copied", Toast.LENGTH_SHORT).show();
        }));
        extraRow.addView(createSecondaryCardAction("Save Note", v -> saveToIrisItemQueue("copilot_saved_notes", suggestion, "Notes")));
        card.addView(extraRow);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dpToPx(7));
        resultsContainer.addView(card, lp);
    }

    private View createSecondaryCardAction(String label, View.OnClickListener onClick) {
        TextView tv = new TextView(service);
        tv.setText(label);
        tv.setTextColor(Color.parseColor("#94A3B8"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        tv.setTypeface(TYPEFACE_MEDIUM);
        tv.setPadding(dpToPx(8), dpToPx(4), dpToPx(8), dpToPx(4));
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            onClick.onClick(v);
        });
        return tv;
    }

    private void addTextCard(String content) {
        LinearLayout card = new LinearLayout(service);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dpToPx(13), dpToPx(11), dpToPx(13), dpToPx(10));

        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dpToPx(14));
        bg.setColor(Color.parseColor("#14FFFFFF"));
        bg.setStroke(dpToPx(1), Color.parseColor("#1FFFFFFF"));
        card.setBackground(bg);

        TextView tv = new TextView(service);
        tv.setText(content);
        tv.setTextColor(Color.parseColor("#F1F5F9"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        tv.setTypeface(TYPEFACE_REGULAR);
        tv.setLineSpacing(0, 1.32f);
        tv.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            copyToClipboard(content);
            Toast.makeText(service, "Copied", Toast.LENGTH_SHORT).show();
        });
        card.addView(tv);

        LinearLayout btnRow = new LinearLayout(service);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        btnRow.setPadding(0, dpToPx(8), 0, 0);

        btnRow.addView(createSecondaryCardAction("Save Task", v -> saveToIrisItemQueue("copilot_saved_tasks", content, "Tasks")));
        btnRow.addView(createSecondaryCardAction("Save Note", v -> saveToIrisItemQueue("copilot_saved_notes", content, "Notes")));
        btnRow.addView(createSecondaryCardAction("Copy", v -> {
            copyToClipboard(content);
            Toast.makeText(service, "Copied", Toast.LENGTH_SHORT).show();
        }));

        TextView insertBtn = new TextView(service);
        insertBtn.setText("Insert");
        insertBtn.setTextColor(Color.parseColor("#00F2FF"));
        insertBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        insertBtn.setTypeface(TYPEFACE_MEDIUM);
        insertBtn.setPadding(dpToPx(10), dpToPx(4), dpToPx(10), dpToPx(4));
        insertBtn.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            boolean success = injectText(content);
            if (!success) {
                Toast.makeText(service, "Copied to clipboard", Toast.LENGTH_SHORT).show();
            }
            hideCard();
        });
        btnRow.addView(insertBtn);

        card.addView(btnRow);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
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
            int start = Math.max(0, arr.length() - 10);
            int num = 1;
            for (int i = start; i < arr.length(); i++) {
                String fact = arr.optString(i, "").trim();
                if (!fact.isEmpty()) {
                    if (fact.length() > 200) fact = fact.substring(0, 200) + "...";
                    sb.append(num++).append(". ").append(fact).append("\n");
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
        return queryLLMDirect(systemPrompt, userPrompt, null, 850);
    }

    private String queryLLMDirect(String systemPrompt, String userPrompt, String cleanUserTurnForHistory) throws Exception {
        return queryLLMDirect(systemPrompt, userPrompt, cleanUserTurnForHistory, 850);
    }

    private String queryLLMDirect(String systemPrompt, String userPrompt, String cleanUserTurnForHistory, int maxTokens) throws Exception {
        return queryLLMDirect(systemPrompt, userPrompt, cleanUserTurnForHistory, maxTokens, true);
    }

    private String queryLLMDirect(String systemPrompt, String userPrompt, String cleanUserTurnForHistory, int maxTokens, boolean includeHistory) throws Exception {
        final int effectiveMaxTokens = Math.max(256, Math.min(2048, maxTokens));
        String memoryBlock = loadNativeMemoryBlock();
        String enrichedSystemPrompt = systemPrompt + (memoryBlock.isEmpty() ? "" : ("\n" + memoryBlock));
        SharedPreferences prefs = service.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String backend = prefs.getString(KEY_BACKEND, "GEMINI");
        String rawApiKey = prefs.getString(KEY_API_KEY, "");
        String rawGeminiKey = prefs.getString(KEY_GEMINI_KEY, "");
        String rawGroqKey = prefs.getString(KEY_GROQ_KEY, "");
        String rawNvidiaKey = prefs.getString(KEY_NVIDIA_KEY, "");
        encryptPlainKeys(prefs);
        String nvidiaKey = IrisKeystorePlugin.decryptNative(rawNvidiaKey);
        String model = prefs.getString(KEY_MODEL, CopilotModels.GEMINI_LATEST);

        CopilotKeys.Choice choice = CopilotKeys.pick(backend, IrisKeystorePlugin.decryptNative(rawGeminiKey),
                IrisKeystorePlugin.decryptNative(rawGroqKey), nvidiaKey, IrisKeystorePlugin.decryptNative(rawApiKey));
        if (choice == null) {
            boolean somethingSaved = !(rawApiKey + rawGeminiKey + rawGroqKey + rawNvidiaKey).isEmpty();
            throw new Exception(CopilotKeys.whyMissing(backend, somethingSaved, !nvidiaKey.isEmpty()));
        }
        String effectiveBackend = choice.backend;
        String effectiveKey = choice.key;

        String rawResult;
        if ("NVIDIA".equals(effectiveBackend)) {
            rawResult = callNvidiaDirect(effectiveKey, CopilotKeys.models(prefs.getString(KEY_NVIDIA_MODELS, "")), enrichedSystemPrompt, userPrompt, effectiveMaxTokens, includeHistory);
        } else if ("GROQ".equalsIgnoreCase(effectiveBackend)) {
            String groqModel = prefs.getString(KEY_GROQ_MODEL, "");
            if (groqModel.isEmpty()) {
                String found = discoverActiveGroqModel(effectiveKey.trim(), "");
                if (found != null) {
                    groqModel = found;
                    prefs.edit().putString(KEY_GROQ_MODEL, found).apply();
                }
            }
            try {
                rawResult = callGroqDirect(effectiveKey.trim(), groqModel, enrichedSystemPrompt, userPrompt, effectiveMaxTokens, includeHistory);
            } catch (Exception firstErr) {
                if (isNonRetryableAuthOrQuotaError(firstErr.getMessage())) {
                    throw firstErr;
                }
                String fallback = discoverActiveGroqModel(effectiveKey.trim(), groqModel);
                if (fallback != null && !fallback.equals(groqModel)) {
                    prefs.edit().putString(KEY_GROQ_MODEL, fallback).apply();
                    rawResult = callGroqDirect(effectiveKey.trim(), fallback, enrichedSystemPrompt, userPrompt, effectiveMaxTokens, includeHistory);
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
                rawResult = callGeminiDirect(effectiveKey.trim(), cleanModel, enrichedSystemPrompt, userPrompt, effectiveMaxTokens, includeHistory);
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
                for (String evergreen : new String[]{CopilotModels.GEMINI_LATEST, CopilotModels.GEMINI_LITE_LATEST}) {
                    if (!evergreen.equals(cleanModel) && !isDiscontinuedNativeGeminiModel(evergreen) && !fallbackCandidates.contains(evergreen)) {
                        fallbackCandidates.add(evergreen);
                    }
                }
                String recovered = null;
                for (String fbModel : fallbackCandidates) {
                    try {
                        recovered = callGeminiDirect(effectiveKey.trim(), fbModel, enrichedSystemPrompt, userPrompt, effectiveMaxTokens, includeHistory);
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

    private String callGroqDirect(String apiKey, String modelId, String systemPrompt, String userPrompt, int maxTokens, boolean includeHistory) throws Exception {
        return callOpenAIStyle("Groq", "https://api.groq.com/openai/v1/chat/completions", 14000, apiKey, modelId, systemPrompt, userPrompt, maxTokens, includeHistory);
    }

    private String callNvidiaDirect(String apiKey, List<String> models, String systemPrompt, String userPrompt, int maxTokens, boolean includeHistory) throws Exception {
        if (models.isEmpty()) {
            throw new Exception("Copilot has no NVIDIA model yet. Open IRIS with internet on, then try again.");
        }
        Exception firstErr = null;
        for (String model : models) {
            try {
                return callOpenAIStyle("NVIDIA", "https://integrate.api.nvidia.com/v1/chat/completions", 30000, apiKey, model, systemPrompt, userPrompt, maxTokens, includeHistory);
            } catch (Exception err) {
                if (firstErr == null) firstErr = err;
                if (!CopilotModels.isModelGone(err.getMessage())) throw err;
            }
        }
        throw firstErr;
    }

    private String callOpenAIStyle(String name, String address, int readTimeout, String apiKey, String modelId, String systemPrompt, String userPrompt, int maxTokens, boolean includeHistory) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(address);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + apiKey);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(readTimeout);
            conn.setDoOutput(true);

            JSONObject body = new JSONObject();
            body.put("model", modelId);
            JSONArray messages = new JSONArray();
            messages.put(new JSONObject().put("role", "system").put("content", systemPrompt));
            if (includeHistory) {
                JSONArray history = loadNativeConversationHistory();
                int histStart = Math.max(0, history.length() - 4);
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
            }
            messages.put(new JSONObject().put("role", "user").put("content", userPrompt));
            body.put("messages", messages);
            body.put("max_tokens", Math.max(maxTokens, CopilotModels.MIN_OUTPUT_TOKENS));

            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes("UTF-8"));
            }

            int code = conn.getResponseCode();
            if (code == 200) {
                String resp = readStream(conn.getInputStream());
                JSONObject json = new JSONObject(resp);
                return CopilotModels.withoutThinking(json.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content", ""));
            } else {
                throw new Exception(name + " HTTP " + code + ": " + readStream(conn.getErrorStream()));
            }
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    private String callGeminiDirect(String apiKey, String modelId, String systemPrompt, String userPrompt, int maxTokens, boolean includeHistory) throws Exception {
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
            boolean isGemma = modelId != null && modelId.toLowerCase().contains("gemma");
            if (isGemma) {
                String combinedPrompt = "[System Instructions]:\n" + systemPrompt + "\n\n[User Request]:\n" + userPrompt;
                contents.put(new JSONObject().put("role", "user").put("parts", new JSONArray().put(new JSONObject().put("text", combinedPrompt))));
                body.put("contents", contents);
            } else {
                // Guarantee strict user/model alternation starting with "user" so Gemini never returns HTTP 400
                String lastRole = "";
                if (includeHistory) {
                    JSONArray history = loadNativeConversationHistory();
                    int histStart = Math.max(0, history.length() - 4);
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
                }
                contents.put(new JSONObject().put("role", "user").put("parts", new JSONArray().put(new JSONObject().put("text", userPrompt))));
                body.put("contents", contents);
                body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", systemPrompt))));
            }

            body.put("generationConfig", new JSONObject().put("maxOutputTokens", Math.max(maxTokens, CopilotModels.MIN_OUTPUT_TOKENS)));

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
                    double bestScore = 0;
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
                        double score = CopilotModels.geminiScore(rawName);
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
                    String best = null;
                    double bestScore = Double.NEGATIVE_INFINITY;
                    for (int i = 0; i < data.length(); i++) {
                        JSONObject entry = data.getJSONObject(i);
                        String id = entry.optString("id", "");
                        if (id.equals(failedModel) || !entry.optBoolean("active", true)) continue;
                        double score = CopilotModels.groqScore(id, entry.optLong("created", 0));
                        if (score > bestScore) {
                            bestScore = score;
                            best = id;
                        }
                    }
                    return best;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String readStream(InputStream is) {
        return CopilotWebHelper.readStream(is);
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
