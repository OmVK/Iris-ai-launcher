package com.stitch.iris.launcher;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ThemedIconRendererTest {
    @Test
    public void tintAcceptsOnlySixHexDigits() {
        assertEquals(Integer.valueOf(0xFF00DBE7), ThemedIconRenderer.parseTint("00dbe7"));
        assertNull(ThemedIconRenderer.parseTint("#00dbe7"));
        assertNull(ThemedIconRenderer.parseTint("00dbe7ff"));
        assertNull(ThemedIconRenderer.parseTint(null));
    }

    @Test
    public void boundsFollowTheVisibleSymbol() {
        int[] pixels = new int[25];
        assertNull(ThemedIconRenderer.visibleBounds(pixels, 5, 5));
        pixels[1 * 5 + 2] = 0xFF000000;
        pixels[3 * 5 + 4] = 0x80FFFFFF;
        pixels[0] = 0x05FFFFFF;
        assertArrayEquals(new int[]{2, 1, 5, 4}, ThemedIconRenderer.visibleBounds(pixels, 5, 5));
    }
}
