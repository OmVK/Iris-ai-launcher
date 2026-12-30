package com.stitch.iris.launcher;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Log;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.UUID;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class VaultMedia {
    static final String ENCRYPTED_SUFFIX = ".enc";
    private static final String TAG = "VaultMedia";
    private static final String KEY_ALIAS = "iris_vault_media_master";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_LENGTH = 12;
    private static final String[] FOLDERS = {"private_vault", "silent_captures"};
    private static boolean leftoversRemoved = false;

    private static final VaultFileCrypto.KeyWrapper WRAPPER = new VaultFileCrypto.KeyWrapper() {
        @Override
        public byte[] wrap(byte[] key) throws GeneralSecurityException, IOException {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, getKey(true));
            byte[] iv = cipher.getIV();
            byte[] sealed = cipher.doFinal(key);
            byte[] wrapped = new byte[iv.length + sealed.length];
            System.arraycopy(iv, 0, wrapped, 0, iv.length);
            System.arraycopy(sealed, 0, wrapped, iv.length, sealed.length);
            return wrapped;
        }

        @Override
        public byte[] unwrap(byte[] wrapped) throws GeneralSecurityException, IOException {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, getKey(false), new GCMParameterSpec(128, wrapped, 0, IV_LENGTH));
            return cipher.doFinal(wrapped, IV_LENGTH, wrapped.length - IV_LENGTH);
        }
    };

    private VaultMedia() {}

    private static synchronized SecretKey getKey(boolean create) throws GeneralSecurityException, IOException {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        SecretKey existing = (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        if (existing != null) return existing;
        if (!create) throw new GeneralSecurityException("Vault media key is missing");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return generator.generateKey();
    }

    static File store(Context context, InputStream in, String name) throws GeneralSecurityException, IOException {
        File folder = folder(context, FOLDERS[0]);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not create vault folder");
        File target = new File(folder, name + ENCRYPTED_SUFFIX);
        VaultFileCrypto.encryptTo(in, target, WRAPPER);
        return target;
    }

    static void write(File source, OutputStream out) throws GeneralSecurityException, IOException {
        try (InputStream in = new BufferedInputStream(new FileInputStream(source))) {
            if (source.getName().endsWith(ENCRYPTED_SUFFIX)) {
                VaultFileCrypto.decrypt(in, out, WRAPPER);
                return;
            }
            byte[] buffer = new byte[65536];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
            out.flush();
        }
    }

    static synchronized void protectExisting(Context context) {
        boolean firstRun = !leftoversRemoved;
        leftoversRemoved = true;
        if (firstRun) deleteTree(playbackDir(context));
        for (String name : FOLDERS) {
            File[] files = folder(context, name).listFiles();
            if (files == null) continue;
            for (File file : files) {
                if (firstRun && file.getName().endsWith(VaultFileCrypto.PARTIAL_SUFFIX)) {
                    file.delete();
                } else if (file.length() > 0 && file.getName().matches("(?i).+\\.(jpg|jpeg|png|webp|heic|mp4|webm|mov|m4a|aac|mp3|wav)")) {
                    try {
                        VaultFileCrypto.encryptAndReplace(file, WRAPPER);
                    } catch (Exception e) {
                        Log.e(TAG, "Vault file could not be encrypted, original kept", e);
                    }
                }
            }
        }
    }

    static File resolve(Context context, String folder, String name) throws IOException {
        if (name == null || name.isEmpty() || name.contains("..") || !name.equals(new File(name).getName())) throw new IOException("Invalid file name");
        File file = new File(folder(context, FOLDERS[1].equals(folder) ? FOLDERS[1] : FOLDERS[0]), name);
        if (!file.isFile()) throw new IOException("Vault file not found");
        return file;
    }

    static String originalName(String name) {
        return name.endsWith(ENCRYPTED_SUFFIX) ? name.substring(0, name.length() - ENCRYPTED_SUFFIX.length()) : name;
    }

    static File openPlayback(Context context, File source) throws GeneralSecurityException, IOException {
        File session = new File(playbackDir(context), UUID.randomUUID().toString());
        if (!session.mkdirs()) throw new IOException("Could not prepare playback");
        File target = new File(session, originalName(source.getName()));
        try {
            VaultFileCrypto.decryptFile(source, target, WRAPPER);
            return target;
        } catch (GeneralSecurityException | IOException e) {
            deleteTree(session);
            throw e;
        }
    }

    static void closePlayback(Context context, String session) {
        if (session != null && session.matches("[0-9a-f-]{36}")) deleteTree(new File(playbackDir(context), session));
    }

    private static File folder(Context context, String name) {
        return new File(context.getFilesDir(), name);
    }

    private static File playbackDir(Context context) {
        return new File(context.getCacheDir(), "vault_playback");
    }

    private static void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        file.delete();
    }
}
