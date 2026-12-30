package com.stitch.iris.launcher;

import static org.junit.Assert.*;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import java.util.Random;

public class VaultFileCryptoTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private final VaultFileCrypto.KeyWrapper wrapper = new VaultFileCrypto.KeyWrapper() {
        @Override
        public byte[] wrap(byte[] key) { return flip(key); }

        @Override
        public byte[] unwrap(byte[] wrapped) { return flip(wrapped); }

        private byte[] flip(byte[] input) {
            byte[] output = input.clone();
            for (int i = 0; i < output.length; i++) output[i] ^= 0x5a;
            return output;
        }
    };

    private byte[] sample(int size) {
        byte[] data = new byte[size];
        new Random(size).nextBytes(data);
        return data;
    }

    private byte[] encrypt(byte[] data) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        VaultFileCrypto.encrypt(new ByteArrayInputStream(data), out, wrapper);
        return out.toByteArray();
    }

    private byte[] decrypt(byte[] data) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        VaultFileCrypto.decrypt(new ByteArrayInputStream(data), out, wrapper);
        return out.toByteArray();
    }

    private void assertRejected(byte[] data) throws Exception {
        try {
            decrypt(data);
        } catch (IOException | GeneralSecurityException expected) {
            return;
        }
        fail("Damaged recording was accepted");
    }

    @Test
    public void restoresRecordingsOfAnySize() throws Exception {
        int chunk = VaultFileCrypto.CHUNK_SIZE;
        for (int size : new int[]{0, 1, chunk - 1, chunk, chunk + 1, 2 * chunk, 3 * chunk + 77}) {
            byte[] data = sample(size);
            assertArrayEquals("size " + size, data, decrypt(encrypt(data)));
        }
    }

    @Test
    public void rejectsDamagedOrShortenedRecordings() throws Exception {
        int header = 8 + 4 + 32 + 7;
        int sealedChunk = 1 + 4 + VaultFileCrypto.CHUNK_SIZE + 16;
        byte[] encrypted = encrypt(sample(2 * VaultFileCrypto.CHUNK_SIZE + 10));

        byte[] tampered = encrypted.clone();
        tampered[encrypted.length / 2] ^= 1;
        assertRejected(tampered);

        assertRejected(Arrays.copyOf(encrypted, encrypted.length - 1));
        byte[] missingEnd = Arrays.copyOf(encrypted, header + sealedChunk);
        assertRejected(missingEnd);
        missingEnd[header] = 1;
        assertRejected(missingEnd);

        byte[] swapped = encrypted.clone();
        System.arraycopy(encrypted, header, swapped, header + sealedChunk, sealedChunk);
        System.arraycopy(encrypted, header + sealedChunk, swapped, header, sealedChunk);
        assertRejected(swapped);

        assertRejected(Arrays.copyOf(encrypted, encrypted.length + 1));
    }

    @Test
    public void replacesOriginalOnlyWithReadableCopy() throws Exception {
        byte[] data = sample(1500000);
        File source = folder.newFile("clip.mp4");
        Files.write(source.toPath(), data);

        File encrypted = VaultFileCrypto.encryptAndReplace(source, wrapper);
        assertFalse(source.exists());
        assertEquals("clip.mp4.enc", encrypted.getName());
        File restored = new File(folder.getRoot(), "restored.mp4");
        VaultFileCrypto.decryptFile(encrypted, restored, wrapper);
        assertArrayEquals(data, Files.readAllBytes(restored.toPath()));
    }

    @Test
    public void keepsOriginalWhenEncryptionFails() throws Exception {
        File source = folder.newFile("clip.mp4");
        Files.write(source.toPath(), sample(100));
        VaultFileCrypto.KeyWrapper broken = new VaultFileCrypto.KeyWrapper() {
            @Override
            public byte[] wrap(byte[] key) { return key.clone(); }

            @Override
            public byte[] unwrap(byte[] wrapped) { return new byte[32]; }
        };
        try {
            VaultFileCrypto.encryptAndReplace(source, broken);
            fail("Unreadable copy was accepted");
        } catch (GeneralSecurityException expected) {
            assertTrue(source.exists());
            assertEquals(1, folder.getRoot().listFiles().length);
        }
    }
}
