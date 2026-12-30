package com.stitch.iris.launcher;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

final class AppIconVersion {
    private static final String STORE = "iris_icon_versions";
    private static final String BASE_URL = "https://localhost/__iris_icon__/";

    private AppIconVersion() {}

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    static void markChanged(Context context, String rawPackage) {
        if (rawPackage != null && !rawPackage.isEmpty()) {
            store(context).edit().putLong(rawPackage, System.currentTimeMillis()).apply();
        }
    }

    static void forget(Context context, String rawPackage) {
        if (rawPackage != null) store(context).edit().remove(rawPackage).apply();
    }

    static long of(Context context, String rawPackage) {
        long updated = 0L;
        try {
            updated = context.getPackageManager().getPackageInfo(rawPackage, 0).lastUpdateTime;
        } catch (PackageManager.NameNotFoundException | RuntimeException ignored) {}
        return Math.max(updated, store(context).getLong(rawPackage, 0L));
    }

    static String url(String packageId, long version) {
        return BASE_URL + packageId + (version > 0 ? "?v=" + Long.toString(version, 36) : "");
    }

    static boolean belongsTo(String iconKey, String rawPackage) {
        return iconKey.equals(rawPackage) || iconKey.startsWith(rawPackage + "__u");
    }
}
