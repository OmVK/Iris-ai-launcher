package com.stitch.iris.launcher;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.provider.Settings;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

final class SpecialAccessReader {
    private static final String OVERLAY = "android.permission.SYSTEM_ALERT_WINDOW";
    private static final String ALL_FILES = "android.permission.MANAGE_EXTERNAL_STORAGE";

    private final Context context;
    private final Set<String> accessibility;
    private final Set<String> notifications;

    SpecialAccessReader(Context context) {
        this.context = context;
        accessibility = readPackages(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        notifications = readPackages("enabled_notification_listeners");
    }

    private Set<String> readPackages(String setting) {
        try {
            return packagesOf(Settings.Secure.getString(context.getContentResolver(), setting));
        } catch (Exception e) {
            return new HashSet<>();
        }
    }

    static Set<String> packagesOf(String components) {
        Set<String> packages = new HashSet<>();
        if (components == null) return packages;
        for (String component : components.split(":")) {
            int slash = component.indexOf('/');
            if (slash > 0) packages.add(component.substring(0, slash));
        }
        return packages;
    }

    List<String> read(PackageInfo info) {
        List<String> access = new ArrayList<>();
        if (accessibility.contains(info.packageName)) access.add("accessibility");
        if (notifications.contains(info.packageName)) access.add("notifications");
        if (isAllowed(info, OVERLAY, "android:system_alert_window")) access.add("overlay");
        if (isAllowed(info, ALL_FILES, "android:manage_external_storage")) access.add("all_files");
        return access;
    }

    @SuppressWarnings("deprecation")
    private boolean isAllowed(PackageInfo info, String permission, String op) {
        if (info.requestedPermissions == null || info.applicationInfo == null
                || !Arrays.asList(info.requestedPermissions).contains(permission)) return false;
        try {
            AppOpsManager ops = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            int mode = ops.checkOpNoThrow(op, info.applicationInfo.uid, info.packageName);
            if (mode == AppOpsManager.MODE_ALLOWED) return true;
            return mode == AppOpsManager.MODE_DEFAULT
                    && context.getPackageManager().checkPermission(permission, info.packageName) == PackageManager.PERMISSION_GRANTED;
        } catch (Exception e) {
            return false;
        }
    }
}
