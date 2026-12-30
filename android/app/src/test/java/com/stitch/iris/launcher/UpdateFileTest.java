package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class UpdateFileTest {
    private static final String ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    @Rule public final TemporaryFolder folder = new TemporaryFolder();

    private static ByteArrayInputStream abc() {
        return new ByteArrayInputStream("abc".getBytes());
    }

    @Test
    public void aFinishedDownloadIsKeptAndNotDownloadedAgain() throws IOException {
        List<Integer> percents = new ArrayList<>();
        File apk = UpdateFile.save(abc(), 3, ABC, folder.getRoot(), percents::add);
        assertTrue(UpdateFile.matches(apk, ABC));
        assertEquals(100, (int) percents.get(percents.size() - 1));
        assertEquals(apk, UpdateFile.fetch("https://invalid.invalid/", ABC, folder.getRoot(), percents::add));
    }

    @Test
    public void aBrokenOrDifferentFileIsNeverOfferedForInstall() {
        assertThrows(IOException.class, () -> UpdateFile.save(abc(), 5, ABC, folder.getRoot(), p -> {}));
        assertThrows(IOException.class, () -> UpdateFile.save(abc(), 3, "00", folder.getRoot(), p -> {}));
        assertEquals(0, folder.getRoot().list().length);
    }

    @Test
    public void onlyIrisReleasesCanBeDownloaded() {
        assertTrue(UpdateFile.isAllowedUrl("https://github.com/OmVK/Iris-ai-launcher/releases/download/v1.1.2/iris-v1.1.2.apk"));
        assertFalse(UpdateFile.isAllowedUrl("https://github.com/someone/else/a.apk"));
        assertFalse(UpdateFile.isAllowedUrl("http://github.com/OmVK/Iris-ai-launcher/a.apk"));
    }
}
