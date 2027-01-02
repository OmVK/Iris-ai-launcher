package com.stitch.iris.launcher;

import android.app.Activity;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.IBinder;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;

final class DrawerWindow {
    private static final int UNDER_KEYBOARD = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM;

    private final Activity activity;
    private final FrameLayout root;
    private final WindowManager windows;
    private final Runnable onFailed;
    private boolean wanted;
    private WindowManager.LayoutParams params;

    DrawerWindow(Activity activity, View drawer, Runnable onFailed) {
        this.activity = activity;
        this.onFailed = onFailed;
        windows = activity.getWindowManager();
        root = new FrameLayout(activity) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                return super.dispatchKeyEvent(event) || activity.dispatchKeyEvent(event);
            }

            @Override
            public boolean dispatchTouchEvent(MotionEvent event) {
                return activity.dispatchTouchEvent(event);
            }
        };
        root.addView(drawer, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    void show() {
        wanted = true;
        attach();
    }

    private void attach() {
        if (!wanted || params != null || activity.isFinishing() || activity.isDestroyed()) return;
        View decor = activity.getWindow().getDecorView();
        IBinder token = decor.getWindowToken();
        if (token == null) {
            decor.postDelayed(this::attach, 50);
            return;
        }
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_PANEL,
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | UNDER_KEYBOARD
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT);
        p.token = token;
        p.gravity = Gravity.TOP | Gravity.LEFT;
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING;
        p.preferredDisplayModeId = activity.getWindow().getAttributes().preferredDisplayModeId;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            p.setFitInsetsTypes(0);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        try {
            windows.addView(root, p);
            params = p;
        } catch (RuntimeException e) {
            android.util.Log.w("IrisDrawer", "Drawer window could not open", e);
            onFailed.run();
        }
    }

    void hide() {
        wanted = false;
        if (params == null) return;
        params = null;
        try {
            windows.removeViewImmediate(root);
        } catch (RuntimeException ignored) {}
    }

    void setTyping(boolean on) {
        allow(UNDER_KEYBOARD, on);
    }

    void setTouchable(boolean on) {
        allow(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, on);
    }

    private void allow(int flag, boolean on) {
        if (params == null) return;
        int flags = on ? params.flags & ~flag : params.flags | flag;
        if (flags == params.flags) return;
        params.flags = flags;
        windows.updateViewLayout(root, params);
    }
}
