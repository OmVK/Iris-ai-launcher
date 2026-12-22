package com.stitch.iris.launcher;

import org.junit.Test;
import java.util.Collections;
import static org.junit.Assert.*;

public class AppProfileKeyTest {
    @Test
    public void primaryProfileUsesPlainPackageNameAndCloneUsesCompositeSuffix() {
        assertEquals("com.whatsapp", AppProfileKey.buildKey("com.whatsapp", 0L, 0L));
        assertEquals("com.whatsapp__u95", AppProfileKey.buildKey("com.whatsapp", 95L, 0L));

        AppProfileKey.Parsed primary = AppProfileKey.parse("com.whatsapp", 0L);
        assertEquals("com.whatsapp", primary.rawPackageName);
        assertEquals(0L, primary.userSerial);
        assertFalse(primary.isClone);

        AppProfileKey.Parsed clone = AppProfileKey.parse("com.whatsapp__u999", 0L);
        assertEquals("com.whatsapp", clone.rawPackageName);
        assertEquals(999L, clone.userSerial);
        assertTrue(clone.isClone);
    }

    @Test
    public void parseGracefullyHandlesMalformedSuffix() {
        AppProfileKey.Parsed bad = AppProfileKey.parse("com.example__uXYZ", 0L);
        assertEquals("com.example__uXYZ", bad.rawPackageName);
        assertEquals(0L, bad.userSerial);
        assertFalse(bad.isClone);
    }

    @Test
    public void disambiguateLabelAppendsDualOnlyWhenCloneCollidesWithPrimaryLabel() {
        assertEquals(
                "WhatsApp (Dual)",
                AppProfileKey.disambiguateLabel("WhatsApp", true, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp")
        );
        assertEquals(
                "Work WhatsApp",
                AppProfileKey.disambiguateLabel("Work WhatsApp", true, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp")
        );
        assertEquals(
                "WhatsApp",
                AppProfileKey.disambiguateLabel("WhatsApp", false, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp")
        );
    }
}
