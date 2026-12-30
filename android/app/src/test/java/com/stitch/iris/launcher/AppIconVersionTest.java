package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AppIconVersionTest {
    @Test
    public void anUpdatedAppGetsANewIconLink() {
        assertNotEquals(AppIconVersion.url("com.a", 1000L), AppIconVersion.url("com.a", 2000L));
        assertEquals("https://localhost/__iris_icon__/com.a", AppIconVersion.url("com.a", 0L));
    }

    @Test
    public void onlyIconsOfTheChangedAppAreRenewed() {
        assertTrue(AppIconVersion.belongsTo("com.a", "com.a"));
        assertTrue(AppIconVersion.belongsTo("com.a__u10", "com.a"));
        assertFalse(AppIconVersion.belongsTo("com.a.lite", "com.a"));
    }
}
