package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import org.junit.Test;

public class CopilotToneMemoryTest {
    @Test
    public void defaultsFormalAndCasualAppsCorrectly() {
        assertEquals(CopilotToneMemory.TONE_FORMAL, CopilotToneMemory.defaultToneForPackage("com.google.android.gm"));
        assertEquals(CopilotToneMemory.TONE_FORMAL, CopilotToneMemory.defaultToneForPackage("com.slack"));
        assertEquals(CopilotToneMemory.TONE_CASUAL, CopilotToneMemory.defaultToneForPackage("com.whatsapp"));
        assertEquals(CopilotToneMemory.TONE_CASUAL, CopilotToneMemory.defaultToneForPackage("com.whatsapp__u95"));
        assertEquals(CopilotToneMemory.TONE_NEUTRAL, CopilotToneMemory.defaultToneForPackage("com.example.unknown"));
    }

    @Test
    public void normalizesUnknownToneToNeutral() {
        assertEquals(CopilotToneMemory.TONE_FORMAL, CopilotToneMemory.normalizeTone("formal"));
        assertEquals(CopilotToneMemory.TONE_CASUAL, CopilotToneMemory.normalizeTone(" casual "));
        assertEquals(CopilotToneMemory.TONE_NEUTRAL, CopilotToneMemory.normalizeTone("pirate"));
        assertEquals(CopilotToneMemory.TONE_NEUTRAL, CopilotToneMemory.normalizeTone(null));
    }

    @Test
    public void buildsHintWithoutContextSafely() {
        assertEquals("Tone preference: professional, clear, and polite.", CopilotToneMemory.buildToneHint(null, "com.slack", "Alex"));
        assertEquals("Tone preference: natural, warm, and conversational.", CopilotToneMemory.buildToneHint(null, "com.whatsapp", "Sam"));
        assertEquals("", CopilotToneMemory.buildToneHint(null, "com.example.notes", ""));
    }
}
