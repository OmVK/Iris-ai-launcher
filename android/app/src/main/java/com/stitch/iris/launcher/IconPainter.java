package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.TextPaint;

final class IconPainter {
    private final Context context;
    private final DrawerIcons icons;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint picture = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);

    IconPainter(Context context, DrawerIcons icons) {
        this.context = context;
        this.icons = icons;
    }

    void draw(Canvas canvas, DrawerCell.Look look, DrawerCell.App app, float left, float top, float scale) {
        float u = look.unit;
        float size = look.icon * u;
        float radius = look.radius * u;
        float stroke = look.stroke > 0f ? look.stroke : u;
        float half = stroke / 2f;
        canvas.save();
        canvas.scale(scale, scale, left + size / 2f, top + size / 2f);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(look.iconFill);
        canvas.drawRoundRect(left, top, left + size, top + size, radius, radius, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        paint.setColor(look.iconEdge);
        canvas.drawRoundRect(left + half, top + half, left + size - half, top + size - half, radius - half, radius - half, paint);
        int inner = Math.round(look.picture * u);
        Bitmap bitmap = icons.get(app.source, inner, look.corner * u);
        if (bitmap != null) {
            canvas.drawBitmap(bitmap, Math.round(left + (size - inner) / 2f), Math.round(top + (size - inner) / 2f), picture);
        }
        canvas.restore();
        if (app.badge > 0) drawBadge(canvas, look, app, left + size, top);
    }

    private void drawBadge(Canvas canvas, DrawerCell.Look look, DrawerCell.App app, float right, float top) {
        float u = look.unit;
        String count = app.badge > 99 ? "99+" : String.valueOf(app.badge);
        text.setTypeface(DrawerFont.get(context, 700));
        text.setTextSize(10f * u);
        float height = (look.numbers ? 18f : 12f) * u;
        float width = look.numbers ? Math.max(height, text.measureText(count) + 10f * u) : height;
        float x = right + 4f * u - width;
        float y = top - 4f * u;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFF020617);
        canvas.drawRoundRect(x, y, x + width, y + height, height / 2f, height / 2f, paint);
        paint.setColor(look.accent);
        canvas.drawRoundRect(x + u, y + u, x + width - u, y + height - u, height / 2f, height / 2f, paint);
        if (!look.numbers) return;
        text.setColor(0xFF020617);
        text.setTextAlign(Paint.Align.CENTER);
        canvas.drawText(count, x + width / 2f, y + height / 2f - (text.ascent() + text.descent()) / 2f, text);
    }
}
