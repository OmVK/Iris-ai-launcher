package com.stitch.iris.launcher;

import android.app.Activity;
import android.app.ActivityOptions;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebResourceResponse;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "IrisWidgets")
public class IrisWidgetsPlugin extends Plugin {
    private static final String TAG = "IrisWidgets";
    private static final String PICTURE_PATH = "/__iris_widget__/";
    private static final String PREVIEW_PATH = "/__iris_widget_preview__";
    private static final int REQUEST_CONFIGURE = 0x5157;
    private static volatile IrisWidgetsPlugin instance;

    private volatile WidgetStage stage;
    private PluginCall pendingAdd;
    private int pendingId = AppWidgetManager.INVALID_APPWIDGET_ID;

    @Override
    public void load() {
        instance = this;
    }

    private interface MainTask {
        void run(WidgetStage stage) throws Exception;
    }

    private void onStage(PluginCall call, MainTask task) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("IRIS is closing.");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                if (stage == null) stage = new WidgetStage(activity, this::notifyPicture);
                task.run(stage);
            } catch (Exception e) {
                Log.w(TAG, "Widget request failed", e);
                call.reject("This widget could not be used.");
            }
        });
    }

    private void notifyPicture(int id, int version, boolean scrollable) {
        JSObject event = new JSObject();
        event.put("id", id);
        event.put("version", version);
        event.put("scrollable", scrollable);
        notifyListeners("widgetPicture", event);
    }

    private static float toDp(Activity activity, int px) {
        return px / activity.getResources().getDisplayMetrics().density;
    }

    private JSObject describe(AppWidgetProviderInfo info) {
        PackageManager pm = getContext().getPackageManager();
        String packageId = info.provider.getPackageName();
        String appLabel = packageId;
        try {
            appLabel = pm.getApplicationLabel(pm.getApplicationInfo(packageId, 0)).toString();
        } catch (PackageManager.NameNotFoundException ignored) {}
        JSObject item = new JSObject();
        item.put("provider", info.provider.flattenToString());
        item.put("packageId", packageId);
        item.put("appLabel", appLabel);
        item.put("label", String.valueOf(info.loadLabel(pm)));
        item.put("minWidth", Math.round(toDp(getActivity(), info.minWidth)));
        item.put("minHeight", Math.round(toDp(getActivity(), info.minHeight)));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            item.put("cellWidth", info.targetCellWidth);
            item.put("cellHeight", info.targetCellHeight);
        }
        return item;
    }

    @PluginMethod
    public void list(PluginCall call) {
        try {
            JSArray widgets = new JSArray();
            for (AppWidgetProviderInfo info : AppWidgetManager.getInstance(getContext()).getInstalledProviders()) {
                if ((info.widgetCategory & AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN) == 0) continue;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    && (info.widgetFeatures & AppWidgetProviderInfo.WIDGET_FEATURE_HIDE_FROM_PICKER) != 0) continue;
                widgets.put(describe(info));
            }
            JSObject result = new JSObject();
            result.put("widgets", widgets);
            call.resolve(result);
        } catch (Exception e) {
            Log.w(TAG, "Could not list widgets", e);
            call.reject("The widget list could not be loaded.");
        }
    }

    @PluginMethod
    public void add(PluginCall call) {
        String flattened = call.getString("provider");
        onStage(call, current -> {
            if (pendingAdd != null) cancelAdd("Cancelled.");
            AppWidgetProviderInfo info = WidgetPictures.findProvider(getContext(), flattened);
            if (info == null) {
                call.reject("The app for this widget is not installed.", "MISSING");
                return;
            }
            ComponentName provider = info.provider;
            pendingId = current.host().allocateAppWidgetId();
            pendingAdd = call;
            if (AppWidgetManager.getInstance(getContext()).bindAppWidgetIdIfAllowed(pendingId, provider)) {
                configure();
                return;
            }
            Intent intent = new Intent(AppWidgetManager.ACTION_APPWIDGET_BIND);
            intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, pendingId);
            intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, provider);
            startActivityForResult(call, intent, "onBindResult");
        });
    }

    @ActivityCallback
    private void onBindResult(PluginCall call, ActivityResult result) {
        if (call == null || call != pendingAdd) return;
        if (result.getResultCode() == Activity.RESULT_OK) configure();
        else cancelAdd("Cancelled.");
    }

    private static boolean needsSetup(AppWidgetProviderInfo info) {
        if (info.configure == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        int optional = AppWidgetProviderInfo.WIDGET_FEATURE_RECONFIGURABLE | AppWidgetProviderInfo.WIDGET_FEATURE_CONFIGURATION_OPTIONAL;
        return (info.widgetFeatures & optional) != optional;
    }

    private void configure() {
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(getContext()).getAppWidgetInfo(pendingId);
        if (info == null || stage == null) {
            cancelAdd("This widget could not be added.");
            return;
        }
        if (!needsSetup(info)) {
            finishAdd(info);
            return;
        }
        try {
            Bundle options = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                options = ActivityOptions.makeBasic()
                    .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
                    .toBundle();
            }
            stage.host().startAppWidgetConfigureActivityForResult(getActivity(), pendingId, 0, REQUEST_CONFIGURE, options);
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not open the widget settings", e);
            cancelAdd("The settings of this widget could not be opened.");
        }
    }

    static boolean handleActivityResult(int requestCode, int resultCode) {
        if (requestCode != REQUEST_CONFIGURE) return false;
        IrisWidgetsPlugin plugin = instance;
        if (plugin == null || plugin.pendingAdd == null) return true;
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(plugin.getContext()).getAppWidgetInfo(plugin.pendingId);
        if (resultCode == Activity.RESULT_OK && info != null) plugin.finishAdd(info);
        else plugin.cancelAdd("Cancelled.");
        return true;
    }

    private void finishAdd(AppWidgetProviderInfo info) {
        JSObject result = describe(info);
        result.put("id", pendingId);
        PluginCall call = pendingAdd;
        pendingAdd = null;
        pendingId = AppWidgetManager.INVALID_APPWIDGET_ID;
        call.resolve(result);
    }

    private void cancelAdd(String message) {
        PluginCall call = pendingAdd;
        if (stage != null && pendingId != AppWidgetManager.INVALID_APPWIDGET_ID) stage.delete(pendingId);
        pendingAdd = null;
        pendingId = AppWidgetManager.INVALID_APPWIDGET_ID;
        if (call != null) call.reject(message, "Cancelled.".equals(message) ? "CANCELLED" : "FAILED");
    }

    @PluginMethod
    public void show(PluginCall call) {
        onStage(call, current -> {
            JSONArray requested = call.getArray("widgets", new JSArray());
            Set<Integer> ids = new HashSet<>();
            JSArray shown = new JSArray();
            JSArray missing = new JSArray();
            for (int i = 0; i < requested.length(); i++) {
                JSONObject item = requested.getJSONObject(i);
                int id = item.getInt("id");
                ids.add(id);
                if (current.show(id, Math.max(1, item.getInt("width")), Math.max(1, item.getInt("height")))) {
                    JSObject state = new JSObject();
                    state.put("id", id);
                    state.put("version", current.version(id));
                    state.put("scrollable", current.canScroll(id));
                    shown.put(state);
                } else {
                    missing.put(id);
                }
            }
            current.keepOnly(ids);
            JSObject result = new JSObject();
            result.put("widgets", shown);
            result.put("missing", missing);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void keepOnly(PluginCall call) {
        onStage(call, current -> {
            Set<Integer> keep = readIds(call.getArray("ids", new JSArray()));
            for (Integer id : current.ownIds()) {
                if (!keep.contains(id) && id != pendingId) current.delete(id);
            }
            call.resolve();
        });
    }

    private static Set<Integer> readIds(JSONArray array) throws JSONException {
        Set<Integer> ids = new HashSet<>();
        for (int i = 0; i < array.length(); i++) ids.add(array.getInt(i));
        return ids;
    }

    @PluginMethod
    public void setActive(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        int interval = call.getInt("interval", 500);
        onStage(call, current -> {
            current.setActive(active, interval);
            call.resolve();
        });
    }

    @PluginMethod
    public void touch(PluginCall call) {
        int id = call.getInt("id", AppWidgetManager.INVALID_APPWIDGET_ID);
        String action = call.getString("action", "cancel");
        float x = call.getDouble("x", 0.0).floatValue();
        float y = call.getDouble("y", 0.0).floatValue();
        onStage(call, current -> {
            current.touch(id, action, x, y);
            call.resolve();
        });
    }

    static WebResourceResponse respond(android.content.Context context, android.net.Uri uri) {
        String path = uri.getPath();
        if (path == null) return null;
        byte[] bytes = null;
        if (path.startsWith(PICTURE_PATH)) {
            WidgetStage current = instance == null ? null : instance.stage;
            try {
                if (current != null) bytes = current.picture(Integer.parseInt(path.substring(PICTURE_PATH.length())));
            } catch (NumberFormatException ignored) {}
        } else if (path.equals(PREVIEW_PATH)) {
            bytes = WidgetPictures.preview(context, uri.getQueryParameter("provider"));
        } else {
            return null;
        }
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        boolean found = bytes != null;
        return new WebResourceResponse(WidgetPictures.mimeType(), null, found ? 200 : 404, found ? "OK" : "Not Found",
            headers, new ByteArrayInputStream(found ? bytes : new byte[0]));
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        if (stage != null) stage.setStarted(true);
    }

    @Override
    protected void handleOnStop() {
        if (stage != null) stage.setStarted(false);
        super.handleOnStop();
    }

    @Override
    protected void handleOnDestroy() {
        if (stage != null) stage.destroy();
        stage = null;
        if (instance == this) instance = null;
        super.handleOnDestroy();
    }
}
