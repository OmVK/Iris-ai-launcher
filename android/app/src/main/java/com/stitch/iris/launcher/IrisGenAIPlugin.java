package com.stitch.iris.launcher;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.genai.common.DownloadCallback;
import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.common.GenAiException;
import com.google.mlkit.genai.prompt.Candidate;
import com.google.mlkit.genai.prompt.GenerateContentRequest;
import com.google.mlkit.genai.prompt.GenerateContentResponse;
import com.google.mlkit.genai.prompt.Generation;
import com.google.mlkit.genai.prompt.ImagePart;
import com.google.mlkit.genai.prompt.SystemInstruction;
import com.google.mlkit.genai.prompt.TextPart;
import com.google.mlkit.genai.prompt.java.GenerativeModelFutures;

import java.util.List;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "IrisGenAI")
public class IrisGenAIPlugin extends Plugin {

    private static final String TAG = "IrisGenAI";
    private static final String DOWNLOAD_EVENT = "nanoDownload";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private GenerativeModelFutures model;
    private volatile ListenableFuture<GenerateContentResponse> running;
    private volatile boolean downloading = false;
    private volatile long downloadedBytes = 0;
    private volatile long totalBytes = 0;
    private static final int MAX_PHOTO_SIDE = 1024;

    private interface Handler<T> {
        void accept(T value) throws Exception;
    }

    private synchronized GenerativeModelFutures model() {
        if (model == null) {
            model = GenerativeModelFutures.from(Generation.INSTANCE.getClient());
        }
        return model;
    }

    private <T> void whenDone(ListenableFuture<T> future, Handler<T> onSuccess, Handler<Throwable> onError) {
        future.addListener(() -> {
            try {
                onSuccess.accept(future.get());
            } catch (Throwable error) {
                Throwable cause = error instanceof ExecutionException && error.getCause() != null ? error.getCause() : error;
                try {
                    onError.accept(cause);
                } catch (Exception e) {
                    Log.w(TAG, "Could not report a Gemini Nano error", e);
                }
            }
        }, executor);
    }

    private static int errorCode(Throwable error) {
        if (error instanceof GenAiException) return ((GenAiException) error).getErrorCode();
        if (error instanceof CancellationException) return GenAiException.ErrorCode.CANCELLED;
        return GenAiException.ErrorCode.UNKNOWN;
    }

    private void reject(PluginCall call, Throwable error) {
        Log.w(TAG, "Gemini Nano request failed", error);
        int code = errorCode(error);
        call.reject(NanoErrors.message(code), NanoErrors.code(code));
    }

    private JSObject statusResult(String status) {
        JSObject result = new JSObject();
        result.put("status", downloading ? "downloading" : status);
        result.put("downloadedBytes", downloadedBytes);
        result.put("totalBytes", totalBytes);
        return result;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        try {
            whenDone(model().checkStatus(),
                status -> call.resolve(statusResult(NanoErrors.status(status))),
                error -> resolveUnavailable(call, error));
        } catch (Throwable error) {
            resolveUnavailable(call, error);
        }
    }

    private void resolveUnavailable(PluginCall call, Throwable error) {
        Log.w(TAG, "Gemini Nano status check failed", error);
        JSObject result = statusResult("unavailable");
        result.put("error", NanoErrors.message(errorCode(error)));
        call.resolve(result);
    }

    private void notifyDownload(String state, String error) {
        JSObject event = new JSObject();
        event.put("state", state);
        event.put("downloadedBytes", downloadedBytes);
        event.put("totalBytes", totalBytes);
        if (error != null) event.put("error", error);
        notifyListeners(DOWNLOAD_EVENT, event);
    }

    @PluginMethod
    public void download(PluginCall call) {
        synchronized (this) {
            if (downloading) {
                call.resolve(statusResult("downloading"));
                return;
            }
            downloading = true;
            downloadedBytes = 0;
            totalBytes = 0;
        }
        try {
            ListenableFuture<Void> task = model().download(new DownloadCallback() {
                @Override
                public void onDownloadStarted(long bytesToDownload) {
                    totalBytes = bytesToDownload;
                    notifyDownload("progress", null);
                }

                @Override
                public void onDownloadProgress(long totalBytesDownloaded) {
                    downloadedBytes = totalBytesDownloaded;
                    notifyDownload("progress", null);
                }
            });
            whenDone(task, done -> {
                downloading = false;
                notifyDownload("completed", null);
            }, this::downloadFailed);
            call.resolve(statusResult("downloading"));
        } catch (Throwable error) {
            downloadFailed(error);
            reject(call, error);
        }
    }

    private void downloadFailed(Throwable error) {
        Log.w(TAG, "Gemini Nano download failed", error);
        downloading = false;
        int code = errorCode(error);
        notifyDownload("failed", code == GenAiException.ErrorCode.UNKNOWN
            ? "The download failed. Check your internet connection and try again."
            : NanoErrors.message(code));
    }

    @PluginMethod
    public void generateText(PluginCall call) {
        String prompt = call.getString("prompt", "");
        String system = call.getString("systemInstruction", "");
        if (prompt == null || prompt.trim().isEmpty()) {
            call.reject("No prompt provided");
            return;
        }
        try {
            whenDone(model().checkStatus(), status -> {
                if (status != FeatureStatus.AVAILABLE) {
                    call.reject(NanoErrors.message(GenAiException.ErrorCode.NOT_AVAILABLE), "UNAVAILABLE");
                } else if (system == null || system.trim().isEmpty()) {
                    generate(call, prompt, null);
                } else {
                    whenDone(model().isSystemPromptAvailable(),
                        supported -> {
                            if (Boolean.TRUE.equals(supported)) generate(call, prompt, system);
                            else generate(call, system + "\n\n" + prompt, null);
                        },
                        error -> generate(call, system + "\n\n" + prompt, null));
                }
            }, error -> reject(call, error));
        } catch (Throwable error) {
            reject(call, error);
        }
    }

    private static Bitmap decodePhoto(String base64) {
        byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        int longest = Math.max(options.outWidth, options.outHeight);
        options.inSampleSize = NanoErrors.sampleSize(longest, MAX_PHOTO_SIDE);
        options.inJustDecodeBounds = false;
        Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (decoded == null) throw new IllegalArgumentException("Photo could not be decoded");
        int side = Math.max(decoded.getWidth(), decoded.getHeight());
        if (side <= MAX_PHOTO_SIDE) return decoded;
        float scale = MAX_PHOTO_SIDE / (float) side;
        return Bitmap.createScaledBitmap(decoded,
            Math.max(1, Math.round(decoded.getWidth() * scale)), Math.max(1, Math.round(decoded.getHeight() * scale)), true);
    }

    private static GenerateContentRequest.Builder newRequest(String prompt, String system, ImagePart photo) {
        TextPart text = new TextPart(prompt);
        if (system == null) {
            return photo == null ? new GenerateContentRequest.Builder(text) : new GenerateContentRequest.Builder(photo, text);
        }
        SystemInstruction instruction = new SystemInstruction(system);
        return photo == null
            ? new GenerateContentRequest.Builder(instruction, text)
            : new GenerateContentRequest.Builder(instruction, photo, text);
    }

    private void generate(PluginCall call, String prompt, String system) {
        String image = call.getString("image", "");
        ImagePart photo = null;
        if (image != null && !image.isEmpty()) {
            try {
                photo = new ImagePart(decodePhoto(image));
            } catch (IllegalArgumentException | OutOfMemoryError error) {
                Log.w(TAG, "Photo could not be read", error);
                call.reject(NanoErrors.message(GenAiException.ErrorCode.INVALID_INPUT_IMAGE), "FAILED");
                return;
            }
        }
        boolean hasPhoto = photo != null;
        try {
            GenerateContentRequest.Builder builder = newRequest(prompt, system, photo);
            double temperature = call.getDouble("temperature", 0.7);
            builder.setTemperature((float) Math.max(0, Math.min(1, temperature)));
            int maxTokens = call.getInt("maxTokens", 0);
            if (maxTokens > 0) builder.setMaxOutputTokens(maxTokens);

            ListenableFuture<GenerateContentResponse> task = model().generateContent(builder.build());
            running = task;
            whenDone(task, response -> {
                running = null;
                resolveAnswer(call, response);
            }, error -> {
                running = null;
                if (hasPhoto && errorCode(error) == GenAiException.ErrorCode.NOT_SUPPORTED) {
                    call.reject(NanoErrors.PHOTOS_NOT_SUPPORTED, "FAILED");
                } else {
                    reject(call, error);
                }
            });
        } catch (Throwable error) {
            reject(call, error);
        }
    }

    private void resolveAnswer(PluginCall call, GenerateContentResponse response) {
        List<Candidate> candidates = response.getCandidates();
        Candidate answer = candidates.isEmpty() ? null : candidates.get(0);
        String text = answer == null ? "" : answer.getText();
        if (text == null || text.trim().isEmpty()) {
            call.reject(NanoErrors.message(GenAiException.ErrorCode.RESPONSE_GENERATION_ERROR), "FAILED");
            return;
        }
        Integer finish = answer.getFinishReason();
        JSObject result = new JSObject();
        result.put("text", text);
        result.put("truncated", finish != null && finish == Candidate.FinishReason.MAX_TOKENS);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        ListenableFuture<GenerateContentResponse> task = running;
        if (task != null) task.cancel(true);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        ListenableFuture<GenerateContentResponse> task = running;
        if (task != null) task.cancel(true);
        super.handleOnDestroy();
    }
}
