package com.stitch.iris.launcher;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.security.DigestInputStream;
import java.security.DigestOutputStream;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

final class VaultFileCrypto {
    static final String PARTIAL_SUFFIX = ".part";
    static final int CHUNK_SIZE = 1024 * 1024;
    private static final byte[] MAGIC = {'I', 'R', 'I', 'S', 'R', 'E', 'C', '1'};
    private static final int NONCE_PREFIX_LENGTH = 7;
    private static final int TAG_LENGTH = 16;

    interface KeyWrapper {
        byte[] wrap(byte[] key) throws GeneralSecurityException, IOException;
        byte[] unwrap(byte[] wrapped) throws GeneralSecurityException, IOException;
    }

    private VaultFileCrypto() {}

    static void encrypt(InputStream in, OutputStream out, KeyWrapper wrapper) throws GeneralSecurityException, IOException {
        SecureRandom random = new SecureRandom();
        byte[] key = new byte[32];
        byte[] prefix = new byte[NONCE_PREFIX_LENGTH];
        random.nextBytes(key);
        random.nextBytes(prefix);
        byte[] wrapped = wrapper.wrap(key);

        DataOutputStream data = new DataOutputStream(out);
        data.write(MAGIC);
        data.writeInt(wrapped.length);
        data.write(wrapped);
        data.write(prefix);

        byte[] current = new byte[CHUNK_SIZE];
        byte[] next = new byte[CHUNK_SIZE];
        int currentLength = readChunk(in, current);
        int counter = 0;
        while (true) {
            int nextLength = currentLength == CHUNK_SIZE ? readChunk(in, next) : 0;
            boolean last = nextLength == 0;
            byte[] sealed = cipher(Cipher.ENCRYPT_MODE, key, prefix, counter++, last).doFinal(current, 0, currentLength);
            data.writeBoolean(last);
            data.writeInt(sealed.length);
            data.write(sealed);
            if (last) break;
            byte[] swap = current;
            current = next;
            next = swap;
            currentLength = nextLength;
        }
        data.flush();
        Arrays.fill(key, (byte) 0);
    }

    static void decrypt(InputStream in, OutputStream out, KeyWrapper wrapper) throws GeneralSecurityException, IOException {
        DataInputStream data = new DataInputStream(in);
        byte[] magic = new byte[MAGIC.length];
        data.readFully(magic);
        if (!Arrays.equals(magic, MAGIC)) throw new IOException("Unknown vault file format");
        int wrappedLength = data.readInt();
        if (wrappedLength <= 0 || wrappedLength > 1024) throw new IOException("Invalid vault file header");
        byte[] wrapped = new byte[wrappedLength];
        data.readFully(wrapped);
        byte[] prefix = new byte[NONCE_PREFIX_LENGTH];
        data.readFully(prefix);
        byte[] key = wrapper.unwrap(wrapped);

        int counter = 0;
        boolean last;
        do {
            last = data.readBoolean();
            int length = data.readInt();
            if (length < TAG_LENGTH || length > CHUNK_SIZE + TAG_LENGTH) throw new IOException("Invalid vault file chunk");
            byte[] sealed = new byte[length];
            data.readFully(sealed);
            out.write(cipher(Cipher.DECRYPT_MODE, key, prefix, counter++, last).doFinal(sealed));
        } while (!last);
        if (data.read() != -1) throw new IOException("Unexpected data after vault file");
        out.flush();
        Arrays.fill(key, (byte) 0);
    }

    static void encryptTo(InputStream source, File target, KeyWrapper wrapper) throws GeneralSecurityException, IOException {
        File partial = new File(target.getParentFile(), target.getName() + PARTIAL_SUFFIX);
        try {
            MessageDigest original = MessageDigest.getInstance("SHA-256");
            try (FileOutputStream file = new FileOutputStream(partial)) {
                BufferedOutputStream out = new BufferedOutputStream(file);
                encrypt(new DigestInputStream(source, original), out, wrapper);
                out.flush();
                file.getFD().sync();
            }

            MessageDigest restored = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new BufferedInputStream(new FileInputStream(partial));
                 OutputStream out = new DigestOutputStream(new DiscardStream(), restored)) {
                decrypt(in, out, wrapper);
            }
            if (!MessageDigest.isEqual(original.digest(), restored.digest())) throw new IOException("Encrypted copy does not match");
            if (!partial.renameTo(target)) throw new IOException("Could not store encrypted file");
        } finally {
            partial.delete();
        }
    }

    static File encryptAndReplace(File source, KeyWrapper wrapper) throws GeneralSecurityException, IOException {
        File target = new File(source.getParentFile(), source.getName() + ".enc");
        try (InputStream in = new BufferedInputStream(new FileInputStream(source))) {
            encryptTo(in, target, wrapper);
        }
        if (!source.delete()) throw new IOException("Could not remove unencrypted file");
        return target;
    }

    static void decryptFile(File source, File target, KeyWrapper wrapper) throws GeneralSecurityException, IOException {
        boolean complete = false;
        try (InputStream in = new BufferedInputStream(new FileInputStream(source));
             OutputStream out = new BufferedOutputStream(new FileOutputStream(target))) {
            decrypt(in, out, wrapper);
            complete = true;
        } catch (EOFException e) {
            throw new IOException("Vault file is incomplete", e);
        } finally {
            if (!complete) target.delete();
        }
    }

    private static Cipher cipher(int mode, byte[] key, byte[] prefix, int counter, boolean last) throws GeneralSecurityException {
        byte[] nonce = ByteBuffer.allocate(12).put(prefix).putInt(counter).put((byte) (last ? 1 : 0)).array();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_LENGTH * 8, nonce));
        return cipher;
    }

    private static int readChunk(InputStream in, byte[] buffer) throws IOException {
        int total = 0;
        while (total < buffer.length) {
            int read = in.read(buffer, total, buffer.length - total);
            if (read < 0) break;
            total += read;
        }
        return total;
    }

    private static final class DiscardStream extends OutputStream {
        @Override
        public void write(int b) {}

        @Override
        public void write(byte[] b, int off, int len) {}
    }
}
