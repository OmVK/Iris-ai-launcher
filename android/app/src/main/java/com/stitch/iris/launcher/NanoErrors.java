package com.stitch.iris.launcher;

import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.common.GenAiException.ErrorCode;

final class NanoErrors {

    private NanoErrors() {}

    static final String PHOTOS_NOT_SUPPORTED = "Gemini Nano on this phone cannot read photos. Your photo was not sent anywhere.";

    static int sampleSize(int longestSide, int target) {
        int sample = 1;
        while (longestSide / (sample * 2) >= target) sample *= 2;
        return sample;
    }

    static String status(int status) {
        switch (status) {
            case FeatureStatus.AVAILABLE: return "available";
            case FeatureStatus.DOWNLOADABLE: return "downloadable";
            case FeatureStatus.DOWNLOADING: return "downloading";
            default: return "unavailable";
        }
    }

    static String code(int errorCode) {
        switch (errorCode) {
            case ErrorCode.REQUEST_TOO_LARGE: return "TOO_LARGE";
            case ErrorCode.BUSY: return "BUSY";
            case ErrorCode.CANCELLED: return "CANCELLED";
            default: return "FAILED";
        }
    }

    static String message(int errorCode) {
        switch (errorCode) {
            case ErrorCode.REQUEST_TOO_LARGE:
                return "This text is too long for Gemini Nano.";
            case ErrorCode.BUSY:
                return "Gemini Nano is busy. Try again in a moment.";
            case ErrorCode.CANCELLED:
                return "Gemini Nano was stopped.";
            case ErrorCode.PER_APP_BATTERY_USE_QUOTA_EXCEEDED:
                return "Android's limit for Gemini Nano is used up for now. Try again later.";
            case ErrorCode.BACKGROUND_USE_BLOCKED:
                return "Gemini Nano only works while IRIS is on screen.";
            case ErrorCode.NOT_ENOUGH_DISK_SPACE:
                return "There is not enough free storage for Gemini Nano.";
            case ErrorCode.NEEDS_SYSTEM_UPDATE:
                return "Gemini Nano needs an Android system update.";
            case ErrorCode.AICORE_INCOMPATIBLE:
                return "Update Android AICore in the Play Store to use Gemini Nano.";
            case ErrorCode.NOT_AVAILABLE:
            case ErrorCode.NOT_SUPPORTED:
            case ErrorCode.FEATURE_NOT_FOUND:
                return "Gemini Nano is not available on this phone right now.";
            case ErrorCode.INVALID_INPUT_IMAGE:
                return "Gemini Nano could not read this photo. Try another one.";
            case ErrorCode.RESPONSE_GENERATION_ERROR:
            case ErrorCode.RESPONSE_PROCESSING_ERROR:
                return "Gemini Nano could not answer this. Try different wording.";
            default:
                return "Gemini Nano failed (error " + errorCode + ").";
        }
    }
}
