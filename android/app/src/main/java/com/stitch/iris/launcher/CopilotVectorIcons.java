package com.stitch.iris.launcher;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;

public final class CopilotVectorIcons {

    public enum IconType {
        SPARKLE,
        MIC,
        VISION,
        SEND,
        INSERT,
        REFRESH,
        CLOSE,
        COPY,
        CHEVRON_DOWN
    }

    private CopilotVectorIcons() {}

    public static int dp(Context ctx, float dp) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, dp, ctx.getResources().getDisplayMetrics()));
    }

    public static ImageView iconView(Context ctx, IconType type, float sizeDp, int color) {
        ImageView iv = new ImageView(ctx);
        int px = dp(ctx, sizeDp);
        iv.setImageDrawable(create(ctx, type, sizeDp, color));
        iv.setLayoutParams(new ViewGroup.LayoutParams(px, px));
        iv.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        return iv;
    }

    public static Drawable create(final Context ctx, final IconType type, final float sizeDp, final int color) {
        final int sizePx = dp(ctx, sizeDp);
        final float stroke = Math.max(2f, dp(ctx, 1.65f));

        return new Drawable() {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

            {
                paint.setColor(color);
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(stroke);
                paint.setStrokeCap(Paint.Cap.ROUND);
                paint.setStrokeJoin(Paint.Join.ROUND);

                fillPaint.setColor(color);
                fillPaint.setStyle(Paint.Style.FILL);
            }

            @Override
            public int getIntrinsicWidth() {
                return sizePx;
            }

            @Override
            public int getIntrinsicHeight() {
                return sizePx;
            }

            @Override
            public void draw(Canvas c) {
                float w = getBounds().width() > 0 ? getBounds().width() : sizePx;
                float h = getBounds().height() > 0 ? getBounds().height() : sizePx;
                float cx = getBounds().left + w * 0.5f;
                float cy = getBounds().top + h * 0.5f;
                float r = Math.min(w, h) * 0.38f;

                switch (type) {
                    case SPARKLE: {
                        // Main 4-point AI star
                        float sx = cx - r * 0.12f;
                        float sy = cy + r * 0.08f;
                        float sr = r * 0.92f;
                        Path star = buildFourPointStar(sx, sy, sr, sr * 0.24f);
                        c.drawPath(star, fillPaint);
                        // Small accent star top-right
                        Path mini = buildFourPointStar(cx + r * 0.58f, cy - r * 0.58f, r * 0.36f, r * 0.10f);
                        c.drawPath(mini, fillPaint);
                        break;
                    }
                    case MIC: {
                        RectF cap = new RectF(cx - r * 0.36f, cy - r * 0.85f, cx + r * 0.36f, cy + r * 0.12f);
                        c.drawRoundRect(cap, r * 0.36f, r * 0.36f, paint);
                        RectF arc = new RectF(cx - r * 0.68f, cy - r * 0.45f, cx + r * 0.68f, cy + r * 0.48f);
                        c.drawArc(arc, 0f, 180f, false, paint);
                        c.drawLine(cx, cy + r * 0.48f, cx, cy + r * 0.88f, paint);
                        c.drawLine(cx - r * 0.36f, cy + r * 0.88f, cx + r * 0.36f, cy + r * 0.88f, paint);
                        break;
                    }
                    case VISION: {
                        // Clean scan brackets + center lens circle
                        float b = r * 0.88f;
                        float seg = r * 0.38f;
                        // Top-left
                        c.drawLine(cx - b, cy - b + seg, cx - b, cy - b, paint);
                        c.drawLine(cx - b, cy - b, cx - b + seg, cy - b, paint);
                        // Top-right
                        c.drawLine(cx + b - seg, cy - b, cx + b, cy - b, paint);
                        c.drawLine(cx + b, cy - b, cx + b, cy - b + seg, paint);
                        // Bottom-left
                        c.drawLine(cx - b, cy + b - seg, cx - b, cy + b, paint);
                        c.drawLine(cx - b, cy + b, cx - b + seg, cy + b, paint);
                        // Bottom-right
                        c.drawLine(cx + b - seg, cy + b, cx + b, cy + b, paint);
                        c.drawLine(cx + b, cy + b - seg, cx + b, cy + b, paint);
                        // Center lens
                        c.drawCircle(cx, cy, r * 0.34f, paint);
                        break;
                    }
                    case SEND: {
                        // Crisp upward-right arrow
                        float d = r * 0.72f;
                        c.drawLine(cx - d * 0.75f, cy + d * 0.75f, cx + d * 0.75f, cy - d * 0.75f, paint);
                        c.drawLine(cx - d * 0.1f, cy - d * 0.75f, cx + d * 0.75f, cy - d * 0.75f, paint);
                        c.drawLine(cx + d * 0.75f, cy - d * 0.75f, cx + d * 0.75f, cy + d * 0.1f, paint);
                        break;
                    }
                    case INSERT: {
                        // Return / insert arrow (↵)
                        float d = r * 0.78f;
                        Path p = new Path();
                        p.moveTo(cx + d * 0.65f, cy - d * 0.55f);
                        p.lineTo(cx + d * 0.65f, cy + d * 0.2f);
                        p.lineTo(cx - d * 0.65f, cy + d * 0.2f);
                        c.drawPath(p, paint);
                        c.drawLine(cx - d * 0.65f, cy + d * 0.2f, cx - d * 0.22f, cy - d * 0.22f, paint);
                        c.drawLine(cx - d * 0.65f, cy + d * 0.2f, cx - d * 0.22f, cy + d * 0.62f, paint);
                        break;
                    }
                    case REFRESH: {
                        RectF oval = new RectF(cx - r * 0.78f, cy - r * 0.78f, cx + r * 0.78f, cy + r * 0.78f);
                        c.drawArc(oval, -45f, 285f, false, paint);
                        float ax = cx + r * 0.55f;
                        float ay = cy - r * 0.55f;
                        c.drawLine(ax - r * 0.32f, ay, ax + r * 0.06f, ay, paint);
                        c.drawLine(ax + r * 0.06f, ay, ax + r * 0.06f, ay - r * 0.34f, paint);
                        break;
                    }
                    case CLOSE: {
                        float d = r * 0.64f;
                        c.drawLine(cx - d, cy - d, cx + d, cy + d, paint);
                        c.drawLine(cx + d, cy - d, cx - d, cy + d, paint);
                        break;
                    }
                    case COPY: {
                        RectF front = new RectF(cx - r * 0.55f, cy - r * 0.35f, cx + r * 0.38f, cy + r * 0.75f);
                        c.drawRoundRect(front, dp(ctx, 2.5f), dp(ctx, 2.5f), paint);
                        Path back = new Path();
                        back.moveTo(cx - r * 0.18f, cy - r * 0.35f);
                        back.lineTo(cx - r * 0.18f, cy - r * 0.72f);
                        back.lineTo(cx + r * 0.65f, cy - r * 0.72f);
                        back.lineTo(cx + r * 0.65f, cy + r * 0.35f);
                        back.lineTo(cx + r * 0.38f, cy + r * 0.35f);
                        c.drawPath(back, paint);
                        break;
                    }
                    case CHEVRON_DOWN: {
                        float d = r * 0.62f;
                        c.drawLine(cx - d, cy - d * 0.35f, cx, cy + d * 0.55f, paint);
                        c.drawLine(cx, cy + d * 0.55f, cx + d, cy - d * 0.35f, paint);
                        break;
                    }
                }
            }

            private Path buildFourPointStar(float x, float y, float outer, float inner) {
                Path p = new Path();
                p.moveTo(x, y - outer);
                p.quadTo(x + inner, y - inner, x + outer, y);
                p.quadTo(x + inner, y + inner, x, y + outer);
                p.quadTo(x - inner, y + inner, x - outer, y);
                p.quadTo(x - inner, y - inner, x, y - outer);
                p.close();
                return p;
            }

            @Override
            public void setAlpha(int alpha) {
                paint.setAlpha(alpha);
                fillPaint.setAlpha(alpha);
            }

            @Override
            public void setColorFilter(ColorFilter colorFilter) {
                paint.setColorFilter(colorFilter);
                fillPaint.setColorFilter(colorFilter);
            }

            @Override
            public int getOpacity() {
                return PixelFormat.TRANSLUCENT;
            }
        };
    }

    /**
     * Builds a smooth, flagship 3-bar skeleton shimmer container for loading states.
     */
    public static LinearLayout createSkeletonLoader(Context ctx) {
        LinearLayout wrap = new LinearLayout(ctx);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.START);
        wrap.setPadding(0, dp(ctx, 6), 0, dp(ctx, 6));

        float[] widths = new float[]{1.0f, 0.86f, 0.68f};
        final View[] bars = new View[widths.length];

        for (int i = 0; i < widths.length; i++) {
            LinearLayout cardStub = new LinearLayout(ctx);
            cardStub.setOrientation(LinearLayout.VERTICAL);
            cardStub.setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10));
            GradientDrawable cardBg = new GradientDrawable();
            cardBg.setCornerRadius(dp(ctx, 14));
            cardBg.setColor(Color.parseColor("#12FFFFFF"));
            cardBg.setStroke(dp(ctx, 1), Color.parseColor("#18FFFFFF"));
            cardStub.setBackground(cardBg);

            View line = new View(ctx);
            GradientDrawable lineBg = new GradientDrawable();
            lineBg.setCornerRadius(dp(ctx, 4));
            lineBg.setColor(Color.parseColor("#2A94A3B8"));
            line.setBackground(lineBg);
            int maxW = (int) ((ctx.getResources().getDisplayMetrics().widthPixels - dp(ctx, 64)) * widths[i]);
            cardStub.addView(line, new LinearLayout.LayoutParams(Math.max(dp(ctx, 120), maxW), dp(ctx, 11)));

            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (i < widths.length - 1) lp.bottomMargin = dp(ctx, 6);
            wrap.addView(cardStub, lp);
            bars[i] = cardStub;
        }

        final ValueAnimator pulse = ValueAnimator.ofFloat(0.42f, 0.95f);
        pulse.setDuration(780L);
        pulse.setRepeatCount(ValueAnimator.INFINITE);
        pulse.setRepeatMode(ValueAnimator.REVERSE);
        pulse.addUpdateListener(anim -> {
            float v = (float) anim.getAnimatedValue();
            for (int i = 0; i < bars.length; i++) {
                float phase = Math.max(0.35f, Math.min(1f, v - (i * 0.08f)));
                bars[i].setAlpha(phase);
            }
        });

        wrap.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                if (wrap.getVisibility() == View.VISIBLE && !pulse.isStarted()) {
                    pulse.start();
                }
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                pulse.cancel();
            }
        });
        wrap.setTag(pulse);
        return wrap;
    }
}
