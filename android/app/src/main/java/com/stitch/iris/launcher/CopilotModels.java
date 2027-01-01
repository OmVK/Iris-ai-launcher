package com.stitch.iris.launcher;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class CopilotModels {

    private CopilotModels() {}

    static final String GEMINI_LATEST = "gemini-flash-latest";
    static final String GEMINI_LITE_LATEST = "gemini-flash-lite-latest";
    static final int MIN_OUTPUT_TOKENS = 1200;

    private static final Pattern NOT_CHAT = Pattern.compile("embed|image|veo|lyria|tts|audio|speech|voice|whisper|transcri|translat|(^|[-/])live(-|$)|aqa|guard|safety|moderat|rerank|retriev|robotics|computer-use|research|customtools|orpheus|playai|learnlm");
    private static final Pattern GEMINI = Pattern.compile("^gemini-(\\d+(?:\\.\\d+)?)(-flash-lite|-flash|-pro)?");
    private static final Pattern SIZE = Pattern.compile("(?:^|[-_/])(\\d+(?:\\.\\d+)?)b(?![a-z0-9])");
    private static final Pattern UNSTABLE = Pattern.compile("preview|exp(erimental)?(-|$)");

    private static String lower(String text) {
        return text == null ? "" : text.toLowerCase(Locale.ROOT);
    }

    static double geminiScore(String id) {
        String name = lower(id);
        if (name.isEmpty() || NOT_CHAT.matcher(name).find()) return -1;
        if (name.equals(GEMINI_LATEST)) return 900;
        if (name.equals(GEMINI_LITE_LATEST)) return 890;
        Matcher m = GEMINI.matcher(name);
        if (!m.find()) return name.startsWith("gemma-") ? 100 : -1;
        String line = m.group(2);
        double base = "-flash".equals(line) ? 1000 : "-flash-lite".equals(line) ? 995 : "-pro".equals(line) ? 480 : 500;
        return base + Double.parseDouble(m.group(1)) * 10 - (UNSTABLE.matcher(name).find() ? 40 : 0);
    }

    static double groqScore(String id, long created) {
        String name = lower(id);
        if (name.isEmpty() || NOT_CHAT.matcher(name).find()) return Double.NEGATIVE_INFINITY;
        Matcher m = SIZE.matcher(name);
        double size = m.find() ? Double.parseDouble(m.group(1)) : 20;
        return created / 31557600.0 + Math.log(size) / Math.log(2) / 2 - (name.contains("compound") ? 5 : 0);
    }

    static boolean isKeyProblem(String error) {
        String e = lower(error);
        return e.contains("http 401") || e.startsWith("nvidia http 403") || e.contains("api_key_invalid") || e.contains("invalid_api_key")
                || e.contains("api key not valid") || e.contains("invalid api key") || e.contains("api key expired")
                || e.contains("reported as leaked");
    }

    static boolean isLimit(String error) {
        String e = lower(error);
        return e.contains("http 429") || e.contains("quota");
    }

    static boolean isModelGone(String error) {
        String e = lower(error);
        return e.contains("http 404") || e.contains("http 410") || e.contains("discontinued") || e.contains("deprecated")
                || e.contains("no longer available") || e.contains("not found") || e.contains("decommissioned")
                || e.contains("retired") || e.contains("shut down") || e.contains("end of life");
    }

    static String explain(String error) {
        if (error == null || error.isEmpty()) return "Something went wrong. Try again.";
        String e = lower(error);
        int http = e.indexOf(" http ");
        if (http < 0 || !(e.startsWith("gemini") || e.startsWith("groq") || e.startsWith("nvidia"))) return error;
        String name = e.startsWith("groq") ? "Groq" : e.startsWith("nvidia") ? "NVIDIA" : "Gemini";
        if (isKeyProblem(e)) {
            if (e.contains("expired")) return "Your " + name + " key has expired. Replace it with a new API key in IRIS Settings.";
            return name + " did not accept your API key. Check it or replace it in IRIS Settings.";
        }
        if (isLimit(e)) return "Your " + name + " limit is used up for now. Try again later.";
        if (isModelGone(e)) return name + " has no working model for this right now. Try again later.";
        if (e.startsWith("5", http + 6)) return name + " is busy right now. Try again in a moment.";
        return name + " could not answer (error " + e.substring(http + 6, Math.min(e.length(), http + 9)) + ").";
    }

    static String withoutThinking(String text) {
        if (text == null) return "";
        return text.replaceAll("(?is)<think(?:ing)?>.*?</think(?:ing)?>\\s*", "").replaceAll("(?is)<think(?:ing)?>.*$", "").trim();
    }
}
