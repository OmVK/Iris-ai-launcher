package com.stitch.iris.launcher;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class IrisBackupPluginTest {
    @Test
    public void onlyAutomaticBackupsMayBeDeleted() {
        assertTrue(IrisBackupPlugin.isAutoBackupName("iris-auto-backup-2026-12-30T21-40-00.json"));
        assertTrue(IrisBackupPlugin.isAutoBackupName("iris-auto-backup-2026-12-30T21-40-00 (1).json"));
        assertFalse(IrisBackupPlugin.isAutoBackupName("iris-backup-2026-12-30T21-40-00.json"));
        assertFalse(IrisBackupPlugin.isAutoBackupName("iris-backup-encrypted-2026-12-30T21-40-00.json"));
        assertFalse(IrisBackupPlugin.isAutoBackupName("holiday.jpg"));
        assertFalse(IrisBackupPlugin.isAutoBackupName(null));
    }
}
