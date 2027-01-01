package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import org.junit.Test;

public class CopilotKeysTest {

    private static String pick(String backend, String gemini, String groq, String nvidia, String legacy) {
        CopilotKeys.Choice c = CopilotKeys.pick(backend, gemini, groq, nvidia, legacy);
        return c == null ? null : c.backend + ":" + c.key;
    }

    @Test
    public void nvidiaKeyAloneIsEnough() {
        assertEquals("NVIDIA:nvapi-1", pick("NVIDIA", "", "", "nvapi-1", ""));
        assertEquals("NVIDIA:nvapi-1", pick("GEMINI", "", "", "nvapi-1", ""));
        assertEquals("NVIDIA:nvapi-1", pick("GROQ", "", "", " nvapi-1 ", null));
    }

    @Test
    public void chosenServiceComesFirst() {
        assertEquals("NVIDIA:n", pick("NVIDIA", "g", "gsk_q", "n", "g"));
        assertEquals("GROQ:gsk_q", pick("GROQ", "g", "gsk_q", "n", "gsk_q"));
        assertEquals("GEMINI:g", pick("GEMINI", "g", "gsk_q", "n", "g"));
        assertEquals("GEMINI:g", pick("GROQ", "g", "", "n", ""));
    }

    @Test
    public void keysNeverGoToTheWrongService() {
        assertEquals("GROQ:gsk_q", pick("GEMINI", "", "", "", "gsk_q"));
        assertEquals("GEMINI:old", pick("GEMINI", "", "", "", "old"));
        assertNull(pick("GEMINI", "", "", "", "nvapi-1"));
    }

    @Test
    public void nanoDoesNotStartUsingNvidia() {
        assertNull(pick("ONDEVICE", "", "", "n", ""));
        assertEquals("GEMINI:g", pick("ONDEVICE", "g", "", "n", ""));
        assertEquals(CopilotKeys.NANO_ONLY, CopilotKeys.whyMissing("ONDEVICE", true, true));
    }

    @Test
    public void unreadableKeyIsNotCalledMissing() {
        assertEquals(CopilotKeys.NO_KEY, CopilotKeys.whyMissing("GEMINI", false, false));
        assertEquals(CopilotKeys.UNREADABLE, CopilotKeys.whyMissing("GEMINI", true, false));
        assertTrue(CopilotKeys.UNREADABLE.contains("API key"));
    }

    @Test
    public void modelListIsReadInOrder() {
        assertEquals(Arrays.asList("a/b", "c"), CopilotKeys.models("a/b\nc\n\na/b"));
        assertTrue(CopilotKeys.models(null).isEmpty());
    }
}
