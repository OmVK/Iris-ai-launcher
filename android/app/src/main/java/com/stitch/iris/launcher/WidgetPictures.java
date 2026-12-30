package com.stitch.iris.launcher;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Picture;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;

import java.io.ByteArrayOutputStream;

final class WidgetPictures {
    private static final int PREVIEW_MAX = 420;

    private WidgetPictures() {}

    static Picture record(View view) {
        Picture picture = new Picture();
        view.draw(picture.beginRecording(view.getWidth(), view.getHeight()));
        picture.endRecording();
        return picture;
    }

    static byte[] encode(Picture picture) {
        Bitmap bitmap;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            Bitmap hardware = Bitmap.createBitmap(picture, picture.getWidth(), picture.getHeight(), Bitmap.Config.HARDWARE);
            bitmap = hardware.copy(Bitmap.Config.ARGB_8888, false);
            hardware.recycle();
        } else {
            bitmap = Bitmap.createBitmap(picture.getWidth(), picture.getHeight(), Bitmap.Config.ARGB_8888);
            new Canvas(bitmap).drawPicture(picture);
        }
        return encode(bitmap);
    }

    private static byte[] encode(Bitmap bitmap) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            bitmap.compress(Bitmap.CompressFormat.WEBP_LOSSY, 92, out);
        } else {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        bitmap.recycle();
        return out.toByteArray();
    }

    static String mimeType() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? "image/webp" : "image/png";
    }

    static AppWidgetProviderInfo findProvider(Context context, String flattened) {
        ComponentName name = flattened == null ? null : ComponentName.unflattenFromString(flattened);
        if (name == null) return null;
        for (AppWidgetProviderInfo info : AppWidgetManager.getInstance(context).getInstalledProviders()) {
            if (name.equals(info.provider)) return info;
        }
        return null;
    }

    static byte[] preview(Context context, String flattened) {
        try {
            AppWidgetProviderInfo info = findProvider(context, flattened);
            if (info == null) return null;
            Drawable drawable = info.loadPreviewImage(context, 0);
            if (drawable == null) drawable = info.loadIcon(context, 0);
            if (drawable == null) return null;
            int width = drawable.getIntrinsicWidth() > 0 ? drawable.getIntrinsicWidth() : 192;
            int height = drawable.getIntrinsicHeight() > 0 ? drawable.getIntrinsicHeight() : 192;
            float scale = Math.min(1f, PREVIEW_MAX / (float) Math.max(width, height));
            int w = Math.max(1, Math.round(width * scale));
            int h = Math.max(1, Math.round(height * scale));
            Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            drawable.setBounds(0, 0, w, h);
            drawable.draw(new Canvas(bitmap));
            return encode(bitmap);
        } catch (Exception | OutOfMemoryError e) {
            android.util.Log.w("IrisWidgets", "Could not draw a widget preview", e);
            return null;
        }
    }
}
