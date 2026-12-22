package com.stitch.iris.launcher;

import java.util.Set;

public final class AppProfileKey {
    public static final String CLONE_DELIMITER = "__u";

    public static final class Parsed {
        public final String rawPackageName;
        public final long userSerial;
        public final boolean isClone;

        public Parsed(String rawPackageName, long userSerial, boolean isClone) {
            this.rawPackageName = rawPackageName;
            this.userSerial = userSerial;
            this.isClone = isClone;
        }
    }

    private AppProfileKey() {}

    public static String buildKey(String packageName, long userSerial, long primarySerial) {
        if (packageName == null) return "";
        if (userSerial == primarySerial) {
            return packageName;
        }
        return packageName + CLONE_DELIMITER + userSerial;
    }

    public static Parsed parse(String appKey, long primarySerial) {
        if (appKey == null || appKey.isEmpty()) {
            return new Parsed("", primarySerial, false);
        }
        int idx = appKey.lastIndexOf(CLONE_DELIMITER);
        if (idx > 0 && idx + CLONE_DELIMITER.length() < appKey.length()) {
            String rawPkg = appKey.substring(0, idx);
            String serialPart = appKey.substring(idx + CLONE_DELIMITER.length());
            try {
                long serial = Long.parseLong(serialPart);
                boolean clone = serial != primarySerial;
                return new Parsed(rawPkg, serial, clone);
            } catch (NumberFormatException ignored) {
                return new Parsed(appKey, primarySerial, false);
            }
        }
        return new Parsed(appKey, primarySerial, false);
    }

    public static String disambiguateLabel(
            String label,
            boolean isClone,
            Set<String> primaryPkgAndLabels,
            String rawPackageName
    ) {
        String safeLabel = label != null ? label.trim() : "";
        if (!isClone || safeLabel.isEmpty()) {
            return safeLabel;
        }
        String composite = (rawPackageName != null ? rawPackageName : "") + ":" + safeLabel;
        if (primaryPkgAndLabels != null && primaryPkgAndLabels.contains(composite)) {
            return safeLabel + " (Dual)";
        }
        return safeLabel;
    }
}
