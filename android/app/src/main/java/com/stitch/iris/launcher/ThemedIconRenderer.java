package com.stitch.iris.launcher;

import android.content.Context;
import android.content.pm.LauncherActivityInfo;
import android.content.pm.LauncherApps;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.Rect;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.LruCache;

import java.io.ByteArrayOutputStream;
import java.util.List;

final class ThemedIconRenderer {
    private static final int LAYER_SIZE = 216;
    private static final int ICON_SIZE = 128;
    private static final int MARGIN = 6;
    private static final int VISIBLE_ALPHA = 24;
    private static final LruCache<String, byte[]> cache = new LruCache<>(120);

    private ThemedIconRenderer() {}

    static Integer parseTint(String hex) {
        if (hex == null || !hex.matches("[0-9a-fA-F]{6}")) return null;
        return 0xFF000000 | Integer.parseInt(hex, 16);
    }

    static int[] visibleBounds(int[] pixels, int width, int height) {
        int left = width, top = height, right = -1, bottom = -1;
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                if ((pixels[y * width + x] >>> 24) < VISIBLE_ALPHA) continue;
                if (x < left) left = x;
                if (x > right) right = x;
                if (y < top) top = y;
                if (y > bottom) bottom = y;
            }
        }
        return right < 0 ? null : new int[]{left, top, right + 1, bottom + 1};
    }

    static byte[] render(Context context, String packageId, String tintHex) {
        Integer tint = parseTint(tintHex);
        if (tint == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return null;
        String key = packageId + "|" + tintHex;
        byte[] cached = cache.get(key);
        if (cached != null) return cached.length > 0 ? cached : null;
        byte[] bytes = null;
        try {
            Drawable symbol = loadSymbol(context, packageId);
            if (symbol != null) bytes = draw(symbol, tint);
        } catch (Exception | OutOfMemoryError e) {
            android.util.Log.w("IrisThemedIcon", "Could not draw a themed icon", e);
        }
        cache.put(key, bytes == null ? new byte[0] : bytes);
        return bytes;
    }

    static void clear() {
        cache.evictAll();
    }

    private static Drawable loadSymbol(Context context, String packageId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return null;
        LauncherApps launcherApps = (LauncherApps) context.getSystemService(Context.LAUNCHER_APPS_SERVICE);
        AppProfileKey.Parsed parsed = LauncherPlugin.parseTargetApp(context, packageId);
        List<LauncherActivityInfo> activities = launcherApps.getActivityList(
            parsed.rawPackageName, LauncherPlugin.resolveTargetUserHandle(context, parsed));
        if (activities == null || activities.isEmpty()) return null;
        Drawable icon = activities.get(0).getIcon(0);
        return icon instanceof AdaptiveIconDrawable ? ((AdaptiveIconDrawable) icon).getMonochrome() : null;
    }

    private static byte[] draw(Drawable symbol, int tint) {
        Bitmap layer = Bitmap.createBitmap(LAYER_SIZE, LAYER_SIZE, Bitmap.Config.ARGB_8888);
        Drawable drawable = symbol.mutate();
        drawable.setBounds(0, 0, LAYER_SIZE, LAYER_SIZE);
        drawable.draw(new Canvas(layer));
        int[] pixels = new int[LAYER_SIZE * LAYER_SIZE];
        layer.getPixels(pixels, 0, LAYER_SIZE, 0, 0, LAYER_SIZE, LAYER_SIZE);
        int[] bounds = visibleBounds(pixels, LAYER_SIZE, LAYER_SIZE);
        if (bounds == null) {
            layer.recycle();
            return null;
        }
        Rect visible = new Rect(bounds[0], bounds[1], bounds[2], bounds[3]);

        float scale = (ICON_SIZE - 2f * MARGIN) / Math.max(visible.width(), visible.height());
        float width = visible.width() * scale;
        float height = visible.height() * scale;
        android.graphics.RectF target = new android.graphics.RectF(
            (ICON_SIZE - width) / 2f, (ICON_SIZE - height) / 2f, (ICON_SIZE + width) / 2f, (ICON_SIZE + height) / 2f);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setColorFilter(new PorterDuffColorFilter(tint, PorterDuff.Mode.SRC_IN));
        Bitmap result = Bitmap.createBitmap(ICON_SIZE, ICON_SIZE, Bitmap.Config.ARGB_8888);
        new Canvas(result).drawBitmap(layer, visible, target, paint);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        result.compress(Bitmap.CompressFormat.PNG, 100, out);
        layer.recycle();
        result.recycle();
        return out.toByteArray();
    }
}
