package com.stitch.iris.launcher;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class FolderGenieTest {
    private static float[] at(float p, float top) {
        float[] out = new float[8];
        FolderGenie.corners(p, 20f, top, 60f, top + 40f, 340f, 300f, out);
        return out;
    }

    @Test
    public void startsOnTheIconAndEndsOnTheWindow() {
        assertArrayEquals(new float[]{20, 400, 60, 400, 60, 440, 20, 440}, at(0f, 400f), 0.01f);
        assertArrayEquals(new float[]{0, 0, 340, 0, 340, 300, 0, 300}, at(1f, 400f), 0.01f);
    }

    @Test
    public void theFarEdgeLeads() {
        float[] below = at(0.5f, 400f);
        assertEquals(0.6701f, 1f - below[0] / 20f, 0.001f);
        assertEquals(0.3078f, 1f - below[6] / 20f, 0.001f);
        float[] above = at(0.5f, -200f);
        assertEquals(0.3078f, 1f - above[0] / 20f, 0.001f);
    }

    @Test
    public void windowGrowsUntilItScrolls() {
        assertEquals(228, FolderGenie.windowHeight(4, 70f, 16f, 100f, 128f, 560f, 790f));
        assertEquals(342, FolderGenie.windowHeight(9, 70f, 16f, 100f, 128f, 560f, 790f));
        assertEquals(660, FolderGenie.windowHeight(49, 70f, 16f, 100f, 128f, 560f, 790f));
        assertEquals(600, FolderGenie.windowHeight(49, 70f, 16f, 100f, 128f, 560f, 600f));
    }
}
