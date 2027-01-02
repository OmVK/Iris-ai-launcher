package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Typeface;

import java.util.HashMap;
import java.util.Map;

final class DrawerFont {
    private static final Map<Integer, Typeface> faces = new HashMap<>();

    private DrawerFont() {}

    static Typeface get(Context context, int weight) {
        int key = Math.max(100, Math.min(800, weight));
        Typeface face = faces.get(key);
        if (face != null) return face;
        try {
            face = new Typeface.Builder(context.getAssets(), "fonts/jetbrains-mono-latin.ttf")
                .setFontVariationSettings("'wght' " + key)
                .setWeight(key)
                .build();
        } catch (Exception ignored) {}
        if (face == null) face = Typeface.MONOSPACE;
        faces.put(key, face);
        return face;
    }
}
