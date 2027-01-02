package com.stitch.iris.launcher;

import android.content.Context;
import android.graphics.Color;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

final class DrawerHeader extends FrameLayout {
    private final DrawerIcons icons;
    private final IrisNativeDrawer.Listener listener;
    private final FrameLayout fixed;
    private final List<HorizontalScrollView> rows = new ArrayList<>();
    private EditText search;
    private boolean writing;

    DrawerHeader(Context context, DrawerIcons icons, IrisNativeDrawer.Listener listener) {
        super(context);
        this.icons = icons;
        this.listener = listener;
        fixed = new FrameLayout(context);
        addView(fixed, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }

    void show(JSONObject data) {
        fill(fixed, data.optJSONArray("fixed"));
        JSONArray lines = data.optJSONArray("rows");
        int count = lines == null ? 0 : lines.length();
        while (rows.size() > count) removeView(rows.remove(rows.size() - 1));
        for (int i = 0; i < count; i++) {
            JSONObject line = lines.optJSONObject(i);
            if (rows.size() <= i) {
                HorizontalScrollView row = new HorizontalScrollView(getContext());
                row.setHorizontalScrollBarEnabled(false);
                row.addView(new FrameLayout(getContext()));
                rows.add(row);
                addView(row);
            }
            HorizontalScrollView row = rows.get(i);
            row.setLayoutParams(spot(line));
            FrameLayout inside = (FrameLayout) row.getChildAt(0);
            inside.setMinimumWidth(line.optInt("content"));
            fill(inside, line.optJSONArray("items"));
        }
        showSearch(data.optJSONObject("search"));
    }

    void refresh() {
        for (int i = 0; i < fixed.getChildCount(); i++) fixed.getChildAt(i).invalidate();
    }

    boolean scrollsAt(float x, float y) {
        for (View row : rows) {
            if (y >= row.getTop() && y <= row.getBottom() && x >= row.getLeft() && x <= row.getRight()) return true;
        }
        return false;
    }

    private static LayoutParams spot(JSONObject box) {
        LayoutParams at = new LayoutParams(box.optInt("w"), box.optInt("h"));
        at.leftMargin = box.optInt("x");
        at.topMargin = box.optInt("y");
        return at;
    }

    private void fill(ViewGroup into, JSONArray boxes) {
        int count = boxes == null ? 0 : boxes.length();
        while (into.getChildCount() > count) into.removeViewAt(into.getChildCount() - 1);
        for (int i = 0; i < count; i++) {
            JSONObject box = boxes.optJSONObject(i);
            DrawerChip chip;
            if (into.getChildCount() > i) chip = (DrawerChip) into.getChildAt(i);
            else {
                chip = new DrawerChip(getContext(), icons);
                chip.setOnClickListener(view -> {
                    try {
                        listener.onDrawerEvent("tap", new JSONObject().put("index", ((DrawerChip) view).tapIndex()));
                    } catch (Exception ignored) {}
                });
                into.addView(chip);
            }
            chip.setLayoutParams(spot(box));
            chip.show(box);
        }
    }

    private void showSearch(JSONObject box) {
        if (box == null) {
            if (search != null) {
                hideKeyboard();
                removeView(search);
                search = null;
            }
            return;
        }
        if (search == null) {
            search = new EditText(getContext());
            search.setBackground(null);
            search.setPadding(0, 0, 0, 0);
            search.setSingleLine(true);
            search.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
            search.setImeOptions(EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
            search.setTypeface(DrawerFont.get(getContext(), 400));
            search.setTextColor(0xFFDFE2EF);
            search.setHintTextColor(0x66B9CACB);
            search.setHighlightColor(Color.argb(80, 0, 219, 231));
            search.addTextChangedListener(new TextWatcher() {
                @Override
                public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

                @Override
                public void onTextChanged(CharSequence s, int start, int before, int count) {}

                @Override
                public void afterTextChanged(Editable text) {
                    if (writing) return;
                    try {
                        listener.onDrawerEvent("search", new JSONObject().put("text", text.toString()));
                    } catch (Exception ignored) {}
                }
            });
            search.setOnTouchListener((view, event) -> {
                if (event.getActionMasked() == android.view.MotionEvent.ACTION_UP) startTyping();
                return false;
            });
            addView(search);
        }
        search.setLayoutParams(spot(box));
        search.setTextSize(TypedValue.COMPLEX_UNIT_PX, (float) box.optDouble("size", 25));
        search.setHint(box.optString("hint"));
        String text = box.optString("text");
        if (!search.hasFocus() && !text.contentEquals(search.getText()) || text.isEmpty() && box.optBoolean("cleared") && search.length() > 0) {
            writing = true;
            search.setText(text);
            writing = false;
        }
    }

    private void startTyping() {
        listener.onDrawerTyping(true);
        EditText field = search;
        field.postDelayed(() -> {
            InputMethodManager keyboard = getContext().getSystemService(InputMethodManager.class);
            if (field.requestFocus() && keyboard != null) keyboard.showSoftInput(field, 0);
        }, 80);
    }

    void hideKeyboard() {
        if (search == null || !search.hasFocus()) return;
        InputMethodManager keyboard = getContext().getSystemService(InputMethodManager.class);
        if (keyboard != null) keyboard.hideSoftInputFromWindow(getWindowToken(), 0);
        search.clearFocus();
        listener.onDrawerTyping(false);
    }
}
