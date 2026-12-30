package com.stitch.iris.launcher;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.IOException;

@CapacitorPlugin(name = "IrisUpdater")
public class IrisUpdaterPlugin extends Plugin {
    private static final String TAG = "IrisUpdater";
    private static final long OPEN_CHECK_MS = 2500L;
    private static final int OPEN_ATTEMPTS = 2;

    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean busy = false;
    private boolean resumed = true;
    private boolean leftIris = false;
    private Runnable whenResumed;

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "").trim();
        if (!UpdateFile.isAllowedUrl(url)) {
            call.reject("Invalid update download URL");
            return;
        }
        main.post(() -> {
            if (busy) {
                call.reject("The update is already being downloaded.");
                return;
            }
            busy = true;
            if (canInstall()) {
                download(call);
                return;
            }
            try {
                startActivityForResult(call, new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())), "onPermissionResult");
            } catch (RuntimeException e) {
                Log.w(TAG, "Could not open the install permission", e);
                finish(call, false, true);
            }
        });
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @ActivityCallback
    private void onPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            busy = false;
            return;
        }
        if (canInstall()) download(call);
        else finish(call, false, true);
    }

    private void download(PluginCall call) {
        String url = call.getString("url", "").trim();
        String sha256 = call.getString("sha256", "");
        new Thread(() -> {
            try {
                File folder = new File(getContext().getCacheDir(), "updates");
                File apk = UpdateFile.fetch(url, sha256, folder, percent -> {
                    JSObject event = new JSObject();
                    event.put("progress", percent);
                    notifyListeners("progress", event);
                });
                main.post(() -> open(call, apk, 1));
            } catch (IOException | RuntimeException e) {
                Log.w(TAG, "Update download failed", e);
                main.post(() -> {
                    busy = false;
                    call.reject("Update download failed: " + e.getMessage());
                });
            }
        }, "iris-update").start();
    }

    private void open(PluginCall call, File apk, int attempt) {
        if (!resumed) {
            whenResumed = () -> open(call, apk, attempt);
            return;
        }
        Activity activity = getActivity();
        leftIris = false;
        try {
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not open the installer", e);
            finish(call, false, false);
            return;
        }
        main.postDelayed(() -> {
            if (leftIris) finish(call, true, false);
            else if (attempt < OPEN_ATTEMPTS) open(call, apk, attempt + 1);
            else finish(call, false, false);
        }, OPEN_CHECK_MS);
    }

    private void finish(PluginCall call, boolean started, boolean permissionRequired) {
        busy = false;
        JSObject result = new JSObject();
        result.put("started", started);
        result.put("permissionRequired", permissionRequired);
        call.resolve(result);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        resumed = false;
        leftIris = true;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        resumed = true;
        Runnable next = whenResumed;
        whenResumed = null;
        if (next != null) main.post(next);
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacksAndMessages(null);
        super.handleOnDestroy();
    }
}
