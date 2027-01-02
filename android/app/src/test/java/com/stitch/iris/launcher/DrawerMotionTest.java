package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DrawerMotionTest {
    @Test
    public void springReachesBothEnds() {
        for (boolean opening : new boolean[]{true, false}) {
            DrawerMotion motion = new DrawerMotion();
            float target = opening ? 0f : 1136f;
            motion.position = opening ? 1136f : 0f;
            int frames = 0;
            while (!motion.arrived(target, opening) && frames < 200) {
                motion.advance(target, 1f / 90f);
                frames++;
            }
            assertTrue("frames " + frames, frames > 5 && frames < 90);
        }
    }

    @Test
    public void swipesMatchTheWebDrawer() {
        assertNull(DrawerMotion.swipe(3f, -7f));
        assertNull(DrawerMotion.swipe(13f, 2f));
        assertEquals("swipe_up", DrawerMotion.swipe(2f, -9f));
        assertEquals("swipe_down", DrawerMotion.swipe(2f, 9f));
        assertEquals("swipe_left", DrawerMotion.swipe(-15f, 3f));
        assertEquals("swipe_right", DrawerMotion.swipe(15f, 3f));
    }

    @Test
    public void releaseDecidesOpenOrClosed() {
        assertTrue(DrawerMotion.opens(40f, 0f));
        assertTrue(DrawerMotion.opens(20f, 0.5f));
        assertFalse(DrawerMotion.opens(20f, 0.1f));
        assertFalse(DrawerMotion.opens(300f, -0.5f));
        assertTrue(DrawerMotion.closes(60f, 10f));
        assertFalse(DrawerMotion.closes(60f, 50f));
        assertFalse(DrawerMotion.closes(-60f, 0f));
    }
}
