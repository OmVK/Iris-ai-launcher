package com.stitch.iris.launcher;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class CopilotTextAnalyzer {

    private static final Pattern SPEAKER_PREFIX_PATTERN =
            Pattern.compile("^\\[(ME|PARTNER(?:\\s*\\([^\\]]*\\))?)\\]:?\\s*(.*)$", Pattern.DOTALL);

    private static final Pattern OTP_GUARD_PATTERN = Pattern.compile(
            "(?i)(?:\\b(?:otp|passcode|verification\\s+code|security\\s+code|auth(?:entication)?\\s+code|one[-\\s]?time\\s+password|2fa\\s+code|login\\s+code)\\b"
                    + "|(?:otp|code|pin|verification|passcode|auth)[^0-9]{0,24}\\b\\d{4,8}\\b"
                    + "|\\b\\d{4,8}\\b[^0-9]{0,24}(?:is\\s+your|verification|otp|passcode|do\\s+not\\s+share))"
    );

    private static final Pattern CLOCK_12H_PATTERN =
            Pattern.compile("(?i)\\b(?:at\\s+|by\\s+|around\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b");

    private static final Pattern CLOCK_24H_PATTERN =
            Pattern.compile("(?i)\\b(?:at|by|around)\\s+([01]?\\d|2[0-3]):([0-5]\\d)\\b");

    private static final Pattern SCHEDULE_KEYWORD_PATTERN = Pattern.compile(
            "(?i)\\b(tomorrow|tonight|meeting|call\\s+me|ping\\s+me|remind\\s+me|deadline|submit\\s+by|appointment|schedule|catch\\s+up)\\b"
    );

    private static final Pattern HINGLISH_PATTERN = Pattern.compile(
            "(?i)\\b(bhai|yaar|haan|nahi|kar|karo|karna|accha|achha|theek|kya|abhi|kal|aaj|shaam|milte|hain|kahan|kaise|rahi|raha|bata|batao|suno|chalo|tum|aap|mera|tera|hum)\\b"
    );
    private static final Pattern ARABIZI_PATTERN = Pattern.compile(
            "(?i)\\b(inshallah|habibi|wallah|khalas|shukran|yalla|salam|marhaba|keef|kifak|inchallah|mabrook)\\b"
    );
    private static final Pattern SPANISH_PATTERN = Pattern.compile(
            "(?i)\\b(hola|hermano|hablamos|manana|mañana|tarde|gracias|como|cómo|estas|estás|por|para|bueno|vale|claro|vamos|donde|dónde|cuando|cuándo|amigo|entonces|pero|quiero|puedes)\\b"
    );
    private static final Pattern FRENCH_PATTERN = Pattern.compile(
            "(?i)\\b(bonjour|salut|comment|aujourd'hui|merci|demain|avec|pour|dans|bien|très|tres|mais|alors|vous|nous|peux|faire|soir)\\b"
    );
    private static final Pattern GERMAN_PATTERN = Pattern.compile(
            "(?i)\\b(hallo|danke|morgen|heute|nicht|bitte|alles|können|koennen|später|spaeter|machen|hab|hast|lass|treffen)\\b"
    );
    private static final Pattern PORTUGUESE_PATTERN = Pattern.compile(
            "(?i)\\b(olá|obrigado|obrigada|amanhã|amanha|tudo|você|voce|vamos|então|entao|agora|bom|boa|pode|falar)\\b"
    );
    private static final Pattern TURKISH_PATTERN = Pattern.compile(
            "(?i)\\b(merhaba|selam|nasılsın|nasilsin|teşekkür|tesekkur|yarın|yarin|tamam|evet|hayır|hayir|kardeş|kardes|görüşürüz|gorusuruz)\\b"
    );
    private static final Pattern INDONESIAN_PATTERN = Pattern.compile(
            "(?i)\\b(halo|terima\\s+kasih|besok|tidak|bisa|kapan|dimana|sudah|belum|nanti|ketemu|tolong)\\b"
    );
    private static final Pattern ENGLISH_MARKER_PATTERN = Pattern.compile(
            "(?i)\\b(the|and|you|are|for|that|with|have|this|from|hey|free|just|work|can|will|what|when|where|how|thanks|good|okay|please|about|let|know)\\b"
    );

    private static final Pattern SCAM_URGENCY_OR_LURE_PATTERN = Pattern.compile(
            "(?i)\\b(urgent|immediately|suspended|account\\s+blocked|kyc|verify\\s+your|unusual\\s+activity|unauthorized|claim\\s+your\\s+prize|won\\s+a\\s+prize|lottery|crypto\\s+giveaway|double\\s+your|seed\\s+phrase|recovery\\s+phrase|gift\\s+card|customs\\s+fee|delivery\\s+failed|avoid\\s+suspension|bank\\s+alert)\\b"
    );
    private static final Pattern SUSPICIOUS_URL_HOST_PATTERN = Pattern.compile(
            "(?i)(?:bit\\.ly|tinyurl\\.com|cutt\\.ly|rb\\.gy|shorturl\\.at|is\\.gd|t\\.me/\\+|https?://\\d{1,3}(?:\\.\\d{1,3}){3}|\\.(?:xyz|top|click|loan|work|gq|tk)(?:/|$))"
    );
    private static final Pattern DIRECT_CREDENTIAL_THEFT_PATTERN = Pattern.compile(
            "(?i)(?:share\\s+your\\s+(?:otp|pin|password)|send\\s+(?:me\\s+)?your\\s+(?:otp|seed\\s+phrase|cvv)|enter\\s+your\\s+seed\\s+phrase)"
    );

    public static final class ChatProfile {
        public final String latestPartnerTurn;
        public final String detectedLanguageLabel;
        public final String scriptName;
        public final String meStyleFingerprint;

        public ChatProfile(String latestPartnerTurn, String detectedLanguageLabel, String scriptName, String meStyleFingerprint) {
            this.latestPartnerTurn = latestPartnerTurn != null ? latestPartnerTurn : "";
            this.detectedLanguageLabel = detectedLanguageLabel != null ? detectedLanguageLabel : "Match exact language of latest message";
            this.scriptName = scriptName != null ? scriptName : "LATIN";
            this.meStyleFingerprint = meStyleFingerprint != null ? meStyleFingerprint : "";
        }
    }

    public static final class ToneSpec {
        public final String badgeLabel;
        public final String promptDirective;
        public final boolean overrideShortHabit;
        public final int recommendedMaxTokens;

        public ToneSpec(String badgeLabel, String promptDirective, boolean overrideShortHabit, int recommendedMaxTokens) {
            this.badgeLabel = badgeLabel;
            this.promptDirective = promptDirective;
            this.overrideShortHabit = overrideShortHabit;
            this.recommendedMaxTokens = recommendedMaxTokens;
        }
    }

    public static final class ReminderCandidate {
        public final String chipLabel;
        public final String taskSummary;
        public final String isoLocalDateTime;
        public final String displayTime;

        public ReminderCandidate(String chipLabel, String taskSummary, String isoLocalDateTime, String displayTime) {
            this.chipLabel = chipLabel;
            this.taskSummary = taskSummary;
            this.isoLocalDateTime = isoLocalDateTime;
            this.displayTime = displayTime;
        }

        public String toJsonString() {
            try {
                JSONObject obj = new JSONObject();
                obj.put("text", taskSummary);
                obj.put("rawTime", isoLocalDateTime);
                obj.put("time", displayTime);
                return obj.toString();
            } catch (Exception ignored) {
                String escText = taskSummary.replace("\\", "\\\\").replace("\"", "\\\"");
                return "{\"text\":\"" + escText + "\",\"rawTime\":\"" + isoLocalDateTime + "\",\"time\":\"" + displayTime + "\"}";
            }
        }
    }

    private CopilotTextAnalyzer() {}

    public static ChatProfile analyzeChat(List<String> chronologicalTurns, String draftText) {
        List<String> meMessages = new ArrayList<>();
        String latestPartner = "";
        String latestAny = "";

        if (chronologicalTurns != null) {
            for (String raw : chronologicalTurns) {
                if (raw == null) continue;
                String trimmed = raw.trim();
                if (trimmed.isEmpty()) continue;
                Matcher m = SPEAKER_PREFIX_PATTERN.matcher(trimmed);
                if (m.matches()) {
                    String role = m.group(1) != null ? m.group(1) : "";
                    String body = m.group(2) != null ? m.group(2).trim() : "";
                    if (body.isEmpty()) continue;
                    latestAny = body;
                    if (role.startsWith("ME")) {
                        meMessages.add(body);
                    } else {
                        latestPartner = body;
                    }
                } else {
                    latestAny = trimmed;
                }
            }
        }

        String referenceTurn = !latestPartner.isEmpty() ? latestPartner : latestAny;
        String script = detectUnicodeScript(referenceTurn);
        String langLabel = detectLanguageLabel(referenceTurn, script);
        String meFingerprint = buildMeStyleFingerprint(meMessages);
        return new ChatProfile(referenceTurn, langLabel, script, meFingerprint);
    }

    private static String detectUnicodeScript(String text) {
        if (text == null || text.isEmpty()) return "LATIN";
        int devanagari = 0, arabic = 0, cyrillic = 0, han = 0, hangul = 0, bengali = 0, tamil = 0, telugu = 0, thai = 0, latin = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= '\u0900' && c <= '\u097F') devanagari++;
            else if ((c >= '\u0600' && c <= '\u06FF') || (c >= '\u0750' && c <= '\u077F')) arabic++;
            else if (c >= '\u0400' && c <= '\u04FF') cyrillic++;
            else if (c >= '\u4E00' && c <= '\u9FFF') han++;
            else if (c >= '\uAC00' && c <= '\uD7AF') hangul++;
            else if (c >= '\u0980' && c <= '\u09FF') bengali++;
            else if (c >= '\u0B80' && c <= '\u0BFF') tamil++;
            else if (c >= '\u0C00' && c <= '\u0C7F') telugu++;
            else if (c >= '\u0E00' && c <= '\u0E7F') thai++;
            else if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '\u00C0' && c <= '\u024F')) latin++;
        }
        int maxNonLatin = Math.max(
                Math.max(Math.max(devanagari, arabic), Math.max(cyrillic, han)),
                Math.max(Math.max(hangul, bengali), Math.max(Math.max(tamil, telugu), thai))
        );
        if (maxNonLatin == 0) return "LATIN";
        if (maxNonLatin == devanagari) return "DEVANAGARI";
        if (maxNonLatin == arabic) return "ARABIC";
        if (maxNonLatin == cyrillic) return "CYRILLIC";
        if (maxNonLatin == han) return "HAN";
        if (maxNonLatin == hangul) return "HANGUL";
        if (maxNonLatin == bengali) return "BENGALI";
        if (maxNonLatin == tamil) return "TAMIL";
        if (maxNonLatin == telugu) return "TELUGU";
        if (maxNonLatin == thai) return "THAI";
        return latin > 0 ? "LATIN" : "AUTO";
    }

    private static String detectLanguageLabel(String text, String script) {
        if (text == null || text.trim().isEmpty()) {
            return "Match exact language of latest message";
        }
        switch (script) {
            case "DEVANAGARI": return "Hindi / Devanagari script";
            case "ARABIC": return "Arabic / Persian / Urdu script";
            case "CYRILLIC": return "Cyrillic script (match exact language)";
            case "HAN": return "Chinese / Japanese Kanji (match exact language)";
            case "HANGUL": return "Korean (Hangul)";
            case "BENGALI": return "Bengali";
            case "TAMIL": return "Tamil";
            case "TELUGU": return "Telugu";
            case "THAI": return "Thai";
            default: break;
        }
        if (HINGLISH_PATTERN.matcher(text).find()) return "Hindi/Urdu (Romanized Hinglish)";
        if (ARABIZI_PATTERN.matcher(text).find()) return "Arabic (Romanized Arabizi)";
        if (SPANISH_PATTERN.matcher(text).find()) return "Spanish";
        if (FRENCH_PATTERN.matcher(text).find()) return "French";
        if (GERMAN_PATTERN.matcher(text).find()) return "German";
        if (PORTUGUESE_PATTERN.matcher(text).find()) return "Portuguese";
        if (TURKISH_PATTERN.matcher(text).find()) return "Turkish";
        if (INDONESIAN_PATTERN.matcher(text).find()) return "Indonesian / Malay";
        if (ENGLISH_MARKER_PATTERN.matcher(text).find()) return "English";
        return "Exact same language & romanization as the latest message";
    }

    private static String buildMeStyleFingerprint(List<String> meMessages) {
        if (meMessages == null || meMessages.isEmpty()) return "";
        int totalWords = 0;
        int lowercaseStarts = 0;
        int noTrailingPeriod = 0;
        int valid = 0;
        for (String m : meMessages) {
            String t = m != null ? m.trim() : "";
            if (t.isEmpty()) continue;
            valid++;
            totalWords += t.split("\\s+").length;
            if (Character.isLowerCase(t.charAt(0))) lowercaseStarts++;
            char last = t.charAt(t.length() - 1);
            if (last != '.' && last != '!' && last != '?') noTrailingPeriod++;
        }
        if (valid == 0) return "";
        int avgWords = Math.max(1, totalWords / valid);
        boolean mostlyLower = lowercaseStarts * 2 >= valid;
        boolean skipsPeriods = noTrailingPeriod * 2 >= valid;
        StringBuilder sb = new StringBuilder("[LIVE ME TEXTING FINGERPRINT]: ");
        sb.append(avgWords <= 6 ? "short punchy turns (~" + avgWords + " words)" : "full conversational turns (~" + avgWords + " words)");
        sb.append(mostlyLower ? ", lowercase starts" : ", natural sentence capitalization");
        sb.append(skipsPeriods ? ", no trailing periods" : ", standard punctuation");
        return sb.toString();
    }

    public static ToneSpec buildToneAndLengthDirective(String action, String replyFilter) {
        String filter = replyFilter != null ? replyFilter.trim().toUpperCase(Locale.US) : "AUTO";
        boolean isRewrite = "REWRITE".equalsIgnoreCase(action);
        boolean isCompose = action != null && action.toUpperCase(Locale.US).startsWith("COMPOSE:");
        String noun = isRewrite ? "improved 1st-person rewrites of [ME]'s draft"
                : isCompose ? "ready-to-send 1st-person message drafts for [ME]'s instruction"
                : "ready-to-send 1st-person replies from [ME]";

        switch (filter) {
            case "WITTY":
                return new ToneSpec(
                        "WITTY",
                        "Generate 3 distinct " + noun + " all matching this style: Clever, playful, sharp wit with natural human charm—light humor or banter that fits the exact conversation context without sounding corny, forced, or robotic.",
                        false,
                        850
                );
            case "DETAILED":
                return new ToneSpec(
                        "DETAILED",
                        "LONG-FORM DETAILED MODE (OVERRIDES ANY SHORT-MESSAGE HABIT): Generate 3 substantial, comprehensive, articulate " + noun + ". "
                                + "EACH of the 3 options MUST be 4 to 6 full sentences (~55 to 100 words each), covering context, reasoning, thoughtful detail, and clear next steps while sounding genuinely human. "
                                + "Do NOT compress into 1-2 short lines even if [ME] normally texts briefly. Keep each option as a single JSON string (escape internal line breaks as \\n).",
                        true,
                        1400
                );
            case "POLITE":
            case "PRO":
                return new ToneSpec(
                        "PROFESSIONAL",
                        "Generate 3 distinct " + noun + " all matching this style: Warm, polished, respectful, and professional (1 to 3 clear sentences).",
                        false,
                        850
                );
            case "SHORT":
                return new ToneSpec(
                        "CONCISE",
                        "Generate 3 distinct " + noun + " all matching this style: Ultra-concise, crisp, and direct (1 short sentence, 2 to 10 words).",
                        false,
                        600
                );
            case "CASUAL":
            case "CHILL":
                return new ToneSpec(
                        "FRIENDLY",
                        "Generate 3 distinct " + noun + " all matching this style: Warm, relaxed, friendly, and conversational.",
                        false,
                        800
                );
            case "YES":
                return new ToneSpec(
                        "AGREE",
                        "Generate 3 distinct " + noun + " positively agreeing / confirming YES in a natural human voice.",
                        false,
                        750
                );
            case "NO":
                return new ToneSpec(
                        "DECLINE",
                        "Generate 3 distinct " + noun + " politely declining / saying NO tactfully without awkwardness.",
                        false,
                        750
                );
            case "LATER":
                return new ToneSpec(
                        "DEFER",
                        "Generate 3 distinct " + noun + " letting them know I am tied up right now and will follow up soon.",
                        false,
                        750
                );
            default:
                return new ToneSpec(
                        "AUTO",
                        "Generate 3 distinct " + noun + " covering 3 styles in this exact order: "
                                + "1) Concise & Natural (quick 1-liner matching [ME]'s texting rhythm), "
                                + "2) Warm & Balanced (clear, friendly, natural), "
                                + "3) Complete & Thoughtful (2 to 3 sentences addressing every point in the active topic).",
                        false,
                        900
                );
        }
    }

    public static String buildLanguageLockRule(String action, boolean hasActiveDraft, ChatProfile profile) {
        String lang = (profile != null && !profile.detectedLanguageLabel.isEmpty())
                ? profile.detectedLanguageLabel
                : "Exact same language & script as the latest message";
        String script = (profile != null && !profile.scriptName.isEmpty()) ? profile.scriptName : "LATIN";

        if ("TRANSLATE".equalsIgnoreCase(action)) {
            if (hasActiveDraft) {
                return "DRAFT TRANSLATION MODE: Translate [ME]'s Current Draft directly into [PARTNER]'s active chat language ("
                        + lang + ", script: " + script + ") as 3 natural ready-to-send variations: "
                        + "1) Natural everyday phrasing, 2) Polite/Professional phrasing, 3) Concise phrasing. "
                        + "Return ONLY a valid JSON array of 3 strings written in " + lang + ".";
            }
            return "1) Translate the visible foreign messages/text in the [ACTIVE CURRENT TOPIC] into clear English. "
                    + "2) If it is a chat, also provide 2 natural 1st-person replies written AS [ME] in " + lang + " (with English meaning in parentheses).";
        }

        if ("REWRITE".equalsIgnoreCase(action) && hasActiveDraft) {
            return "DRAFT LANGUAGE LOCK: Keep all 3 rewritten alternatives strictly in the EXACT same language, script, and romanization as [ME]'s Current Draft in the input box—do NOT switch the draft into a different language.";
        }

        return "UNIVERSAL LATEST-MESSAGE LANGUAGE LOCK: Every single option MUST be written 100% in the exact language, script ("
                + script + "), and romanization style of the VERY LAST message in the chat (Detected: " + lang + "). "
                + "If the chat partner switched languages mid-conversation, immediately reply in their NEW latest language (" + lang + ") across ALL tone filters—NEVER revert to English unless the very last message itself is in English.";
    }

    public static ReminderCandidate detectChatReminder(String latestPartnerTurn, String partnerName, long nowEpochMs) {
        if (latestPartnerTurn == null) return null;
        String clean = latestPartnerTurn.trim();
        if (clean.length() < 5) return null;

        if (OTP_GUARD_PATTERN.matcher(clean).find()) {
            return null;
        }

        Matcher m12 = CLOCK_12H_PATTERN.matcher(clean);
        Matcher m24 = CLOCK_24H_PATTERN.matcher(clean);
        boolean hasTomorrow = clean.toLowerCase(Locale.US).contains("tomorrow") || clean.toLowerCase(Locale.US).contains("kal ");

        int hour24 = -1;
        int minute = 0;
        if (m12.find()) {
            int rawH = Integer.parseInt(m12.group(1));
            minute = m12.group(2) != null ? Integer.parseInt(m12.group(2)) : 0;
            String ampm = m12.group(3).toLowerCase(Locale.US);
            if (rawH >= 1 && rawH <= 12 && minute >= 0 && minute < 60) {
                if ("pm".equals(ampm) && rawH < 12) hour24 = rawH + 12;
                else if ("am".equals(ampm) && rawH == 12) hour24 = 0;
                else hour24 = rawH;
            }
        } else if (m24.find()) {
            hour24 = Integer.parseInt(m24.group(1));
            minute = Integer.parseInt(m24.group(2));
        }

        boolean hasScheduleKeyword = SCHEDULE_KEYWORD_PATTERN.matcher(clean).find();
        if (hour24 < 0 && !hasScheduleKeyword) {
            return null;
        }

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowEpochMs);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        String chipLabel;
        if (hour24 >= 0) {
            cal.set(Calendar.HOUR_OF_DAY, hour24);
            cal.set(Calendar.MINUTE, minute);
            if (hasTomorrow || cal.getTimeInMillis() <= nowEpochMs) {
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
            SimpleDateFormat chipFmt = new SimpleDateFormat("h:mm a", Locale.US);
            chipLabel = "+ Remind " + chipFmt.format(cal.getTime());
        } else {
            if (hasTomorrow) {
                cal.add(Calendar.DAY_OF_YEAR, 1);
                cal.set(Calendar.HOUR_OF_DAY, 9);
                cal.set(Calendar.MINUTE, 0);
            } else {
                cal.add(Calendar.HOUR_OF_DAY, 2);
            }
            chipLabel = "+ Save Task";
        }

        Date targetDate = cal.getTime();
        String isoLocal = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).format(targetDate);
        String displayTime = new SimpleDateFormat("yyyy-MM-dd @ HH:mm", Locale.US).format(targetDate);

        String shortMsg = clean.replaceAll("\\s+", " ");
        if (shortMsg.length() > 64) {
            shortMsg = shortMsg.substring(0, 64).trim() + "...";
        }
        String prefix = (partnerName != null && !partnerName.trim().isEmpty())
                ? partnerName.trim() + ": "
                : "";
        return new ReminderCandidate(chipLabel, prefix + shortMsg, isoLocal, displayTime);
    }

    public static boolean detectScamSignals(String fullText, List<String> urls) {
        if (fullText == null || fullText.trim().isEmpty()) return false;
        if (DIRECT_CREDENTIAL_THEFT_PATTERN.matcher(fullText).find()) {
            return true;
        }
        boolean hasUrgencyOrLure = SCAM_URGENCY_OR_LURE_PATTERN.matcher(fullText).find();
        boolean hasAnyUrl = urls != null && !urls.isEmpty();
        if (hasAnyUrl) {
            if (hasUrgencyOrLure) return true;
            for (String u : urls) {
                if (u != null && SUSPICIOUS_URL_HOST_PATTERN.matcher(u).find()) {
                    return true;
                }
            }
        }
        return SUSPICIOUS_URL_HOST_PATTERN.matcher(fullText).find() && hasUrgencyOrLure;
    }
}
