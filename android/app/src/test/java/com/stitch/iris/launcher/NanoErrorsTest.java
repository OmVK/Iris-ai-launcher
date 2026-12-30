package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.common.GenAiException.ErrorCode;
import org.junit.Test;

public class NanoErrorsTest {

    @Test
    public void mapsEveryStatus() {
        assertEquals("available", NanoErrors.status(FeatureStatus.AVAILABLE));
        assertEquals("downloadable", NanoErrors.status(FeatureStatus.DOWNLOADABLE));
        assertEquals("downloading", NanoErrors.status(FeatureStatus.DOWNLOADING));
        assertEquals("unavailable", NanoErrors.status(FeatureStatus.UNAVAILABLE));
        assertEquals("unavailable", NanoErrors.status(99));
    }

    @Test
    public void tellsTheAppWhichErrorsItCanRetry() {
        assertEquals("TOO_LARGE", NanoErrors.code(ErrorCode.REQUEST_TOO_LARGE));
        assertEquals("BUSY", NanoErrors.code(ErrorCode.BUSY));
        assertEquals("CANCELLED", NanoErrors.code(ErrorCode.CANCELLED));
        assertEquals("FAILED", NanoErrors.code(ErrorCode.UNKNOWN));
    }

    @Test
    public void largePhotosAreReadAtASmallerSize() {
        assertEquals(1, NanoErrors.sampleSize(1000, 1024));
        assertEquals(1, NanoErrors.sampleSize(1280, 1024));
        assertEquals(2, NanoErrors.sampleSize(2048, 1024));
        assertEquals(4, NanoErrors.sampleSize(5000, 1024));
        assertEquals(1, NanoErrors.sampleSize(-1, 1024));
    }

    @Test
    public void explainsErrorsInPlainWords() {
        assertTrue(NanoErrors.message(ErrorCode.PER_APP_BATTERY_USE_QUOTA_EXCEEDED).contains("Try again later"));
        assertTrue(NanoErrors.message(ErrorCode.BACKGROUND_USE_BLOCKED).contains("on screen"));
        assertTrue(NanoErrors.message(1234).contains("1234"));
    }
}
