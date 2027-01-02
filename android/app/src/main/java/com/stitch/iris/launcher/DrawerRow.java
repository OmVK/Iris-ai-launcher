package com.stitch.iris.launcher;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;

import org.json.JSONObject;

final class DrawerRow extends View {
    static final class Look {
        final DrawerCell.Look icon = new DrawerCell.Look();
        float pad, gap, tagGap, tagPad, tagHeight, tagRadius, stroke;
        float nameSize, nameLine, nameSpacing, packageSize, packageLine, packageGap, packageSpacing;
        float sizeSize, sizeSpacing, tagSize, tagSpacing;
        int nameWeight, nameColor, packageWeight, packageColor, sizeWeight, sizeColor, tagWeight, tagColor, tagFill, tagEdge;

        void read(JSONObject o, DrawerCell.Look grid) {
            pad = (float) o.optDouble("pad");
            gap = (float) o.optDouble("gap");
            tagGap = (float) o.optDouble("tagGap");
            tagPad = (float) o.optDouble("tagPad");
            tagHeight = (float) o.optDouble("tagHeight");
            tagRadius = (float) o.optDouble("tagRadius");
            stroke = (float) o.optDouble("stroke", 2);
            nameSize = (float) o.optDouble("nameSize");
            nameLine = (float) o.optDouble("nameLine");
            nameSpacing = (float) o.optDouble("nameSpacing");
            nameWeight = o.optInt("nameWeight", 700);
            nameColor = o.optInt("nameColor", 0xFFFFFFFF);
            packageSize = (float) o.optDouble("packageSize");
            packageLine = (float) o.optDouble("packageLine");
            packageGap = (float) o.optDouble("packageGap");
            packageSpacing = (float) o.optDouble("packageSpacing");
            packageWeight = o.optInt("packageWeight", 400);
            packageColor = o.optInt("packageColor");
            sizeSize = (float) o.optDouble("sizeSize");
            sizeSpacing = (float) o.optDouble("sizeSpacing");
            sizeWeight = o.optInt("sizeWeight", 400);
            sizeColor = o.optInt("sizeColor");
            tagSize = (float) o.optDouble("tagSize");
            tagSpacing = (float) o.optDouble("tagSpacing");
            tagWeight = o.optInt("tagWeight", 700);
            tagColor = o.optInt("tagColor");
            tagFill = o.optInt("tagFill");
            tagEdge = o.optInt("tagEdge");
            icon.unit = grid.unit;
            icon.icon = (float) o.optDouble("icon") / grid.unit;
            icon.picture = (float) o.optDouble("picture") / grid.unit;
            icon.radius = (float) o.optDouble("iconRadius") / grid.unit;
            icon.corner = grid.corner;
            icon.iconFill = grid.iconFill;
            icon.iconEdge = grid.iconEdge;
            icon.accent = grid.accent;
            icon.numbers = grid.numbers;
        }
    }

    private final Look look;
    private final IconPainter painter;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint name = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private DrawerCell.App app;
    private StaticLayout wrapped;
    private CharSequence packageShown = "";
    private float tagWidth, sizeWidth;
    private float scale = 1f;
    private ValueAnimator press;

    DrawerRow(Context context, Look look, DrawerIcons icons) {
        super(context);
        this.look = look;
        painter = new IconPainter(context, icons);
    }

    void show(DrawerCell.App next) {
        app = next;
        setContentDescription(next.label);
        requestLayout();
        invalidate();
    }

    void iconBounds(int[] out) {
        getLocationInWindow(out);
        int size = Math.round(look.icon.icon * look.icon.unit);
        out[0] += Math.round(look.pad);
        out[1] += (getHeight() - size) / 2;
        out[2] = size;
    }

    private void use(int weight, float size, float spacing, int color) {
        text.setTypeface(DrawerFont.get(getContext(), weight));
        text.setTextSize(size);
        text.setLetterSpacing(spacing);
        text.setColor(color);
    }

    private float nameLeft() {
        return look.pad + look.icon.icon * look.icon.unit + look.gap;
    }

    private float nameHeight() {
        return (wrapped == null ? 1 : wrapped.getLineCount()) * look.nameLine;
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int width = MeasureSpec.getSize(widthSpec);
        use(look.sizeWeight, look.sizeSize, look.sizeSpacing, look.sizeColor);
        sizeWidth = text.measureText(app.size);
        use(look.tagWeight, look.tagSize, look.tagSpacing, look.tagColor);
        tagWidth = text.measureText(app.category) + look.tagPad * 2f;
        int room = Math.max(1, (int) (width - look.pad - sizeWidth - look.tagGap - tagWidth - nameLeft()));
        name.setTypeface(DrawerFont.get(getContext(), look.nameWeight));
        name.setTextSize(look.nameSize);
        name.setLetterSpacing(look.nameSpacing);
        name.setColor(look.nameColor);
        wrapped = name.measureText(app.label) <= room ? null
            : StaticLayout.Builder.obtain(app.label, 0, app.label.length(), name, room).setAlignment(Layout.Alignment.ALIGN_NORMAL).build();
        use(look.packageWeight, look.packageSize, look.packageSpacing, look.packageColor);
        packageShown = TextUtils.ellipsize(app.id, text, room, TextUtils.TruncateAt.END);
        float content = Math.max(look.icon.icon * look.icon.unit, Math.max(look.tagHeight, nameHeight() + look.packageGap + look.packageLine));
        setMeasuredDimension(width, Math.round(content + look.pad * 2f));
    }

    @Override
    public void setPressed(boolean pressed) {
        if (pressed != isPressed()) {
            if (press != null) press.cancel();
            press = ValueAnimator.ofFloat(scale, pressed ? 0.88f : 1f).setDuration(pressed ? 90 : 240);
            press.addUpdateListener(a -> {
                scale = (float) a.getAnimatedValue();
                invalidate();
            });
            press.start();
        }
        super.setPressed(pressed);
    }

    private void write(Canvas canvas, CharSequence words, float left, float middle) {
        canvas.drawText(words, 0, words.length(), left, middle - (text.ascent() + text.descent()) / 2f, text);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (app == null) return;
        float middle = getHeight() / 2f;
        float size = look.icon.icon * look.icon.unit;
        painter.draw(canvas, look.icon, app, look.pad, Math.round(middle - size / 2f), scale);
        float left = nameLeft();
        float top = middle - (nameHeight() + look.packageGap + look.packageLine) / 2f;
        float shift = look.nameLine / 2f - (name.ascent() + name.descent()) / 2f;
        int lines = wrapped == null ? 1 : wrapped.getLineCount();
        for (int i = 0; i < lines; i++) {
            int from = wrapped == null ? 0 : wrapped.getLineStart(i);
            int to = wrapped == null ? app.label.length() : wrapped.getLineVisibleEnd(i);
            canvas.drawText(app.label, from, to, left, top + i * look.nameLine + shift, name);
        }
        use(look.packageWeight, look.packageSize, look.packageSpacing, look.packageColor);
        write(canvas, packageShown, left, top + nameHeight() + look.packageGap + look.packageLine / 2f);

        float tagLeft = getWidth() - look.pad - tagWidth;
        float tagTop = middle - look.tagHeight / 2f;
        float half = look.stroke / 2f;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(look.tagFill);
        canvas.drawRoundRect(tagLeft, tagTop, tagLeft + tagWidth, tagTop + look.tagHeight, look.tagRadius, look.tagRadius, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(look.stroke);
        paint.setColor(look.tagEdge);
        canvas.drawRoundRect(tagLeft + half, tagTop + half, tagLeft + tagWidth - half, tagTop + look.tagHeight - half, look.tagRadius - half, look.tagRadius - half, paint);
        use(look.tagWeight, look.tagSize, look.tagSpacing, look.tagColor);
        write(canvas, app.category, tagLeft + look.tagPad, middle);
        use(look.sizeWeight, look.sizeSize, look.sizeSpacing, look.sizeColor);
        write(canvas, app.size, tagLeft - look.tagGap - sizeWidth, middle);
    }
}
