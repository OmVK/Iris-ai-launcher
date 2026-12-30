package com.stitch.iris.launcher;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Context;
import android.graphics.Picture;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.util.SizeF;
import android.view.ContextThemeWrapper;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class WidgetStage {
    private static final String TAG = "IrisWidgets";
    private static final int HOST_ID = 0x1815;
    private static final long SETTLE_MS = 50L;
    private static final long TOUCH_INTERVAL_MS = 70L;
    private static final long TOUCH_BOOST_MS = 1500L;
    private static final long TAP_MS = 60L;

    interface Listener {
        void onPicture(int id, int version, boolean scrollable);
    }

    private static final class Entry {
        final int id;
        final HostedWidgetView view;
        volatile byte[] bytes;
        volatile int version;
        boolean dirty = true;
        boolean scheduled;
        boolean encoding;
        long lastPictureAt;
        long boostUntil;
        long downTime;
        Runnable task;

        Entry(int id, HostedWidgetView view) {
            this.id = id;
            this.view = view;
        }
    }

    private static final class Host extends AppWidgetHost {
        Host(Context context) {
            super(context, HOST_ID);
        }

        @Override
        protected AppWidgetHostView onCreateView(Context context, int appWidgetId, AppWidgetProviderInfo info) {
            return new HostedWidgetView(context);
        }
    }

    private final Activity activity;
    private final Listener listener;
    private final Host host;
    private final AppWidgetManager manager;
    private final FrameLayout stage;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService encoder = Executors.newSingleThreadExecutor();
    private final Map<Integer, Entry> entries = new ConcurrentHashMap<>();
    private boolean started = true;
    private boolean listening = false;
    private boolean active = false;
    private long intervalMs = 500L;
    private int nextVersion = (int) (System.currentTimeMillis() / 1000L % 1_000_000L);

    WidgetStage(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        host = new Host(activity.getApplicationContext());
        manager = AppWidgetManager.getInstance(activity.getApplicationContext());
        stage = new FrameLayout(activity);
        stage.setTranslationX(-20000f);
        stage.setClipChildren(false);
        stage.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
        stage.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        ViewGroup content = activity.findViewById(android.R.id.content);
        content.addView(stage, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    AppWidgetHost host() {
        return host;
    }

    byte[] picture(int id) {
        Entry entry = entries.get(id);
        return entry == null ? null : entry.bytes;
    }

    int version(int id) {
        Entry entry = entries.get(id);
        return entry == null || entry.bytes == null ? 0 : entry.version;
    }

    boolean canScroll(int id) {
        Entry entry = entries.get(id);
        return entry != null && entry.view.canScroll();
    }

    Set<Integer> ownIds() {
        Set<Integer> ids = new HashSet<>();
        for (int id : host.getAppWidgetIds()) ids.add(id);
        return ids;
    }

    boolean show(int id, int width, int height) {
        AppWidgetProviderInfo info = manager.getAppWidgetInfo(id);
        if (info == null || !ownIds().contains(id)) {
            drop(id);
            return false;
        }
        Entry entry = entries.get(id);
        if (entry == null) {
            int theme = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? android.R.style.Theme_DeviceDefault_DayNight : android.R.style.Theme_DeviceDefault;
            HostedWidgetView view = (HostedWidgetView) host.createView(new ContextThemeWrapper(activity, theme), id, info);
            entry = new Entry(id, view);
            entries.put(id, entry);
            final Entry created = entry;
            view.setOnChanged(() -> markDirty(created));
            stage.addView(view, new FrameLayout.LayoutParams(width, height));
            tellSize(view, width, height);
        } else if (entry.view.getLayoutParams().width != width || entry.view.getLayoutParams().height != height) {
            entry.view.setLayoutParams(new FrameLayout.LayoutParams(width, height));
            tellSize(entry.view, width, height);
        }
        updateListening();
        markDirty(entry);
        return true;
    }

    private void tellSize(HostedWidgetView view, int width, int height) {
        float density = activity.getResources().getDisplayMetrics().density;
        AppWidgetProviderInfo info = view.getAppWidgetInfo();
        Rect padding = info == null ? new Rect() : AppWidgetHostView.getDefaultPaddingForWidget(activity, info.provider, null);
        int w = Math.round((width + padding.left + padding.right) / density);
        int h = Math.round((height + padding.top + padding.bottom) / density);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            view.updateAppWidgetSize(new Bundle(), Collections.singletonList(new SizeF(w, h)));
        } else {
            view.updateAppWidgetSize(null, w, h, w, h);
        }
    }

    void keepOnly(Set<Integer> ids) {
        for (Integer id : entries.keySet()) {
            if (!ids.contains(id)) drop(id);
        }
    }

    private void drop(int id) {
        Entry entry = entries.remove(id);
        if (entry == null) return;
        entry.view.setOnChanged(null);
        if (entry.task != null) main.removeCallbacks(entry.task);
        stage.removeView(entry.view);
        updateListening();
    }

    void delete(int id) {
        drop(id);
        host.deleteAppWidgetId(id);
    }

    void setActive(boolean isActive, long interval) {
        active = isActive;
        intervalMs = Math.max(200L, interval);
        if (!active) return;
        for (Entry entry : entries.values()) if (entry.dirty) schedule(entry);
    }

    void setStarted(boolean isStarted) {
        started = isStarted;
        updateListening();
    }

    private void updateListening() {
        boolean wanted = started && !entries.isEmpty();
        if (wanted == listening) return;
        try {
            if (wanted) host.startListening();
            else host.stopListening();
            listening = wanted;
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not change widget updates", e);
        }
    }

    private void markDirty(Entry entry) {
        entry.dirty = true;
        schedule(entry);
    }

    private void schedule(Entry entry) {
        if (entry.scheduled || entry.encoding || (!active && entry.bytes != null)) return;
        long now = SystemClock.uptimeMillis();
        long gap = now < entry.boostUntil ? TOUCH_INTERVAL_MS : intervalMs;
        long delay = Math.max(entry.lastPictureAt == 0 ? SETTLE_MS : Math.min(SETTLE_MS, gap), entry.lastPictureAt + gap - now);
        entry.scheduled = true;
        entry.task = () -> takePicture(entry);
        main.postDelayed(entry.task, delay);
    }

    private void takePicture(Entry entry) {
        entry.scheduled = false;
        if (entries.get(entry.id) != entry || (!active && entry.bytes != null)) return;
        if (entry.view.getWidth() <= 0 || entry.view.getHeight() <= 0) return;
        entry.lastPictureAt = SystemClock.uptimeMillis();
        entry.dirty = false;
        Picture picture;
        try {
            picture = WidgetPictures.record(entry.view);
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not draw a widget", e);
            return;
        }
        boolean scrollable = entry.view.canScroll();
        entry.encoding = true;
        encoder.execute(() -> {
            byte[] bytes = null;
            try {
                bytes = WidgetPictures.encode(picture);
            } catch (Exception | OutOfMemoryError e) {
                Log.w(TAG, "Could not save a widget picture", e);
            }
            byte[] result = bytes;
            main.post(() -> publish(entry, result, scrollable));
        });
    }

    private void publish(Entry entry, byte[] bytes, boolean scrollable) {
        entry.encoding = false;
        if (entries.get(entry.id) != entry) return;
        if (bytes != null && bytes.length > 0 && !Arrays.equals(bytes, entry.bytes)) {
            entry.bytes = bytes;
            entry.version = ++nextVersion;
            listener.onPicture(entry.id, entry.version, scrollable);
        }
        if (entry.dirty) schedule(entry);
    }

    void touch(int id, String action, float x, float y) {
        Entry entry = entries.get(id);
        if (entry == null) return;
        entry.boostUntil = SystemClock.uptimeMillis() + TOUCH_BOOST_MS;
        float px = x * entry.view.getWidth();
        float py = y * entry.view.getHeight();
        switch (action) {
            case "tap":
                send(entry, MotionEvent.ACTION_DOWN, px, py);
                main.postDelayed(() -> send(entry, MotionEvent.ACTION_UP, px, py), TAP_MS);
                break;
            case "down": send(entry, MotionEvent.ACTION_DOWN, px, py); break;
            case "move": send(entry, MotionEvent.ACTION_MOVE, px, py); break;
            case "up": send(entry, MotionEvent.ACTION_UP, px, py); break;
            default: send(entry, MotionEvent.ACTION_CANCEL, px, py);
        }
    }

    private void send(Entry entry, int action, float x, float y) {
        if (entries.get(entry.id) != entry) return;
        long now = SystemClock.uptimeMillis();
        if (action == MotionEvent.ACTION_DOWN) entry.downTime = now;
        else if (entry.downTime == 0L) return;
        MotionEvent event = MotionEvent.obtain(entry.downTime, now, action, x, y, 0);
        event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {
            entry.view.dispatchTouchEvent(event);
        } catch (RuntimeException e) {
            Log.w(TAG, "A widget could not handle a touch", e);
        } finally {
            event.recycle();
        }
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) entry.downTime = 0L;
    }

    void destroy() {
        started = false;
        active = false;
        keepOnly(Collections.emptySet());
        updateListening();
        main.removeCallbacksAndMessages(null);
        encoder.shutdown();
        ViewGroup parent = (ViewGroup) stage.getParent();
        if (parent != null) parent.removeView(stage);
    }
}
