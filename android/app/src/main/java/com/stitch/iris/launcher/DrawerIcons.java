package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.LruCache;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class DrawerIcons {
    private final LruCache<String, Bitmap> ready = new LruCache<>(600);
    private final Set<String> waiting = new HashSet<>();
    private final ExecutorService worker = Executors.newFixedThreadPool(2);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Context context;
    private final Runnable onReady;
    private boolean announced;

    DrawerIcons(Context context, Runnable onReady) {
        this.context = context.getApplicationContext();
        this.onReady = onReady;
    }

    Bitmap get(String source, int size, float corner) {
        if (source == null || source.isEmpty() || size <= 0) return null;
        String key = size + "|" + Math.round(corner) + "|" + source;
        Bitmap bitmap = ready.get(key);
        if (bitmap == null && waiting.add(key)) worker.execute(() -> load(key, source, size, corner));
        return bitmap;
    }

    void clear() {
        ready.evictAll();
    }

    private void load(String key, String source, int size, float corner) {
        Bitmap made = null;
        try {
            byte[] bytes = read(source);
            if (bytes != null) made = fit(bytes, size, corner);
        } catch (Exception | OutOfMemoryError ignored) {}
        Bitmap result = made;
        main.post(() -> {
            waiting.remove(key);
            if (result == null) return;
            ready.put(key, result);
            if (announced) return;
            announced = true;
            main.postDelayed(() -> {
                announced = false;
                onReady.run();
            }, 32);
        });
    }

    private byte[] read(String source) {
        if (source.startsWith("data:")) {
            return Base64.decode(source.substring(source.indexOf(',') + 1), Base64.DEFAULT);
        }
        Uri uri = Uri.parse(source);
        String path = uri.getPath();
        int at = path == null ? -1 : path.indexOf("/__iris_icon__/");
        if (at < 0) return null;
        String packageId = path.substring(at + "/__iris_icon__/".length()).trim();
        String query = uri.getEncodedQuery();
        String tint = null;
        if (query != null) {
            for (String part : query.split("&")) if (part.startsWith("tint=")) tint = part.substring(5);
        }
        byte[] themed = tint == null ? null : ThemedIconRenderer.render(context, packageId, tint);
        return themed != null ? themed : LauncherPlugin.getOrCreateAppIconBytes(context, packageId);
    }

    private static Bitmap fit(byte[] bytes, int size, float corner) {
        Bitmap source = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (source == null) return null;
        float scale = Math.min((float) size / source.getWidth(), (float) size / source.getHeight());
        Matrix matrix = new Matrix();
        matrix.setScale(scale, scale);
        float left = (size - source.getWidth() * scale) / 2f;
        float top = (size - source.getHeight() * scale) / 2f;
        matrix.postTranslate(left, top);
        BitmapShader shader = new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        shader.setLocalMatrix(matrix);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setShader(shader);
        Bitmap drawn = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        new Canvas(drawn).drawRoundRect(new RectF(left, top, size - left, size - top), corner, corner, paint);
        Bitmap uploaded = drawn.copy(Bitmap.Config.HARDWARE, false);
        Bitmap result = uploaded != null ? uploaded : drawn;
        result.setDensity(Bitmap.DENSITY_NONE);
        return result;
    }
}
