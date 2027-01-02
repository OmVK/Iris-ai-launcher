package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.text.TextPaint;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

final class FolderCard extends View {
    private static final class Mark {
        float x, y, w, h, radius, edgeWidth, size, spacing;
        int fill, edge, color, weight;
        boolean dashed;
        String image, text;
    }

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint picture = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final DrawerIcons icons;
    private Mark[] marks = new Mark[0];
    private int height = 1;
    private float[] origin = new float[4];

    FolderCard(Context context, DrawerIcons icons) {
        super(context);
        this.icons = icons;
    }

    void show(JSONObject card) {
        JSONArray list = card.optJSONArray("marks");
        int count = list == null ? 0 : list.length();
        marks = new Mark[count];
        for (int i = 0; i < count; i++) {
            JSONObject o = list.optJSONObject(i);
            Mark m = new Mark();
            m.x = (float) o.optDouble("x", 0);
            m.y = (float) o.optDouble("y", 0);
            m.w = (float) o.optDouble("w", 0);
            m.h = (float) o.optDouble("h", 0);
            m.radius = (float) o.optDouble("radius", 0);
            m.fill = o.optInt("fill");
            m.edge = o.optInt("edge");
            m.edgeWidth = (float) o.optDouble("edgeWidth", 0);
            m.dashed = o.optBoolean("dashed");
            m.image = o.optString("image");
            m.text = o.optString("text");
            m.size = (float) o.optDouble("size", 0);
            m.spacing = (float) o.optDouble("spacing", 0);
            m.weight = o.optInt("weight", 400);
            m.color = o.optInt("color");
            marks[i] = m;
        }
        JSONArray from = card.optJSONArray("origin");
        for (int i = 0; i < 4; i++) origin[i] = from == null ? 0f : (float) from.optDouble(i, 0);
        height = Math.max(1, card.optInt("h", 1));
        setContentDescription(card.optString("label"));
        requestLayout();
        invalidate();
    }

    void originInWindow(float[] out) {
        int[] at = new int[2];
        getLocationInWindow(at);
        for (int i = 0; i < 4; i++) out[i] = origin[i] + at[i % 2];
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        setMeasuredDimension(MeasureSpec.getSize(widthSpec), height);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        for (Mark m : marks) {
            if (!m.image.isEmpty()) {
                int size = Math.round(Math.min(m.w, m.h));
                Bitmap bitmap = icons.get(m.image, size, m.radius);
                if (bitmap != null) canvas.drawBitmap(bitmap, Math.round(m.x + (m.w - size) / 2f), Math.round(m.y + (m.h - size) / 2f), picture);
                continue;
            }
            if (!m.text.isEmpty()) {
                text.setTypeface(DrawerFont.get(getContext(), m.weight));
                text.setTextSize(m.size);
                text.setLetterSpacing(m.spacing);
                text.setColor(m.color);
                canvas.drawText(m.text, m.x, m.y + m.h / 2f - (text.ascent() + text.descent()) / 2f, text);
                continue;
            }
            float radius = Math.min(m.radius, Math.min(m.w, m.h) / 2f);
            if (m.fill != 0) {
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(m.fill);
                canvas.drawRoundRect(m.x, m.y, m.x + m.w, m.y + m.h, radius, radius, paint);
            }
            if (m.edge != 0 && m.edgeWidth > 0) {
                float half = m.edgeWidth / 2f;
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(m.edgeWidth);
                paint.setColor(m.edge);
                paint.setPathEffect(m.dashed ? new DashPathEffect(new float[]{m.edgeWidth * 3f, m.edgeWidth * 3f}, 0f) : null);
                canvas.drawRoundRect(m.x + half, m.y + half, m.x + m.w - half, m.y + m.h - half, radius - half, radius - half, paint);
                paint.setPathEffect(null);
            }
        }
    }
}
