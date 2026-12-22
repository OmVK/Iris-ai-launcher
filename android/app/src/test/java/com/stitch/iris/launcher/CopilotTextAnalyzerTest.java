package com.stitch.iris.launcher;

import org.junit.Test;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import static org.junit.Assert.*;

public class CopilotTextAnalyzerTest {

    @Test
    public void latestPartnerMessageLanguageOverridesEarlierEnglishTurns() {
        List<String> turns = Arrays.asList(
                "[ME]: hey bro u free",
                "[PARTNER]: yeah just finishing up work",
                "[ME]: nice lmk",
                "[PARTNER]: hermano hablamos manana por la tarde?"
        );
        CopilotTextAnalyzer.ChatProfile profile = CopilotTextAnalyzer.analyzeChat(turns, "");
        assertEquals("hermano hablamos manana por la tarde?", profile.latestPartnerTurn);
        assertEquals("Spanish", profile.detectedLanguageLabel);
        assertTrue(profile.meStyleFingerprint.toLowerCase().contains("lowercase"));

        String replyRule = CopilotTextAnalyzer.buildLanguageLockRule("REPLY", false, profile);
        assertTrue(replyRule.contains("Spanish"));
        assertTrue(replyRule.contains("MUST"));
    }

    @Test
    public void nonLatinScriptsAndHinglishAreDetectedAccurately() {
        CopilotTextAnalyzer.ChatProfile hindi = CopilotTextAnalyzer.analyzeChat(
                Collections.singletonList("[PARTNER]: कल शाम को मिलते हैं भाई"),
                ""
        );
        assertEquals("DEVANAGARI", hindi.scriptName);
        assertTrue(hindi.detectedLanguageLabel.contains("Hindi") || hindi.detectedLanguageLabel.contains("Devanagari"));

        CopilotTextAnalyzer.ChatProfile arabic = CopilotTextAnalyzer.analyzeChat(
                Collections.singletonList("[PARTNER]: نلتقي غدا مساء ان شاء الله"),
                ""
        );
        assertEquals("ARABIC", arabic.scriptName);

        CopilotTextAnalyzer.ChatProfile hinglish = CopilotTextAnalyzer.analyzeChat(
                Collections.singletonList("[PARTNER]: bhai aaj shaam ko milte hain kya?"),
                ""
        );
        assertEquals("LATIN", hinglish.scriptName);
        assertTrue(hinglish.detectedLanguageLabel.contains("Hinglish"));
    }

    @Test
    public void detailedFilterOverridesShortHabitAndRaisesMaxTokensAcrossReplyRewriteCompose() {
        CopilotTextAnalyzer.ToneSpec replyDetailed = CopilotTextAnalyzer.buildToneAndLengthDirective("REPLY", "DETAILED");
        assertTrue(replyDetailed.overrideShortHabit);
        assertTrue(replyDetailed.recommendedMaxTokens >= 1400);
        assertTrue(replyDetailed.promptDirective.contains("4 to 6"));
        assertEquals("DETAILED", replyDetailed.badgeLabel);

        CopilotTextAnalyzer.ToneSpec rewriteDetailed = CopilotTextAnalyzer.buildToneAndLengthDirective("REWRITE", "DETAILED");
        assertTrue(rewriteDetailed.overrideShortHabit);
        assertTrue(rewriteDetailed.recommendedMaxTokens >= 1400);
        assertEquals("DETAILED", rewriteDetailed.badgeLabel);

        CopilotTextAnalyzer.ToneSpec composeDetailed = CopilotTextAnalyzer.buildToneAndLengthDirective("COMPOSE:tell him yes", "DETAILED");
        assertTrue(composeDetailed.overrideShortHabit);
        assertTrue(composeDetailed.recommendedMaxTokens >= 1400);
    }

    @Test
    public void wittyFilterProducesPlayfulCleverDirective() {
        CopilotTextAnalyzer.ToneSpec witty = CopilotTextAnalyzer.buildToneAndLengthDirective("REPLY", "WITTY");
        assertEquals("WITTY", witty.badgeLabel);
        assertFalse(witty.overrideShortHabit);
        assertTrue(witty.promptDirective.toLowerCase().contains("wit"));
    }

    @Test
    public void draftRewriteLocksToDraftLanguageWhileTranslateTargetsPartnerLanguage() {
        CopilotTextAnalyzer.ChatProfile profile = CopilotTextAnalyzer.analyzeChat(
                Collections.singletonList("[PARTNER]: bonjour comment ca va aujourd'hui"),
                "I will send the report soon"
        );
        String rewriteRule = CopilotTextAnalyzer.buildLanguageLockRule("REWRITE", true, profile);
        assertTrue(rewriteRule.toLowerCase().contains("draft"));

        String translateDraftRule = CopilotTextAnalyzer.buildLanguageLockRule("TRANSLATE", true, profile);
        assertTrue(translateDraftRule.contains("French"));
    }

    @Test
    public void detectChatReminderRejectsAnyOtpMessageEvenWithTimeMention() {
        long fixedNow = 1797933600000L;
        assertNull(CopilotTextAnalyzer.detectChatReminder(
                "Your HDFC Bank OTP is 482910. Valid until 6:30 PM tomorrow. Do not share.",
                "HDFC Bank",
                fixedNow
        ));
        assertNull(CopilotTextAnalyzer.detectChatReminder(
                "839201 is your verification code for login at 10:15 am",
                "Auth",
                fixedNow
        ));
    }

    @Test
    public void detectChatReminderExtractsTimePillForGenuineScheduleMessage() {
        long fixedNow = 1797933600000L;
        CopilotTextAnalyzer.ReminderCandidate cand = CopilotTextAnalyzer.detectChatReminder(
                "Can you call me at 6:30 pm regarding the deployment?",
                "Alex",
                fixedNow
        );
        assertNotNull(cand);
        assertTrue(cand.chipLabel.startsWith("+ Remind"));
        assertTrue(cand.chipLabel.contains("6:30"));
        assertTrue(cand.isoLocalDateTime.contains("T18:30"));
        assertTrue(cand.taskSummary.contains("Alex"));
    }

    @Test
    public void detectScamSignalsFlagsSuspiciousUrgentPaymentLinks() {
        assertTrue(CopilotTextAnalyzer.detectScamSignals(
                "URGENT: Your bank account KYC is suspended. Verify immediately to avoid block: http://bit.ly/kyc-update",
                Collections.singletonList("http://bit.ly/kyc-update")
        ));
        assertFalse(CopilotTextAnalyzer.detectScamSignals(
                "Hey check out the docs for React 18 when you get a chance",
                Collections.emptyList()
        ));
    }
}
