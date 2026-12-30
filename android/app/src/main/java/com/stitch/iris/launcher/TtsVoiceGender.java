package com.stitch.iris.launcher;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

enum TtsVoiceGender {
    MALE, FEMALE, UNKNOWN;

    private static final List<String> MALE_TOKENS = Arrays.asList(
            "male", "man", "guy", "boy", "deep", "iol", "iom", "tpd", "rjs", "gbb", "gbd");
    private static final List<String> FEMALE_TOKENS = Arrays.asList(
            "female", "woman", "girl", "lady", "aria", "sfg", "tpf", "tpc", "iob", "iog", "gba", "gbc", "gbg", "fis");

    static TtsVoiceGender ofTimbre(String timbre) {
        String value = timbre == null ? "" : timbre.toLowerCase(Locale.ROOT);
        if (value.contains("female")) return FEMALE;
        return value.contains("male") || value.contains("narrator") ? MALE : FEMALE;
    }

    static TtsVoiceGender ofVoiceName(String name) {
        if (name == null) return UNKNOWN;
        List<String> tokens = Arrays.asList(name.toLowerCase(Locale.ROOT).split("[^a-z]+"));
        for (String token : FEMALE_TOKENS) if (tokens.contains(token)) return FEMALE;
        for (String token : MALE_TOKENS) if (tokens.contains(token)) return MALE;
        return UNKNOWN;
    }
}
