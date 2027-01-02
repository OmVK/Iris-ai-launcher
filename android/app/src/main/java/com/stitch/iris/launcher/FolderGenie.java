package com.stitch.iris.launcher;

final class FolderGenie {
    private FolderGenie() {}

    private static float eased(float p, boolean lead) {
        if (p <= 0f) return 0f;
        if (p >= 1f) return 1f + (p - 1f) * 0.35f;
        return lead ? 1f - (float) Math.pow(1f - p, 1.6) : (float) Math.pow(p, 1.7);
    }

    private static float between(float a, float b, float t) {
        return a + (b - a) * t;
    }

    static void corners(float p, float left, float top, float right, float bottom, float width, float height, float[] out) {
        float lead = eased(p, true);
        float trail = eased(p, false);
        boolean fromBelow = (top + bottom) / 2f > height / 2f;
        float upper = fromBelow ? lead : trail;
        float lower = fromBelow ? trail : lead;
        out[0] = between(left, 0f, upper);
        out[1] = between(top, 0f, upper);
        out[2] = between(right, width, upper);
        out[3] = between(top, 0f, upper);
        out[4] = between(right, width, lower);
        out[5] = between(bottom, height, lower);
        out[6] = between(left, 0f, lower);
        out[7] = between(bottom, height, lower);
    }

    static int windowHeight(int apps, float cell, float gap, float chrome, float least, float most, float ceiling) {
        int rows = (apps + 3) / 4;
        float list = Math.max(least, Math.min(most, rows * cell + Math.max(0, rows - 1) * gap));
        return Math.round(Math.min(ceiling, chrome + list));
    }
}
