package com.stitch.iris.launcher;

import android.view.MotionEvent;
import android.webkit.WebView;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.Locale;
import java.util.function.Consumer;

@CapacitorPlugin(name = "IrisDrawer")
public class IrisDrawerPlugin extends Plugin implements IrisNativeDrawer.Listener {
    private IrisNativeDrawer drawer;
    private DrawerWindow window;

    private void withDrawer(PluginCall call, Consumer<IrisNativeDrawer> work) {
        getActivity().runOnUiThread(() -> {
            if (drawer == null) {
                drawer = new IrisNativeDrawer(getActivity(), this);
                window = new DrawerWindow(getActivity(), drawer, () -> onDrawerEvent("failed", null));
            }
            work.accept(drawer);
            call.resolve(new JSObject());
        });
    }

    boolean takeTouch(MotionEvent event, Consumer<MotionEvent> web) {
        return drawer != null && drawer.takeTouch(event, web);
    }

    @Override
    protected void handleOnDestroy() {
        if (window != null) window.hide();
    }

    @Override
    public void onDrawerTyping(boolean on) {
        window.setTyping(on);
    }

    @Override
    public void onDrawerTouchable(boolean on) {
        window.setTouchable(on);
    }

    @PluginMethod
    public void enable(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        withDrawer(call, d -> {
            if (on) window.show();
            d.setEnabledByWeb(on);
            if (!on) window.hide();
        });
    }

    @PluginMethod
    public void configure(PluginCall call) {
        withDrawer(call, d -> d.configure(call.getData()));
    }

    @PluginMethod
    public void setApps(PluginCall call) {
        JSArray apps = call.getArray("apps", new JSArray());
        withDrawer(call, d -> d.setApps(apps, call.getBoolean("top", false)));
    }

    @PluginMethod
    public void setFolders(PluginCall call) {
        JSArray folders = call.getArray("folders", new JSArray());
        JSObject style = call.getObject("style", new JSObject());
        withDrawer(call, d -> d.setFolders(folders, style));
    }

    @PluginMethod
    public void closeFolder(PluginCall call) {
        withDrawer(call, d -> d.closeFolder(call.getBoolean("instant", false)));
    }

    @PluginMethod
    public void setHeader(PluginCall call) {
        withDrawer(call, d -> d.setHeader(call.getData()));
    }

    @PluginMethod
    public void setBars(PluginCall call) {
        JSArray bars = call.getArray("bars", new JSArray());
        withDrawer(call, d -> d.setBars(bars));
    }

    @PluginMethod
    public void arm(PluginCall call) {
        withDrawer(call, d -> d.setArmed(call.getBoolean("on", false), call.getString("swipes", "")));
    }

    @PluginMethod
    public void overlays(PluginCall call) {
        withDrawer(call, d -> d.setOverlays(call.getBoolean("covered", false), call.getBoolean("passThrough", false), call.getBoolean("dimmed", false)));
    }

    @PluginMethod
    public void settle(PluginCall call) {
        withDrawer(call, d -> d.settle(call.getBoolean("open", false), call.getFloat("x", 0f), call.getFloat("y", 1f), call.getFloat("zoom", 0f), call.getBoolean("instant", false)));
    }

    @Override
    public void onDrawerEvent(String type, JSONObject data) {
        JSObject event = new JSObject();
        event.put("type", type);
        if (data != null) event.put("data", data);
        notifyListeners("drawer", event);
    }

    @Override
    public void onDrawerProgress(float progress) {
        WebView web = getBridge().getWebView();
        if (web != null) web.evaluateJavascript(String.format(Locale.US, "window.__irisDrawerMoved&&__irisDrawerMoved(%.4f)", progress), null);
    }
}
