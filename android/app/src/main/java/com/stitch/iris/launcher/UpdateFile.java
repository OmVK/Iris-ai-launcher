package com.stitch.iris.launcher;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

final class UpdateFile {
    private static final String NAME = "iris-update.apk";

    interface Progress {
        void onPercent(int percent);
    }

    private UpdateFile() {}

    static boolean isAllowedUrl(String url) {
        return url != null && (url.startsWith("https://github.com/OmVK/Iris-ai-launcher/")
            || url.startsWith("https://objects.githubusercontent.com/")
            || url.startsWith("https://release-assets.githubusercontent.com/"));
    }

    static File fetch(String url, String sha256, File folder, Progress progress) throws IOException {
        File apk = new File(folder, NAME);
        if (matches(apk, sha256)) return apk;
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("User-Agent", "IrisLauncher");
        try {
            int status = connection.getResponseCode();
            if (status != 200) throw new IOException("HTTP " + status);
            return save(connection.getInputStream(), connection.getContentLengthLong(), sha256, folder, progress);
        } finally {
            connection.disconnect();
        }
    }

    static File save(InputStream source, long total, String sha256, File folder, Progress progress) throws IOException {
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("no space for the update");
        File part = new File(folder, NAME + ".part");
        long done = 0L;
        int last = -1;
        try (InputStream in = source; FileOutputStream out = new FileOutputStream(part)) {
            byte[] buffer = new byte[65536];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                done += read;
                int percent = total > 0 ? (int) (done * 100L / total) : 0;
                if (percent != last) progress.onPercent(percent);
                last = percent;
            }
        }
        boolean complete = total <= 0 || done == total;
        boolean genuine = sha256 == null || sha256.isEmpty() || matches(part, sha256);
        File apk = new File(folder, NAME);
        if (!complete || !genuine) {
            part.delete();
            throw new IOException(complete ? "the file is damaged, please try again" : "the connection was interrupted");
        }
        apk.delete();
        if (!part.renameTo(apk)) throw new IOException("the file could not be saved");
        return apk;
    }

    static boolean matches(File file, String sha256) throws IOException {
        if (sha256 == null || sha256.isEmpty() || !file.isFile()) return false;
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[65536];
            int read;
            while ((read = in.read(buffer)) != -1) digest.update(buffer, 0, read);
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format(Locale.US, "%02x", b));
            return hex.toString().equalsIgnoreCase(sha256);
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }
}
