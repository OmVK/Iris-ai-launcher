package com.stitch.iris.launcher;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public final class CopilotToneMemory {
    private static final String PREFS_NAME = "iris_copilot_tone_memory";
    private static final String PREFIX_CONTACT = "contact:";
    private static final String PREFIX_APP = "app:";

    public static final String TONE_FORMAL = "FORMAL";
    public static final String TONE_CASUAL = "CASUAL";
    public static final String TONE_NEUTRAL = "NEUTRAL";

    private static final Set<String> FORMAL_PACKAGES = new HashSet<>(Arrays.asList(
            "com.google.android.gm",
            "com.microsoft.office.outlook",
            "com.slack",
            "com.microsoft.teams",
            "com.linkedin.android",
            "com.yahoo.mobile.client.android.mail",
            "ch.protonmail.android"
    ));

    private static final Set<String> CASUAL_PACKAGES = new HashSet<>(Arrays.asList(
            "com.whatsapp",
            "com.whatsapp.w4b",
            "org.telegram.messenger",
            "com.instagram.android",
            "com.snapchat.android",
            "com.discord",
            "com.facebook.orca",
            "org.thoughtcrime.securesms"
    ));

    private CopilotToneMemory() {}

    public static String defaultToneForPackage(String packageName) {
        if (packageName == null || packageName.isEmpty()) return TONE_NEUTRAL;
        String base = AppProfileKey.parse(packageName, 0L).rawPackageName.toLowerCase(Locale.ROOT);
        if (FORMAL_PACKAGES.contains(base)) return TONE_FORMAL;
        if (CASUAL_PACKAGES.contains(base)) return TONE_CASUAL;
        return TONE_NEUTRAL;
    }

    public static String normalizeTone(String raw) {
        if (raw == null) return TONE_NEUTRAL;
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (TONE_FORMAL.equals(upper) || TONE_CASUAL.equals(upper)) return upper;
        return TONE_NEUTRAL;
    }

    public static void saveContactTone(Context context, String contactName, String tone) {
        if (context == null || contactName == null || contactName.trim().isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(PREFIX_CONTACT + contactName.trim().toLowerCase(Locale.ROOT), normalizeTone(tone)).apply();
    }

    public static void saveAppTone(Context context, String packageName, String tone) {
        if (context == null || packageName == null || packageName.trim().isEmpty()) return;
        String base = AppProfileKey.parse(packageName, 0L).rawPackageName.toLowerCase(Locale.ROOT);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(PREFIX_APP + base, normalizeTone(tone)).apply();
    }

    public static String resolveTone(Context context, String packageName, String contactName) {
        if (context != null) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (contactName != null && !contactName.trim().isEmpty()) {
                String cKey = PREFIX_CONTACT + contactName.trim().toLowerCase(Locale.ROOT);
                if (prefs.contains(cKey)) {
                    return normalizeTone(prefs.getString(cKey, TONE_NEUTRAL));
                }
            }
            if (packageName != null && !packageName.trim().isEmpty()) {
                String base = AppProfileKey.parse(packageName, 0L).rawPackageName.toLowerCase(Locale.ROOT);
                String aKey = PREFIX_APP + base;
                if (prefs.contains(aKey)) {
                    return normalizeTone(prefs.getString(aKey, TONE_NEUTRAL));
                }
            }
        }
        return defaultToneForPackage(packageName);
    }

    public static String buildToneHint(Context context, String packageName, String contactName) {
        String tone = resolveTone(context, packageName, contactName);
        if (TONE_FORMAL.equals(tone)) {
            return "Tone preference: professional, clear, and polite.";
        }
        if (TONE_CASUAL.equals(tone)) {
            return "Tone preference: natural, warm, and conversational.";
        }
        return "";
    }
}
