package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RenderEffect;
import android.graphics.RenderNode;
import android.graphics.Shader;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Choreographer;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.GridView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

final class IrisNativeDrawer extends FrameLayout {
    interface Listener {
        void onDrawerEvent(String type, JSONObject data);
        void onDrawerProgress(float progress);
        void onDrawerTyping(boolean on);
        void onDrawerTouchable(boolean on);
    }

    private static final class Bar {
        float left, top, right, bottom, radius, clear;
        final Path path = new Path();

        boolean contains(float x, float y) {
            return x >= left && x <= right && y >= top && y <= bottom;
        }
    }

    private static final float GLASS_SHRINK = 6f;
    private static final float FADE_STEP = 0.1f;
    private static final float FADE_LEAP = 0.3f;
    private final Listener listener;
    private final DrawerCell.Look look = new DrawerCell.Look();
    private final List<DrawerCell.App> apps = new ArrayList<>();
    private final List<JSONObject> folders = new ArrayList<>();
    private final List<Bar> bars = new ArrayList<>();
    private final List<RenderNode> glass = new ArrayList<>();
    private final Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final DrawerMotion motion = new DrawerMotion();
    private final FrameLayout sheet;
    private final DrawerHeader header;
    private final QuickGrid grid;
    private final DrawerIcons icons;
    private final FolderLayer folder;
    private final Adapter adapter = new Adapter(false);
    private final Adapter rowAdapter = new Adapter(true);
    private final FolderAdapter folderAdapter = new FolderAdapter();
    private RenderNode behind;
    private String mode = "GRID";
    private final DrawerRow.Look rowLook = new DrawerRow.Look();
    private boolean dimmed;
    private final Choreographer.FrameCallback tick = this::step;

    private RenderNode content;
    private float blur;
    private boolean enabled;
    private boolean armed;
    private String directions = "";
    private boolean passThrough;
    private boolean covered;
    private boolean open;
    private boolean running;
    private boolean following;
    private long lastFrame;
    private float side = 0f;
    private float rise = 1f;
    private float zoom = 0f;
    private float travel = 1f;
    private float lastProgress = -1f;

    private boolean touching;
    private boolean fingerDown;
    private Runnable afterTouch;
    private boolean watching;
    private float downX, downY;
    private VelocityTracker speed;
    private boolean closingSwipe;
    private boolean slides = true;

    IrisNativeDrawer(Context context, Listener listener) {
        super(context);
        this.listener = listener;
        setVisibility(GONE);
        setWillNotDraw(true);
        setClipChildren(false);
        sheet = new FrameLayout(context) {
            @Override
            protected void dispatchDraw(Canvas canvas) {
                long time = getDrawingTime();
                boolean below = folder.isShown(true);
                if (below && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canvas.isHardwareAccelerated()) {
                    if (behind == null) behind = new RenderNode("iris-behind");
                    behind.setPosition(0, 0, getWidth(), getHeight());
                    Canvas record = behind.beginRecording();
                    drawBase(record, time);
                    behind.endRecording();
                    canvas.drawRenderNode(behind);
                    folder.drawOver(canvas, behind, time);
                    return;
                }
                drawBase(canvas, time);
                if (below) folder.drawOver(canvas, null, time);
                if (dimmed) canvas.drawColor(0xB3000000);
            }

            private void drawBase(Canvas canvas, long time) {
                drawChild(canvas, grid, time);
                drawChild(canvas, header, time);
                drawTopEdge(canvas);
            }
        };
        sheet.setClipChildren(true);
        addView(sheet, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        icons = new DrawerIcons(context, this::refreshIcons);
        grid = new QuickGrid(context, this::invalidate);
        grid.setSelector(new ColorDrawable(Color.TRANSPARENT));
        grid.setCacheColorHint(Color.TRANSPARENT);
        grid.setVerticalScrollBarEnabled(false);
        grid.setClipToPadding(false);
        grid.setOverScrollMode(OVER_SCROLL_ALWAYS);
        grid.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        grid.setVerticalSpacing(0);
        grid.setHorizontalSpacing(0);
        grid.setAdapter(adapter);
        grid.setOnItemClickListener((parent, view, position, id) -> {
            if (view instanceof FolderCard) openFolder(position, (FolderCard) view);
            else tell("launch", position, view);
        });
        grid.setHold((view, position) -> {
            if (!(view instanceof FolderCard)) tell("menu", position, view);
            return true;
        });
        sheet.addView(grid);
        header = new DrawerHeader(context, icons, listener);
        grid.setOnDrag(header::hideKeyboard);
        sheet.addView(header, new FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0));
        folder = new FolderLayer(context, icons, listener, this::redraw);
        sheet.addView(folder, new FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }

    void configure(JSONObject c) {
        look.unit = (float) c.optDouble("unit", 2);
        look.columns = Math.max(1, c.optInt("columns", 5));
        look.icon = (float) c.optDouble("icon", 48);
        look.picture = (float) c.optDouble("picture", look.icon * 0.65f);
        look.radius = (float) c.optDouble("radius", look.icon * 0.22f);
        look.textSize = (float) c.optDouble("textSize", 10);
        look.labels = c.optBoolean("labels", true);
        look.numbers = c.optBoolean("numbers");
        look.iconFill = c.optInt("iconFill");
        look.iconEdge = c.optInt("iconEdge");
        look.text = c.optInt("text", 0xFFB9CACB);
        look.accent = c.optInt("accent", 0xFF00DBE7);
        look.inset = (float) c.optDouble("inset", 10);
        look.side = (float) c.optDouble("side", 6);
        look.gap = (float) c.optDouble("labelGap", 6);
        look.line = (float) c.optDouble("labelLine", 12.5);
        slides = c.optBoolean("slides", true);
        blur = (float) c.optDouble("blur", 0);
        int top = c.optInt("gridTop");
        float u = look.unit;
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
        at.topMargin = top;
        grid.setLayoutParams(at);
        grid.setPadding(c.optInt("padLeft"), c.optInt("padTop"), c.optInt("padRight"), c.optInt("padBottom"));
        String next = c.optString("mode", "GRID");
        boolean listed = "LIST".equals(next);
        int gap = c.optInt("rowGap");
        grid.setNumColumns(listed ? 1 : "CATEGORIES".equals(next) ? 3 : look.columns);
        grid.setHorizontalSpacing(listed ? 0 : gap);
        grid.setVerticalSpacing(gap);
        grid.setFrame(c.optJSONObject("frame"), c.optJSONObject("empty"));
        if (listed && c.optJSONObject("row") != null) rowLook.read(c.optJSONObject("row"), look);
        if (!next.equals(mode)) {
            mode = next;
            folder.shut(true);
            grid.setAdapter("CATEGORIES".equals(next) ? folderAdapter : listed ? rowAdapter : adapter);
        }
        prepareIcons();
        rowAdapter.notifyDataSetChanged();
        header.getLayoutParams().height = top;
        header.requestLayout();
        glass.clear();
        adapter.notifyDataSetChanged();
        invalidate();
    }

    void setApps(JSONArray list, boolean top) {
        if (fingerDown) {
            afterTouch = () -> showApps(list, top);
            return;
        }
        afterTouch = null;
        showApps(list, top);
    }

    private void showApps(JSONArray list, boolean top) {
        apps.clear();
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            DrawerCell.App app = new DrawerCell.App();
            app.id = o.optString("id");
            app.label = o.optString("label");
            app.source = o.optString("icon");
            app.badge = o.optInt("badge");
            app.size = o.optString("size");
            app.category = o.optString("category");
            apps.add(app);
        }
        prepareIcons();
        adapter.notifyDataSetChanged();
        rowAdapter.notifyDataSetChanged();
        if (top) grid.setSelection(0);
    }

    private void prepareIcons() {
        DrawerCell.Look shown = "LIST".equals(mode) ? rowLook.icon : look;
        for (DrawerCell.App app : apps) icons.get(app.source, Math.round(shown.picture * shown.unit), shown.corner * shown.unit);
    }

    void setFolders(JSONArray list, JSONObject style) {
        folder.setStyle(style);
        folders.clear();
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            folders.add(o);
            folder.prepare(o.optJSONArray("apps"));
        }
        folderAdapter.notifyDataSetChanged();
    }

    void closeFolder(boolean instant) {
        folder.shut(instant);
    }

    private void openFolder(int position, FolderCard card) {
        if (position < 0 || position >= folders.size()) return;
        folder.open(folders.get(position), card);
    }

    private void redraw() {
        sheet.invalidate();
        invalidate();
    }

    void setHeader(JSONObject data) {
        header.show(data);
    }

    void setBars(JSONArray list) {
        bars.clear();
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            Bar bar = new Bar();
            bar.left = (float) o.optDouble("left");
            bar.top = (float) o.optDouble("top");
            bar.right = (float) o.optDouble("right");
            bar.bottom = (float) o.optDouble("bottom");
            bar.clear = (float) o.optDouble("clear");
            bar.radius = Math.min((float) o.optDouble("radius"), (bar.bottom - bar.top) / 2f);
            bar.path.addRoundRect(bar.left, bar.top, bar.right, bar.bottom, bar.radius, bar.radius, Path.Direction.CW);
            bars.add(bar);
        }
        invalidate();
    }

    void setArmed(boolean on, String swipes) {
        armed = on;
        directions = swipes;
    }

    void setOverlays(boolean isCovered, boolean isPassThrough, boolean isDimmed) {
        dimmed = isDimmed;
        sheet.invalidate();
        covered = isCovered;
        passThrough = isPassThrough;
        updateVisibility();
    }

    void setEnabledByWeb(boolean on) {
        enabled = on;
        if (!on) {
            header.hideKeyboard();
            fingerDown = false;
            folder.shut(true);
            stop();
            following = false;
            open = false;
            armed = false;
            setVisibility(GONE);
            return;
        }
        place(extent());
        updateVisibility();
    }

    boolean isOpen() {
        return open;
    }

    void settle(boolean toOpen, float x, float y, float zoomFrom, boolean instant) {
        if (!enabled) return;
        if (getWidth() == 0) {
            if (toOpen && getParent() != null) post(() -> settle(true, x, y, zoomFrom, true));
            return;
        }
        if (open == toOpen && !following) {
            if (!instant || !running) return;
        }
        if (!running && !following) {
            setOrigin(x, y, zoomFrom);
            motion.position = toOpen ? travel : 0f;
            motion.velocity = 0f;
        }
        following = false;
        release(toOpen, toOpen ? Math.min(0f, motion.velocity) : Math.max(420f * look.unit, motion.velocity), instant);
    }

    private void setOrigin(float x, float y, float zoomFrom) {
        side = x;
        rise = y;
        zoom = zoomFrom;
        travel = x != 0f ? getWidth() : getHeight();
    }

    private float extent() {
        return Math.max(1f, travel);
    }

    private void release(boolean toOpen, float velocity, boolean instant) {
        open = toOpen;
        if (!toOpen) header.hideKeyboard();
        float target = toOpen ? 0f : travel;
        motion.velocity = velocity;
        if (instant || motion.arrived(target, toOpen)) {
            finish();
            return;
        }
        boolean starting = !running;
        running = true;
        updateVisibility();
        place(motion.position);
        if (starting) {
            lastFrame = 0L;
            listener.onDrawerEvent("moving", null);
            Choreographer.getInstance().postFrameCallback(tick);
        }
    }

    private void step(long now) {
        if (!running) return;
        float seconds = lastFrame == 0L ? 1f / 120f : (now - lastFrame) / 1e9f;
        lastFrame = now;
        float target = open ? 0f : travel;
        motion.advance(target, seconds);
        if (motion.arrived(target, open)) {
            finish();
            return;
        }
        place(motion.position);
        Choreographer.getInstance().postFrameCallback(tick);
    }

    private void stop() {
        running = false;
        Choreographer.getInstance().removeFrameCallback(tick);
    }

    private void finish() {
        stop();
        motion.velocity = 0f;
        motion.position = open ? 0f : travel;
        if (!open) folder.shut(true);
        place(motion.position);
        updateVisibility();
        listener.onDrawerTouchable(open);
        listener.onDrawerEvent(open ? "opened" : "closed", null);
    }

    private void place(float left) {
        float p = 1f - Math.max(0f, Math.min(travel, left)) / extent();
        if (zoom > 0f) {
            float s = zoom + (1f - zoom) * p;
            sheet.setPivotX(getWidth() / 2f);
            sheet.setPivotY(getHeight() / 2f);
            sheet.setTranslationX(0f);
            sheet.setTranslationY(0f);
            sheet.setScaleX(s);
            sheet.setScaleY(s);
            sheet.setAlpha(Math.min(1f, p * 1.6f));
        } else {
            float gone = (1f - p) * travel;
            sheet.setPivotX(side == 0f ? getWidth() / 2f : side > 0f ? getWidth() : 0f);
            sheet.setPivotY(rise == 0f ? getHeight() / 2f : rise > 0f ? getHeight() : 0f);
            sheet.setTranslationX(side * gone);
            sheet.setTranslationY(rise * gone);
            sheet.setScaleX(0.9f + p * 0.1f);
            sheet.setScaleY(0.92f + p * 0.08f);
            sheet.setAlpha(1f);
        }
        if (p != lastProgress && (p == 0f || p == 1f || Math.abs(p - lastProgress) >= (following ? FADE_STEP : FADE_LEAP))) {
            lastProgress = p;
            listener.onDrawerProgress(p);
        }
        invalidate();
    }

    private void updateVisibility() {
        boolean wanted = enabled && !covered && (open || running || following);
        setVisibility(!enabled ? GONE : wanted ? VISIBLE : INVISIBLE);
    }

    private void refreshIcons() {
        for (int i = 0; i < grid.getChildCount(); i++) grid.getChildAt(i).invalidate();
        header.refresh();
        folder.refresh();
        sheet.invalidate();
        invalidate();
    }

    private void tell(String type, int position, View view) {
        if (position < 0 || position >= apps.size()) return;
        int[] at = new int[3];
        boolean row = view instanceof DrawerRow;
        if (row) ((DrawerRow) view).iconBounds(at);
        else ((DrawerCell) view).iconBounds(at);
        try {
            JSONObject data = new JSONObject().put("id", apps.get(position).id).put("x", at[0]).put("y", at[1]).put("size", at[2]);
            if (row && "menu".equals(type)) {
                view.getLocationInWindow(at);
                data.put("x", at[0]).put("y", at[1]).put("size", view.getHeight()).put("width", view.getWidth());
            }
            listener.onDrawerEvent(type, data);
        } catch (Exception ignored) {}
    }

    boolean takeTouch(MotionEvent event, Consumer<MotionEvent> web) {
        if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
            touching = enabled && open && !covered && !passThrough && !overBar(event.getX(), event.getY());
        }
        if (touching) {
            int action = event.getActionMasked();
            boolean done = action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL;
            fingerDown = !done;
            dispatchTouchEvent(event);
            if (done && afterTouch != null) {
                Runnable work = afterTouch;
                afterTouch = null;
                post(work);
            }
            return true;
        }
        return followHomeSwipe(event, web);
    }

    private boolean followHomeSwipe(MotionEvent event, Consumer<MotionEvent> web) {
        if (!enabled || covered) return false;
        int action = event.getActionMasked();
        float u = look.unit;
        if (action == MotionEvent.ACTION_DOWN) {
            watching = armed && !open && event.getY() <= getHeight() - 64f * u && !overBar(event.getX(), event.getY());
            downX = event.getX();
            downY = event.getY();
            if (!watching) return false;
            if (speed != null) speed.recycle();
            speed = VelocityTracker.obtain();
            speed.addMovement(event);
            return false;
        }
        if (!watching) return false;
        if (speed != null) speed.addMovement(event);
        if (action == MotionEvent.ACTION_POINTER_DOWN) {
            boolean taken = following;
            watching = false;
            if (taken) {
                following = false;
                release(false, 420f * u, false);
            }
            return taken;
        }
        float dx = (event.getX() - downX) / u;
        float dy = (event.getY() - downY) / u;
        if (action == MotionEvent.ACTION_MOVE) {
            if (!following) {
                String swipe = DrawerMotion.swipe(dx, dy);
                if (swipe == null) return false;
                if (!armed || !directions.contains(swipe) || event.getEventTime() - event.getDownTime() > 350) {
                    watching = false;
                    return false;
                }
                stop();
                MotionEvent cancel = MotionEvent.obtain(event);
                cancel.setAction(MotionEvent.ACTION_CANCEL);
                web.accept(cancel);
                cancel.recycle();
                following = true;
                setOrigin("swipe_left".equals(swipe) ? 1f : "swipe_right".equals(swipe) ? -1f : 0f,
                    "swipe_up".equals(swipe) ? 1f : "swipe_down".equals(swipe) ? -1f : 0f, 0f);
                updateVisibility();
                listener.onDrawerEvent("follow", null);
            }
            motion.position = Math.max(0f, travel - Math.max(0f, along(dx, dy)) * u);
            place(motion.position);
            return true;
        }
        watching = false;
        if (!following) return false;
        following = false;
        speed.computeCurrentVelocity(1);
        float velocity = along(speed.getXVelocity() / u, speed.getYVelocity() / u);
        float moved = along(dx, dy);
        if (velocity >= 0f) velocity = Math.max(velocity, moved / Math.max(1, event.getEventTime() - event.getDownTime()));
        boolean opens = action == MotionEvent.ACTION_UP && DrawerMotion.opens(moved, velocity);
        release(opens, -velocity * u * (opens ? 1000f : 600f), false);
        listener.onDrawerEvent(opens ? "opening" : "closing", null);
        return true;
    }

    private float along(float dx, float dy) {
        return -(dx * side + dy * rise);
    }

    private boolean overBar(float x, float y) {
        for (Bar bar : bars) if (bar.contains(x, y)) return true;
        return false;
    }

    @Override
    public boolean onInterceptTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            downX = event.getX();
            downY = event.getY();
            closingSwipe = !folder.isShown(false) && !header.scrollsAt(downX, downY);
            listener.onDrawerEvent("touch", null);
        } else if (action == MotionEvent.ACTION_MOVE && closingSwipe) {
            float dx = (event.getX() - downX) / look.unit;
            float dy = (event.getY() - downY) / look.unit;
            if (Math.abs(dy) > 14f && Math.abs(dy) > Math.abs(dx)) closingSwipe = false;
            else if (DrawerMotion.closes(dx, dy)) {
                closingSwipe = false;
                settle(false, slides ? 1f : 0f, slides ? 0f : 1f, 0f, false);
                listener.onDrawerEvent("closing", null);
                return true;
            }
        }
        return false;
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        return true;
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        super.onSizeChanged(width, height, oldWidth, oldHeight);
        setOrigin(side, rise, zoom);
        if (!running && !following) {
            motion.position = open ? 0f : travel;
            place(motion.position);
        }
    }

    private void drawTopEdge(Canvas canvas) {
        float u = look.unit;
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(u);
        edge.setColor(0x38FFFFFF);
        canvas.save();
        canvas.clipRect(0f, 0f, getWidth(), 14f * u);
        canvas.drawRoundRect(-u, u / 2f, getWidth() + u, 90f * u, 28f * u, 28f * u, edge);
        canvas.restore();
    }

    @Override
    protected void dispatchDraw(Canvas canvas) {
        if (bars.isEmpty()) {
            super.dispatchDraw(canvas);
            return;
        }
        boolean live = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canvas.isHardwareAccelerated() && blur > 0f && !passThrough;
        if (live) drawWithGlass(canvas);
        else {
            canvas.save();
            for (Bar bar : bars) canvas.clipOutPath(bar.path);
            super.dispatchDraw(canvas);
            canvas.restore();
        }
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.S)
    private void drawWithGlass(Canvas canvas) {
        if (content == null) content = new RenderNode("iris-drawer");
        content.setPosition(0, 0, getWidth(), getHeight());
        Canvas record = content.beginRecording();
        super.dispatchDraw(record);
        content.endRecording();
        canvas.save();
        for (Bar bar : bars) canvas.clipOutPath(bar.path);
        canvas.drawRenderNode(content);
        canvas.restore();
        while (glass.size() < bars.size()) glass.add(newGlass());
        for (int i = 0; i < bars.size(); i++) {
            Bar bar = bars.get(i);
            if (bar.clear <= 0.02f) continue;
            RenderNode pane = glass.get(i);
            float margin = blur;
            float left = bar.left - margin;
            float top = bar.top - margin;
            int width = Math.max(1, (int) Math.ceil((bar.right - bar.left + margin * 2f) / GLASS_SHRINK));
            int height = Math.max(1, (int) Math.ceil((bar.bottom - bar.top + margin * 2f) / GLASS_SHRINK));
            pane.setPosition(0, 0, width, height);
            pane.setAlpha(Math.min(1f, bar.clear));
            Canvas blurred = pane.beginRecording();
            blurred.scale(1f / GLASS_SHRINK, 1f / GLASS_SHRINK);
            blurred.translate(-left, -top);
            blurred.drawRenderNode(content);
            pane.endRecording();
            canvas.save();
            canvas.clipPath(bar.path);
            canvas.translate(left, top);
            canvas.scale(GLASS_SHRINK, GLASS_SHRINK);
            canvas.drawRenderNode(pane);
            canvas.restore();
        }
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.S)
    private RenderNode newGlass() {
        RenderNode pane = new RenderNode("iris-glass");
        ColorMatrix vivid = new ColorMatrix();
        vivid.setSaturation(1.65f);
        pane.setRenderEffect(RenderEffect.createColorFilterEffect(new ColorMatrixColorFilter(vivid),
            RenderEffect.createBlurEffect(blur / GLASS_SHRINK, blur / GLASS_SHRINK, Shader.TileMode.DECAL)));
        return pane;
    }

    private final class FolderAdapter extends BaseAdapter {
        @Override
        public int getCount() {
            return folders.size();
        }

        @Override
        public Object getItem(int position) {
            return folders.get(position);
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public View getView(int position, View recycled, ViewGroup parent) {
            FolderCard card = recycled instanceof FolderCard ? (FolderCard) recycled : new FolderCard(getContext(), icons);
            JSONObject look = folders.get(position).optJSONObject("card");
            card.show(look == null ? new JSONObject() : look);
            return card;
        }
    }

    private final class Adapter extends BaseAdapter {
        private final boolean rows;

        Adapter(boolean rows) {
            this.rows = rows;
        }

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
            if (rows) {
                DrawerRow row = recycled instanceof DrawerRow ? (DrawerRow) recycled : new DrawerRow(getContext(), rowLook, icons);
                row.show(apps.get(position));
                return row;
            }
            DrawerCell cell = recycled instanceof DrawerCell ? (DrawerCell) recycled : new DrawerCell(getContext(), look, icons);
            cell.show(apps.get(position));
            return cell;
        }
    }
}
