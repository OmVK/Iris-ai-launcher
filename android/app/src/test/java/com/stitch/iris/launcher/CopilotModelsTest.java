package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class CopilotModelsTest {

    @Test
    public void newestStableFlashWins() {
        assertTrue(CopilotModels.geminiScore("gemini-9.1-flash") > CopilotModels.geminiScore("gemini-3.8-flash"));
        assertTrue(CopilotModels.geminiScore("gemini-2.5-flash") > CopilotModels.geminiScore("gemini-4-carbon"));
        assertEquals(-1, CopilotModels.geminiScore("gemini-3.1-flash-image"), 0);
        assertEquals(-1, CopilotModels.geminiScore("gemini-3.8-flash-tts"), 0);
    }

    @Test
    public void groqPicksChatModelsOnly() {
        assertTrue(CopilotModels.groqScore("whisper-large-v3", 1900000000L) < CopilotModels.groqScore("openai/gpt-oss-20b", 1700000000L));
        assertTrue(CopilotModels.groqScore("maker/new-70b", 1800000000L) > CopilotModels.groqScore("maker/old-70b", 1600000000L));
    }

    @Test
    public void keyErrorsAreExplained() {
        String expired = "Gemini HTTP 400: {\"error\":{\"message\":\"API key expired. Please renew the API key.\",\"reason\":\"API_KEY_INVALID\"}}";
        assertTrue(CopilotModels.isKeyProblem(expired));
        assertEquals("Your Gemini key has expired. Replace it with a new API key in IRIS Settings.", CopilotModels.explain(expired));
        assertTrue(CopilotModels.explain("Groq HTTP 401: {\"error\":{\"code\":\"invalid_api_key\"}}").startsWith("Groq did not accept your API key"));
        assertTrue(CopilotModels.explain("NVIDIA HTTP 403: Authorization failed").startsWith("NVIDIA did not accept your API key"));
        assertTrue(CopilotModels.explain("Gemini HTTP 503: overloaded").contains("busy"));
        assertFalse(CopilotModels.isKeyProblem("Gemini HTTP 400: bad request"));
        assertEquals("No API key configured in IRIS Settings", CopilotModels.explain("No API key configured in IRIS Settings"));
    }

    @Test
    public void thinkingIsHidden() {
        assertEquals("Hello", CopilotModels.withoutThinking("<think>plan\nmore</think>\nHello"));
        assertEquals("", CopilotModels.withoutThinking("<think>cut off"));
    }
}
