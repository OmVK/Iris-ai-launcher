package com.stitch.iris.launcher;

import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.RemoteViews;

final class HostedWidgetView extends AppWidgetHostView {
    private Runnable onChanged;

    HostedWidgetView(Context context) {
        super(context);
    }

    @Override
    public void setAppWidget(int appWidgetId, AppWidgetProviderInfo info) {
        super.setAppWidget(appWidgetId, info);
        setPadding(0, 0, 0, 0);
    }

    void setOnChanged(Runnable listener) {
        onChanged = listener;
    }

    private void changed() {
        if (onChanged != null) onChanged.run();
    }

    @Override
    public void updateAppWidget(RemoteViews remoteViews) {
        super.updateAppWidget(remoteViews);
        changed();
    }

    @Override
    public void onDescendantInvalidated(View child, View target) {
        super.onDescendantInvalidated(child, target);
        changed();
    }

    @Override
    protected void onLayout(boolean moved, int left, int top, int right, int bottom) {
        super.onLayout(moved, left, top, right, bottom);
        changed();
    }

    boolean canScroll() {
        return canScroll(this);
    }

    private static boolean canScroll(View view) {
        if (view.getVisibility() != VISIBLE) return false;
        if (view.canScrollVertically(1) || view.canScrollVertically(-1)) return true;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                if (canScroll(group.getChildAt(i))) return true;
            }
        }
        return false;
    }
}
