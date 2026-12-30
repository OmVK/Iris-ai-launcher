package com.stitch.iris.launcher;

import android.app.Activity;
import android.content.Context;
import android.view.ContextThemeWrapper;
import android.view.LayoutInflater;

final class WidgetContext extends ContextThemeWrapper {
    private LayoutInflater inflater;

    WidgetContext(Activity activity, int theme) {
        super(activity, theme);
    }

    // The activity's inflater creates AppCompat views, and RemoteViews refuses to update those.
    @Override
    public Object getSystemService(String name) {
        if (!Context.LAYOUT_INFLATER_SERVICE.equals(name)) return super.getSystemService(name);
        if (inflater == null) inflater = LayoutInflater.from(getApplicationContext()).cloneInContext(this);
        return inflater;
    }
}
