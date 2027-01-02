package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.TextPaint;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

final class DrawerChip extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint picture = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final DrawerIcons icons;
    private JSONObject box = new JSONObject();

    DrawerChip(Context context, DrawerIcons icons) {
        super(context);
        this.icons = icons;
    }

    void show(JSONObject next) {
        box = next;
        String label = next.optString("label");
        setContentDescription(label.isEmpty() ? null : label);
        setClickable(next.has("tap"));
        invalidate();
    }

    int tapIndex() {
        return box.optInt("tap", -1);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float edge = (float) box.optDouble("edgeWidth", 0);
        float radius = Math.min((float) box.optDouble("radius", 0), getHeight() / 2f);
        for (String name : new String[]{"fill", "glow"}) {
            int color = box.optInt(name);
            if (color == 0) continue;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(color);
            canvas.drawRoundRect(0, 0, getWidth(), getHeight(), radius, radius, paint);
        }
        if (edge > 0 && box.optInt("edge") != 0) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(edge);
            paint.setColor(box.optInt("edge"));
            float half = edge / 2f;
            canvas.drawRoundRect(half, half, getWidth() - half, getHeight() - half, radius - half, radius - half, paint);
        }
        JSONArray parts = box.optJSONArray("parts");
        if (parts == null) return;
        for (int i = 0; i < parts.length(); i++) {
            JSONObject part = parts.optJSONObject(i);
            if (part == null) continue;
            float x = (float) part.optDouble("x");
            float middle = (float) part.optDouble("middle");
            String image = part.optString("image");
            if (!image.isEmpty()) {
                int size = part.optInt("size");
                Bitmap bitmap = icons.get(image, size, 0f);
                if (bitmap != null) canvas.drawBitmap(bitmap, Math.round(x), Math.round(middle - size / 2f), picture);
                continue;
            }
            text.setTypeface(DrawerFont.get(getContext(), part.optInt("weight", 400)));
            text.setTextSize((float) part.optDouble("size", 20));
            text.setLetterSpacing((float) part.optDouble("spacing", 0));
            text.setColor(part.optInt("color", 0xFFFFFFFF));
            canvas.drawText(part.optString("text"), x, middle - (text.ascent() + text.descent()) / 2f, text);
        }
    }
}
