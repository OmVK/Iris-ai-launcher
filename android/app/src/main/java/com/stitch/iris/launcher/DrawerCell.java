package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;

final class DrawerCell extends View {
    static final class Look {
        float unit = 1f;
        int columns = 5;
        float icon = 48f;
        float picture = 31f;
        float radius = 10f;
        float textSize = 10f;
        float inset = 10f;
        float side = 6f;
        float gap = 6f;
        float line = 12.5f;
        float corner = 8f;
        float spacing = 0f;
        float press = 0.95f;
        float stroke = 0f;
        int weight = 400;
        boolean labels = true;
        boolean numbers;
        int iconFill;
        int iconEdge;
        int text;
        int accent;

        float labelHeight() {
            return labels ? (gap + line) * unit : 0f;
        }

        int cellHeight() {
            return Math.round((inset * 2f + icon) * unit + labelHeight());
        }
    }

    static final class App {
        String id;
        String label;
        String source;
        String size = "";
        String category = "";
        int badge;
    }

    private final Look look;
    private final IconPainter painter;
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private App app;
    private CharSequence shown;
    private int shownWidth = -1;

    DrawerCell(Context context, Look look, DrawerIcons icons) {
        super(context);
        this.look = look;
        painter = new IconPainter(context, icons);
    }

    void show(App next) {
        app = next;
        shownWidth = -1;
        setContentDescription(next.label);
        invalidate();
    }

    void iconBounds(int[] out) {
        getLocationInWindow(out);
        int size = Math.round(look.icon * look.unit);
        out[0] += (getWidth() - size) / 2;
        out[1] += Math.round(look.inset * look.unit);
        out[2] = size;
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        setMeasuredDimension(MeasureSpec.getSize(widthSpec), look.cellHeight());
    }

    @Override
    public void setPressed(boolean pressed) {
        if (pressed != isPressed()) {
            float scale = pressed ? look.press : 1f;
            animate().scaleX(scale).scaleY(scale).setDuration(pressed ? 60 : 160).start();
        }
        super.setPressed(pressed);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (app == null) return;
        float u = look.unit;
        float size = look.icon * u;
        float left = (getWidth() - size) / 2f;
        float top = look.inset * u;
        painter.draw(canvas, look, app, left, top, 1f);
        if (look.labels) drawLabel(canvas, top + size + look.gap * u);
    }

    private void drawLabel(Canvas canvas, float top) {
        float u = look.unit;
        text.setTypeface(DrawerFont.get(getContext(), look.weight));
        text.setLetterSpacing(look.spacing);
        text.setTextSize(look.textSize * u);
        text.setColor(look.text);
        text.setTextAlign(Paint.Align.LEFT);
        int room = Math.round(getWidth() - look.side * 2f * u);
        if (room != shownWidth) {
            shownWidth = room;
            shown = TextUtils.ellipsize(app.label, text, room, TextUtils.TruncateAt.END);
        }
        float width = text.measureText(shown, 0, shown.length());
        float line = look.line * u;
        float base = top + line / 2f - (text.ascent() + text.descent()) / 2f;
        canvas.drawText(shown, 0, shown.length(), (getWidth() - width) / 2f, base, text);
    }
}
