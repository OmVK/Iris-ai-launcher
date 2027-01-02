package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RenderEffect;
import android.graphics.RenderNode;
import android.graphics.Shader;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.text.TextPaint;
import android.view.Choreographer;
import android.view.MotionEvent;
import android.text.TextUtils;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.GridView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

final class FolderLayer extends FrameLayout {
    private static final float SHRINK = 4f;

    private final IrisNativeDrawer.Listener listener;
    private final DrawerIcons icons;
    private final DrawerCell.Look look = new DrawerCell.Look();
    private final List<DrawerCell.App> apps = new ArrayList<>();
    private final Runnable redraw;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final DrawerMotion motion = new DrawerMotion();
    private final Choreographer.FrameCallback tick = this::step;
    private final Matrix genie = new Matrix();
    private final float[] from = new float[4];
    private final float[] corners = new float[8];
    private final Path shape = new Path();
    private final Window window;
    private final GridView list;
    private final DrawerChip edit;
    private final DrawerChip close;
    private final Adapter adapter = new Adapter();

    private JSONObject style = new JSONObject();
    private String id;
    private String name = "";
    private boolean shown;
    private boolean closing;
    private boolean running;
    private boolean animated = true;
    private float pace = 1f;
    private long lastFrame;
    private float glass;
    private long glassFrom;
    private RenderNode pane;
    private float touchX, touchY;

    FolderLayer(Context context, DrawerIcons icons, IrisNativeDrawer.Listener listener, Runnable redraw) {
        super(context);
        this.icons = icons;
        this.listener = listener;
        this.redraw = redraw;
        setWillNotDraw(true);
        setClipChildren(false);
        setVisibility(INVISIBLE);
        window = new Window(context);
        addView(window);
        list = new QuickGrid(context, redraw);
        list.setSelector(new ColorDrawable(Color.TRANSPARENT));
        list.setCacheColorHint(Color.TRANSPARENT);
        list.setVerticalScrollBarEnabled(false);
        list.setNumColumns(4);
        list.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        list.setAdapter(adapter);
        list.setOnItemClickListener((parent, view, position, row) -> launch((DrawerCell) view, position));
        window.addView(list);
        edit = new DrawerChip(context, icons);
        edit.setOnClickListener(view -> tell("folderEdit"));
        window.addView(edit);
        close = new DrawerChip(context, icons);
        close.setOnClickListener(view -> shut(false));
        window.addView(close);
    }

    void setStyle(JSONObject next) {
        style = next;
        float u = (float) next.optDouble("unit", 2);
        look.unit = 1f;
        look.icon = (float) next.optDouble("icon");
        look.picture = (float) next.optDouble("picture");
        look.radius = (float) next.optDouble("iconRadius");
        look.corner = (float) next.optDouble("corner");
        look.iconFill = next.optInt("iconFill");
        look.iconEdge = next.optInt("iconEdge");
        look.stroke = u;
        look.inset = 0f;
        look.side = 0f;
        look.gap = (float) next.optDouble("labelGap");
        look.line = (float) next.optDouble("labelLine");
        look.textSize = (float) next.optDouble("labelSize");
        look.spacing = (float) next.optDouble("labelSpacing");
        look.weight = next.optInt("labelWeight", 500);
        look.text = next.optInt("labelColor");
        look.press = 0.9f;
        animated = next.optBoolean("animated", true);
        pace = (float) next.optDouble("pace", 1);
        pane = null;
        list.setHorizontalSpacing(next.optInt("gapX"));
        list.setVerticalSpacing(next.optInt("gapY"));
        edit.show(next.optJSONObject("edit") == null ? new JSONObject() : next.optJSONObject("edit"));
        close.show(next.optJSONObject("close") == null ? new JSONObject() : next.optJSONObject("close"));
        edit.setContentDescription("Edit folder");
        close.setContentDescription("Close folder");
        edit.setClickable(true);
        close.setClickable(true);
    }

    void prepare(JSONArray entries) {
        for (int i = 0; entries != null && i < entries.length(); i++) {
            JSONObject o = entries.optJSONObject(i);
            if (o != null) icons.get(o.optString("icon"), Math.round(look.picture), look.corner);
        }
    }

    void open(JSONObject folder, FolderCard card) {
        stop();
        apps.clear();
        JSONArray entries = folder.optJSONArray("apps");
        for (int i = 0; entries != null && i < entries.length(); i++) {
            JSONObject o = entries.optJSONObject(i);
            DrawerCell.App app = new DrawerCell.App();
            app.id = o.optString("id");
            app.label = o.optString("label");
            app.source = o.optString("icon");
            apps.add(app);
        }
        id = folder.optString("id");
        name = folder.optString("name");
        edit.setVisibility(folder.optBoolean("fixed") ? GONE : VISIBLE);
        adapter.notifyDataSetChanged();
        list.setSelection(0);

        int width = style.optInt("width");
        float pad = (float) style.optDouble("pad");
        float head = (float) style.optDouble("head");
        int height = FolderGenie.windowHeight(apps.size(), look.cellHeight(), style.optInt("gapY"), head + pad,
            (float) style.optDouble("least"), getHeight() * 0.5f, getHeight() * 0.7f);
        LayoutParams at = new LayoutParams(width, height);
        at.leftMargin = (getWidth() - width) / 2;
        at.topMargin = (getHeight() - height) / 2;
        window.setLayoutParams(at);
        LayoutParams rows = new LayoutParams(Math.round(width - pad * 2f - style.optInt("listEnd")), Math.round(height - head - pad));
        rows.leftMargin = Math.round(pad);
        rows.topMargin = Math.round(head);
        list.setLayoutParams(rows);
        place(edit, style.optJSONObject("edit"));
        place(close, style.optJSONObject("close"));

        card.originInWindow(from);
        from[0] -= at.leftMargin;
        from[1] -= at.topMargin;
        from[2] -= at.leftMargin;
        from[3] -= at.topMargin;
        float radius = (float) style.optDouble("radius");
        shape.reset();
        shape.addRoundRect(at.leftMargin, at.topMargin, at.leftMargin + width, at.topMargin + height, radius, radius, Path.Direction.CW);
        shown = true;
        closing = false;
        glass = 0f;
        setVisibility(VISIBLE);
        tell("folderOpened");
        motion.position = animated ? 0f : 1f;
        motion.velocity = 0f;
        window.setAlpha(animated ? 0f : 1f);
        if (animated) start();
        else settled();
    }

    private static void place(View view, JSONObject box) {
        if (box == null) return;
        LayoutParams at = new LayoutParams(box.optInt("w"), box.optInt("h"));
        at.leftMargin = box.optInt("x");
        at.topMargin = box.optInt("y");
        view.setLayoutParams(at);
    }

    boolean isShown(boolean countClosing) {
        return shown && (countClosing || !closing);
    }

    void shut(boolean instant) {
        if (!shown) return;
        if (!closing) tell("folderClosed");
        closing = true;
        if (instant || !animated) {
            stop();
            gone();
        } else if (!running) start();
    }

    private void gone() {
        shown = false;
        closing = false;
        glass = 0f;
        setVisibility(INVISIBLE);
        redraw.run();
    }

    private void start() {
        running = true;
        lastFrame = 0L;
        Choreographer.getInstance().postFrameCallback(tick);
        redraw.run();
    }

    private void stop() {
        running = false;
        Choreographer.getInstance().removeFrameCallback(tick);
    }

    private void step(long now) {
        if (!running) return;
        float seconds = lastFrame == 0L ? 1f / 120f : (now - lastFrame) / 1e9f;
        boolean first = lastFrame == 0L;
        lastFrame = now;
        if (first && !closing && motion.position == 0f) {
            Choreographer.getInstance().postFrameCallback(tick);
            return;
        }
        motion.setSpring((closing ? 300f : 230f) * pace * pace, (closing ? 34f : 22f) * pace, 1f);
        float target = closing ? 0f : 1f;
        motion.advance(target, seconds);
        boolean done = closing ? motion.position <= 0.001f : Math.abs(motion.position - 1f) < 0.001f && Math.abs(motion.velocity) < 0.01f;
        if (done) {
            stop();
            if (closing) gone();
            else settled();
            return;
        }
        window.setAlpha(Math.max(0f, Math.min(1f, motion.position * 5f)));
        redraw.run();
        Choreographer.getInstance().postFrameCallback(tick);
    }

    private void settled() {
        motion.position = 1f;
        motion.velocity = 0f;
        window.setAlpha(1f);
        glassFrom = 0L;
        Choreographer.getInstance().postFrameCallback(this::frost);
        redraw.run();
    }

    private void frost(long now) {
        if (!shown || running) return;
        if (glassFrom == 0L) glassFrom = now;
        glass = Math.min(1f, (now - glassFrom) / 240e6f);
        redraw.run();
        if (glass < 1f) Choreographer.getInstance().postFrameCallback(this::frost);
    }

    private void launch(DrawerCell view, int position) {
        if (closing) return;
        int[] at = new int[3];
        view.iconBounds(at);
        try {
            listener.onDrawerEvent("folderLaunch", new JSONObject().put("id", apps.get(position).id).put("x", at[0]).put("y", at[1]).put("size", at[2]));
        } catch (Exception ignored) {}
    }

    private void tell(String type) {
        try {
            listener.onDrawerEvent(type, new JSONObject().put("id", id));
        } catch (Exception ignored) {}
    }

    void refresh() {
        for (int i = 0; i < list.getChildCount(); i++) list.getChildAt(i).invalidate();
        edit.invalidate();
        close.invalidate();
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent event) {
        if (!shown || closing) return false;
        return super.dispatchTouchEvent(event);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
            touchX = event.getX();
            touchY = event.getY();
        } else if (event.getActionMasked() == MotionEvent.ACTION_UP
            && Math.hypot(event.getX() - touchX, event.getY() - touchY) < ViewConfiguration.get(getContext()).getScaledTouchSlop()) shut(false);
        return true;
    }

    void drawOver(Canvas canvas, RenderNode behind, long time) {
        if (!shown) return;
        float p = Math.max(0f, Math.min(1f, motion.position));
        if (behind != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && glass > 0f && !running) drawFrost(canvas, behind);
        canvas.drawColor(Color.argb(Math.round(178.5f * p), 0, 0, 0));
        drawChild(canvas, window, time);
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.S)
    private void drawFrost(Canvas canvas, RenderNode behind) {
        float blur = (float) style.optDouble("blur", 0) / SHRINK;
        if (blur <= 0.2f) return;
        if (pane == null) {
            pane = new RenderNode("iris-folder-glass");
            pane.setRenderEffect(RenderEffect.createBlurEffect(blur, blur, Shader.TileMode.CLAMP));
        }
        int left = window.getLeft();
        int top = window.getTop();
        pane.setPosition(0, 0, Math.max(1, Math.round(window.getWidth() / SHRINK)), Math.max(1, Math.round(window.getHeight() / SHRINK)));
        pane.setAlpha(glass);
        Canvas small = pane.beginRecording();
        small.scale(1f / SHRINK, 1f / SHRINK);
        small.translate(-left, -top);
        small.drawRenderNode(behind);
        pane.endRecording();
        canvas.save();
        canvas.clipPath(shape);
        canvas.translate(left, top);
        canvas.scale(SHRINK, SHRINK);
        canvas.drawRenderNode(pane);
        canvas.restore();
    }

    @Override
    protected boolean drawChild(Canvas canvas, View child, long time) {
        if (child != window || !running) return super.drawChild(canvas, child, time);
        float width = window.getWidth();
        float height = window.getHeight();
        if (width <= 0f || height <= 0f) return false;
        FolderGenie.corners(motion.position, from[0], from[1], from[2], from[3], width, height, corners);
        genie.setPolyToPoly(new float[]{0, 0, width, 0, width, height, 0, height}, 0, corners, 0, 4);
        canvas.save();
        canvas.translate(window.getLeft(), window.getTop());
        canvas.concat(genie);
        canvas.translate(-window.getLeft(), -window.getTop());
        boolean more = super.drawChild(canvas, child, time);
        canvas.restore();
        return more;
    }

    private final class Window extends FrameLayout {
        Window(Context context) {
            super(context);
            setWillNotDraw(false);
            setClickable(true);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float stroke = (float) style.optDouble("unit", 2);
            float radius = (float) style.optDouble("radius");
            float half = stroke / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(style.optInt("fill"));
            canvas.drawRoundRect(0f, 0f, getWidth(), getHeight(), radius, radius, paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(stroke);
            paint.setColor(style.optInt("edge"));
            canvas.drawRoundRect(half, half, getWidth() - half, getHeight() - half, radius - half, radius - half, paint);
            paint.setColor(0x24FFFFFF);
            canvas.save();
            canvas.clipRect(0f, stroke, getWidth(), stroke + radius * 0.4f);
            canvas.drawRoundRect(stroke + half, stroke + half, getWidth() - stroke - half, getHeight() * 2f, radius - stroke, radius - stroke, paint);
            canvas.restore();
            text.setTypeface(DrawerFont.get(getContext(), style.optInt("titleWeight", 700)));
            text.setTextSize((float) style.optDouble("titleSize", 40));
            text.setLetterSpacing((float) style.optDouble("titleSpacing", 0));
            text.setColor(0xFFFFFFFF);
            float middle = (float) style.optDouble("titleMiddle");
            float pad = (float) style.optDouble("pad");
            View first = edit.getVisibility() == VISIBLE ? edit : close;
            CharSequence title = TextUtils.ellipsize(name, text, Math.max(1f, first.getLeft() - pad - stroke * 8f), TextUtils.TruncateAt.END);
            canvas.drawText(title, 0, title.length(), pad, middle - (text.ascent() + text.descent()) / 2f, text);
            if (!apps.isEmpty()) return;
            text.setTypeface(DrawerFont.get(getContext(), 500));
            text.setTextSize((float) style.optDouble("emptySize", 28));
            text.setLetterSpacing(0f);
            text.setColor(style.optInt("emptyColor"));
            String empty = "Empty Folder";
            canvas.drawText(empty, (getWidth() - text.measureText(empty)) / 2f, (list.getTop() + list.getBottom()) / 2f - (text.ascent() + text.descent()) / 2f, text);
        }
    }

    private final class Adapter extends BaseAdapter {
        @Override
        public int getCount() {
            return apps.size();
        }

        @Override
        public Object getItem(int position) {
            return apps.get(position);
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public View getView(int position, View recycled, ViewGroup parent) {
            DrawerCell cell = recycled instanceof DrawerCell ? (DrawerCell) recycled : new DrawerCell(getContext(), look, icons);
            cell.show(apps.get(position));
            return cell;
        }
    }
}
