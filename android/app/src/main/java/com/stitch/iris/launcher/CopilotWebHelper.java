package com.stitch.iris.launcher;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import org.json.JSONArray;
import org.json.JSONObject;

public final class CopilotWebHelper {
    private CopilotWebHelper() {}

    public static String fetchWikipediaFacts(String queryText) {
        if (queryText == null || queryText.trim().isEmpty()) return "";
        HttpURLConnection conn = null;
        try {
            String cleaned = queryText.replaceAll("[^a-zA-Z0-9\\s]", " ").trim();
            String[] words = cleaned.split("\\s+");
            StringBuilder qSb = new StringBuilder();
            for (int i = Math.max(0, words.length - 8); i < words.length; i++) {
                if (words[i].length() > 2) qSb.append(words[i]).append(" ");
            }
            String q = qSb.toString().trim();
            if (q.isEmpty()) return "";
            String urlStr = "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch="
                    + URLEncoder.encode(q, "UTF-8") + "&utf8=&format=json";
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(3500);
            conn.setReadTimeout(3500);
            if (conn.getResponseCode() == 200) {
                JSONObject json = new JSONObject(readStream(conn.getInputStream()));
                JSONObject queryObj = json.optJSONObject("query");
                JSONArray searchArr = queryObj != null ? queryObj.optJSONArray("search") : null;
                if (searchArr != null && searchArr.length() > 0) {
                    StringBuilder facts = new StringBuilder("\n[Live Web Encyclopedia Reference]:\n");
                    for (int i = 0; i < Math.min(2, searchArr.length()); i++) {
                        JSONObject item = searchArr.getJSONObject(i);
                        String title = item.optString("title", "");
                        String snippet = item.optString("snippet", "").replaceAll("<[^>]*>", "");
                        facts.append("- ").append(title).append(": ").append(snippet).append("\n");
                    }
                    return facts.toString();
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
        return "";
    }

    public static String readStream(InputStream is) {
        if (is == null) return "";
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(is, "UTF-8"))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append("\n");
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
