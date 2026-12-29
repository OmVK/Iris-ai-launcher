package com.stitch.iris.launcher;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.RouteInfo;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;

final class NetworkDiagnosticsHelper {
    private NetworkDiagnosticsHelper() {}

    @SuppressWarnings("deprecation")
    static JSObject collectWifiDiagnostics(Context ctx) {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network active = cm != null ? cm.getActiveNetwork() : null;
        NetworkCapabilities caps = (cm != null && active != null) ? cm.getNetworkCapabilities(active) : null;
        boolean isWifi = caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        boolean isConnected = active != null && caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);

        String ip = "Unavailable";
        String gateway = "Unavailable";
        JSArray dnsList = new JSArray();
        if (cm != null && active != null) {
            LinkProperties lp = cm.getLinkProperties(active);
            if (lp != null) {
                for (LinkAddress la : lp.getLinkAddresses()) {
                    InetAddress addr = la.getAddress();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        ip = addr.getHostAddress();
                        break;
                    }
                }
                for (RouteInfo ri : lp.getRoutes()) {
                    if (ri.isDefaultRoute() && ri.getGateway() instanceof Inet4Address) {
                        String gw = ri.getGateway().getHostAddress();
                        if (gw != null && !"0.0.0.0".equals(gw)) {
                            gateway = gw;
                            break;
                        }
                    }
                }
                for (InetAddress dns : lp.getDnsServers()) {
                    if (dns != null && dns.getHostAddress() != null) {
                        dnsList.put(dns.getHostAddress());
                    }
                }
            }
        }

        String ssid = isWifi ? "Hidden (Grant Location)" : "Not on Wi-Fi";
        String bssid = "Restricted";
        int rssi = 0;
        int linkSpeedMbps = 0;
        int frequencyMhz = 0;
        if (isWifi) {
            WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            WifiInfo info = wm != null ? wm.getConnectionInfo() : null;
            if (info != null) {
                String rawSsid = info.getSSID();
                if (rawSsid != null && !rawSsid.isEmpty() && !"<unknown ssid>".equalsIgnoreCase(rawSsid)) {
                    ssid = rawSsid.replaceAll("^\"|\"$", "");
                }
                String rawBssid = info.getBSSID();
                if (rawBssid != null && !rawBssid.isEmpty() && !"02:00:00:00:00:00".equals(rawBssid)) {
                    bssid = rawBssid;
                }
                rssi = info.getRssi();
                linkSpeedMbps = info.getLinkSpeed();
                frequencyMhz = info.getFrequency();
            }
        }

        long latencyMs = -1;
        if (isWifi && !"Unavailable".equals(gateway)) {
            int[] probePorts = { 80, 443, 53 };
            for (int p : probePorts) {
                long t0 = System.currentTimeMillis();
                try (Socket s = new Socket()) {
                    s.connect(new InetSocketAddress(gateway, p), 600);
                    latencyMs = Math.max(1, System.currentTimeMillis() - t0);
                    break;
                } catch (Exception ignored) {}
            }
        }

        JSArray portsScanned = new JSArray();
        if (isWifi && !"Unavailable".equals(gateway)) {
            int[] ports = { 80, 443, 22, 23, 8080 };
            String[] services = { "HTTP (Router Admin)", "HTTPS Admin", "SSH", "Telnet (Unencrypted)", "Alt-Web Console" };
            for (int i = 0; i < ports.length; i++) {
                String status = "CLOSED";
                try (Socket s = new Socket()) {
                    s.connect(new InetSocketAddress(gateway, ports[i]), 350);
                    status = "OPEN";
                } catch (Exception ignored) {}
                JSObject entry = new JSObject();
                entry.put("port", ports[i]);
                entry.put("service", services[i]);
                entry.put("status", status);
                portsScanned.put(entry);
            }
        }

        JSObject ret = new JSObject();
        ret.put("isConnected", isConnected);
        ret.put("isWifi", isWifi);
        ret.put("ssid", ssid);
        ret.put("bssid", bssid);
        ret.put("ip", ip);
        ret.put("gateway", gateway);
        ret.put("dnsServers", dnsList);
        ret.put("signalStrength", rssi);
        ret.put("linkSpeedMbps", linkSpeedMbps);
        ret.put("frequencyMhz", frequencyMhz);
        ret.put("latencyMs", latencyMs);
        ret.put("portsScanned", portsScanned);
        return ret;
    }
}
