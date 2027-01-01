package com.stitch.iris.launcher;

import java.util.ArrayList;
import java.util.List;

final class CopilotKeys {

    private CopilotKeys() {}

    static final String NO_KEY = "No API key configured in IRIS Settings";
    static final String UNREADABLE = "Your saved API key could not be read. Close IRIS and open it again, or save the key again in IRIS Settings.";
    static final String NANO_ONLY = "Copilot cannot use Gemini Nano. Choose Gemini, Groq or NVIDIA in IRIS Settings and save its API key.";

    static final class Choice {
        final String backend;
        final String key;

        Choice(String backend, String key) {
            this.backend = backend;
            this.key = key;
        }
    }

    private static String clean(String key) {
        return key == null ? "" : key.trim();
    }

    static Choice pick(String backend, String gemini, String groq, String nvidia, String legacy) {
        String old = clean(legacy);
        boolean oldIsGroq = old.startsWith("gsk_");
        boolean oldIsNvidia = old.startsWith("nvapi-");
        String geminiKey = clean(gemini);
        String groqKey = clean(groq);
        String nvidiaKey = clean(nvidia);
        if (geminiKey.isEmpty() && !oldIsGroq && !oldIsNvidia) geminiKey = old;
        if (groqKey.isEmpty() && oldIsGroq) groqKey = old;

        String chosen = backend == null ? "" : backend.toUpperCase(java.util.Locale.ROOT);
        String[] order = "GROQ".equals(chosen) ? new String[]{"GROQ", "GEMINI", "NVIDIA"}
                : "NVIDIA".equals(chosen) ? new String[]{"NVIDIA", "GEMINI", "GROQ"}
                : "ONDEVICE".equals(chosen) ? new String[]{"GEMINI", "GROQ"}
                : new String[]{"GEMINI", "GROQ", "NVIDIA"};
        for (String name : order) {
            String key = "GEMINI".equals(name) ? geminiKey : "GROQ".equals(name) ? groqKey : nvidiaKey;
            if (!key.isEmpty()) return new Choice(name, key);
        }
        return null;
    }

    static String whyMissing(String backend, boolean somethingSaved, boolean nvidiaReadable) {
        if ("ONDEVICE".equalsIgnoreCase(backend) && nvidiaReadable) return NANO_ONLY;
        return somethingSaved ? UNREADABLE : NO_KEY;
    }

    static List<String> models(String saved) {
        List<String> models = new ArrayList<>();
        for (String id : clean(saved).split("\n")) {
            String name = id.trim();
            if (!name.isEmpty() && !models.contains(name)) models.add(name);
        }
        return models;
    }
}
