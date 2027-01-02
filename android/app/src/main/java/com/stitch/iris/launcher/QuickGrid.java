package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.AbsListView;
import android.widget.GridView;

import org.json.JSONObject;

class QuickGrid extends GridView {
    interface Hold {
        boolean onHold(View item, int position);
    }

    private final Runnable holding = this::hold;
    private Hold hold;
    private Runnable onDrag;
    private boolean held;
    private boolean fingerDown;
    private final int slop;
    private static final long STILL_MS = 60;
    private long movedAt;
    private int lastFirst = -1;
    private int lastTop;
    private float downX, downY;
    private boolean tapping;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private JSONObject frame;
    private JSONObject empty;

    QuickGrid(Context context, Runnable onScrolled) {
        super(context);
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
        setOnScrollListener(new OnScrollListener() {
            @Override
            public void onScrollStateChanged(AbsListView view, int state) {
                if (state == SCROLL_STATE_TOUCH_SCROLL && onDrag != null) onDrag.run();
            }

            @Override
            public void onScroll(AbsListView view, int first, int visible, int total) {
                int at = view.getChildCount() > 0 ? view.getChildAt(0).getTop() : 0;
                if (first != lastFirst || at != lastTop) {
                    lastFirst = first;
                    lastTop = at;
                    movedAt = SystemClock.uptimeMillis();
                }
                onScrolled.run();
            }
        });
    }

    void setOnDrag(Runnable next) {
        onDrag = next;
    }

    void setHold(Hold next) {
        hold = next;
        setOnItemLongClickListener((parent, view, position, id) -> !fingerDown && hold.onHold(view, position));
    }

    private int pointed() {
        int position = pointToPosition(Math.round(downX), Math.round(downY));
        return position >= getCount() ? INVALID_POSITION : position;
    }

    private void hold() {
        if (!tapping) return;
        int position = pointed();
        View item = position == INVALID_POSITION ? null : getChildAt(position - getFirstVisiblePosition());
        if (item == null || !hold.onHold(item, position)) return;
        tapping = false;
        held = true;
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        long now = SystemClock.uptimeMillis();
        MotionEvent cancel = MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, downX, downY, 0);
        super.onTouchEvent(cancel);
        cancel.recycle();
    }

    @Override
    protected void onDetachedFromWindow() {
        removeCallbacks(holding);
        super.onDetachedFromWindow();
    }

    void setFrame(JSONObject nextFrame, JSONObject nextEmpty) {
        frame = nextFrame;
        empty = nextEmpty;
        invalidate();
    }

    @Override
    protected void dispatchDraw(Canvas canvas) {
        boolean bare = getCount() == 0;
        float block = empty == null ? 0f : (float) empty.optDouble("block");
        if (frame != null && (bare ? empty != null : getChildCount() > 0)) drawFrame(canvas, bare, block);
        if (bare && empty != null) {
            paint.setStyle(Paint.Style.FILL);
            paint.setTypeface(DrawerFont.get(getContext(), 400));
            paint.setTextSize((float) empty.optDouble("size", 24));
            paint.setTextSkewX(-0.2f);
            paint.setColor(empty.optInt("color"));
            String words = "No apps found";
            canvas.drawText(words, (getWidth() - paint.measureText(words)) / 2f,
                getPaddingTop() + block / 2f - (paint.ascent() + paint.descent()) / 2f, paint);
        }
        super.dispatchDraw(canvas);
    }

    private void drawFrame(Canvas canvas, boolean bare, float block) {
        float inset = (float) frame.optDouble("inset");
        float width = (float) frame.optDouble("width");
        float radius = (float) frame.optDouble("radius");
        float half = width / 2f;
        boolean first = bare || getFirstVisiblePosition() == 0;
        boolean last = bare || getLastVisiblePosition() == getCount() - 1;
        float top = bare ? getPaddingTop() : first ? getChildAt(0).getTop() : -radius * 3f;
        float bottom = bare ? top + block : last ? getChildAt(getChildCount() - 1).getBottom() : getHeight() + radius * 3f;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(width);
        paint.setColor(frame.optInt("color"));
        canvas.drawRoundRect(getPaddingLeft() - inset + half, top - inset + half, getWidth() - getPaddingRight() + inset - half, bottom + inset - half, radius - half, radius - half, paint);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        fingerDown = action != MotionEvent.ACTION_UP && action != MotionEvent.ACTION_CANCEL;
        if (action == MotionEvent.ACTION_DOWN) {
            held = false;
            removeCallbacks(holding);
            if (hold != null) postDelayed(holding, ViewConfiguration.getLongPressTimeout());
            downX = event.getX();
            downY = event.getY();
            tapping = SystemClock.uptimeMillis() - movedAt > STILL_MS;
        } else if (held) {
            return true;
        } else if (action != MotionEvent.ACTION_UP) {
            if (action != MotionEvent.ACTION_MOVE || Math.hypot(event.getX() - downX, event.getY() - downY) > slop) tapping = false;
        } else if (tapping) {
            tapping = false;
            boolean quick = event.getEventTime() - event.getDownTime() < ViewConfiguration.getLongPressTimeout();
            int position = quick ? pointed() : INVALID_POSITION;
            View item = position == INVALID_POSITION ? null : getChildAt(position - getFirstVisiblePosition());
            removeCallbacks(holding);
            MotionEvent cancel = MotionEvent.obtain(event);
            cancel.setAction(MotionEvent.ACTION_CANCEL);
            super.onTouchEvent(cancel);
            cancel.recycle();
            if (item != null) performItemClick(item, position, getItemIdAtPosition(position));
            return true;
        }
        if (!tapping) removeCallbacks(holding);
        return super.onTouchEvent(event);
    }
}
