package com.stitch.iris.launcher;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Log;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "IrisBackup")
public class IrisBackupPlugin extends Plugin {
    private static final String TAG = "IrisBackup";
    private static final int FOLDER_ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    static boolean isAutoBackupName(String name) {
        return name != null && name.matches("iris-auto-backup-[0-9T-]+( \\(\\d+\\))?\\.json");
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                .addFlags(FOLDER_ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), "onFolderPicked");
        } catch (RuntimeException e) {
            Log.w(TAG, "Folder picker is not available", e);
            call.reject("This phone has no folder picker.");
        }
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri folder = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || folder == null) {
            call.resolve(new JSObject());
            return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(folder, FOLDER_ACCESS);
        } catch (SecurityException e) {
            Log.w(TAG, "Folder access was not kept", e);
            call.reject("IRIS cannot save in this folder. Please choose another one.");
            return;
        }
        String name = nameOf(folderDocument(folder));
        JSObject answer = new JSObject();
        answer.put("uri", folder.toString());
        answer.put("name", name == null ? "Chosen folder" : name);
        call.resolve(answer);
    }

    @PluginMethod
    public void write(PluginCall call) {
        String folder = call.getString("folder", "");
        String name = call.getString("name", "");
        String data = call.getString("data", "");
        if (!isAutoBackupName(name) || folder.isEmpty() || data.isEmpty()) {
            call.reject("Nothing to back up.");
            return;
        }
        worker.execute(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            Uri file = null;
            try {
                file = DocumentsContract.createDocument(resolver, folderDocument(Uri.parse(folder)), "application/json", name);
                if (file == null) throw new IOException("no file was created");
                byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
                try (OutputStream out = resolver.openOutputStream(file, "w")) {
                    if (out == null) throw new IOException("the file could not be opened");
                    out.write(bytes);
                }
                if (!Arrays.equals(bytes, read(resolver, file))) throw new IOException("the saved file is not complete");
                JSObject answer = new JSObject();
                answer.put("uri", file.toString());
                call.resolve(answer);
            } catch (IOException | RuntimeException e) {
                Log.w(TAG, "Backup could not be saved", e);
                if (file != null) discard(resolver, file);
                call.reject("IRIS could not save the backup in this folder. Check that it still exists and has space, or choose another folder.");
            }
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        Uri file = Uri.parse(call.getString("uri", ""));
        worker.execute(() -> {
            try {
                if (exists(file)) {
                    if (!isAutoBackupName(nameOf(file))) throw new IOException("not an automatic backup");
                    if (!DocumentsContract.deleteDocument(getContext().getContentResolver(), file)) throw new IOException("still there");
                }
                call.resolve();
            } catch (IOException | RuntimeException e) {
                Log.w(TAG, "Old backup could not be deleted", e);
                call.reject("The old backup could not be deleted.");
            }
        });
    }

    private static Uri folderDocument(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    private static byte[] read(ContentResolver resolver, Uri file) throws IOException {
        try (InputStream in = resolver.openInputStream(file)) {
            if (in == null) throw new IOException("the file could not be read back");
            ByteArrayOutputStream copy = new ByteArrayOutputStream();
            byte[] buffer = new byte[65536];
            int count;
            while ((count = in.read(buffer)) != -1) copy.write(buffer, 0, count);
            return copy.toByteArray();
        }
    }

    private static void discard(ContentResolver resolver, Uri file) {
        try {
            DocumentsContract.deleteDocument(resolver, file);
        } catch (FileNotFoundException | RuntimeException e) {
            Log.w(TAG, "Broken backup could not be removed", e);
        }
    }

    private boolean exists(Uri file) throws IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(file)) {
            return in != null;
        } catch (FileNotFoundException | IllegalArgumentException e) {
            return false;
        }
    }

    private String nameOf(Uri document) {
        try (Cursor row = getContext().getContentResolver().query(document,
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            return row != null && row.moveToFirst() ? row.getString(0) : null;
        } catch (RuntimeException e) {
            Log.w(TAG, "Name could not be read", e);
            return null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
        super.handleOnDestroy();
    }
}
