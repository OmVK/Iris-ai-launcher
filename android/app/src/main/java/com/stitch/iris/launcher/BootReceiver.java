package com.stitch.iris.launcher;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

public class BootReceiver extends BroadcastReceiver {
    private static final String TAG = "IrisBootReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            if (Build.VERSION.SDK_INT >= 35) {
                Log.d(TAG, "Android 15+ boot detected; Accessibility/Notification services bind automatically");
                return;
            }
            Log.d(TAG, "Boot/Update detected, starting Iris KeepAlive service");
            try {
                Intent serviceIntent = new Intent(context, IrisKeepAliveService.class);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent);
                } else {
                    context.startService(serviceIntent);
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed to start KeepAlive service on boot", e);
            }
        }
    }
}
