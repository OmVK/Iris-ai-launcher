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
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import org.json.JSONObject;

final class NetworkDiagnosticsHelper {
    private NetworkDiagnosticsHelper() {}

    static JSObject ping(String host) throws Exception {
        int count = 4;
        Process process = new ProcessBuilder("/system/bin/ping", "-c", String.valueOf(count), "-i", "0.5", "-W", "2", "-w", "8", host)
                .redirectErrorStream(true).start();
        StringBuilder output = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) output.append(line).append('\n');
        } finally {
            process.destroy();
        }
        JSArray samples = new JSArray();
        for (Double ms : PingOutputParser.parse(output.toString(), count)) {
            samples.put(ms == null ? JSONObject.NULL : (Object) Math.max(1, Math.round(ms)));
        }
        JSObject ret = new JSObject();
        ret.put("samples", samples);
        return ret;
    }

    @SuppressWarnings("deprecation")
    private static Network findWifiNetwork(ConnectivityManager cm, Network active, NetworkCapabilities activeCaps) {
        if (activeCaps == null) return null;
        boolean isVpn = activeCaps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
        if (!isVpn) return activeCaps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? active : null;
        for (Network network : cm.getAllNetworks()) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return network;
        }
        return null;
    }

    private static String readSecurityType(WifiInfo info) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return "UNKNOWN";
        switch (info.getCurrentSecurityType()) {
            case WifiInfo.SECURITY_TYPE_OPEN: return "OPEN";
            case WifiInfo.SECURITY_TYPE_WEP: return "WEP";
            case WifiInfo.SECURITY_TYPE_PSK: return "WPA2";
            case WifiInfo.SECURITY_TYPE_SAE: return "WPA3";
            case WifiInfo.SECURITY_TYPE_OWE: return "OWE";
            case WifiInfo.SECURITY_TYPE_EAP:
            case WifiInfo.SECURITY_TYPE_EAP_WPA3_ENTERPRISE:
            case WifiInfo.SECURITY_TYPE_EAP_WPA3_ENTERPRISE_192_BIT: return "ENTERPRISE";
            case WifiInfo.SECURITY_TYPE_UNKNOWN: return "UNKNOWN";
            default: return "OTHER";
        }
    }

    @SuppressWarnings("deprecation")
    static JSObject collectWifiDiagnostics(Context ctx) {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network active = cm != null ? cm.getActiveNetwork() : null;
        NetworkCapabilities caps = (cm != null && active != null) ? cm.getNetworkCapabilities(active) : null;
        boolean isConnected = active != null && caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        Network wifi = findWifiNetwork(cm, active, caps);
        boolean isWifi = wifi != null;
        if (isWifi) active = wifi;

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
        String securityType = "UNKNOWN";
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
                securityType = readSecurityType(info);
            }
        }

        long latencyMs = -1;
        if (isWifi && !"Unavailable".equals(gateway)) {
            int[] probePorts = { 80, 443, 53 };
            for (int p : probePorts) {
                long t0 = System.currentTimeMillis();
                boolean replied = false;
                try (Socket s = new Socket()) {
                    s.connect(new InetSocketAddress(gateway, p), 600);
                    replied = true;
                } catch (Exception e) {
                    replied = String.valueOf(e.getMessage()).contains("ECONNREFUSED");
                }
                if (replied) {
                    latencyMs = Math.max(1, System.currentTimeMillis() - t0);
                    break;
                }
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
        ret.put("securityType", securityType);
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
