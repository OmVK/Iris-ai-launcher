package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class TtsVoiceGenderTest {
    @Test
    public void femaleProfilesAreNotTreatedAsMale() {
        assertEquals(TtsVoiceGender.FEMALE, TtsVoiceGender.ofTimbre("natural_female"));
        assertEquals(TtsVoiceGender.FEMALE, TtsVoiceGender.ofTimbre("british_female"));
        assertEquals(TtsVoiceGender.MALE, TtsVoiceGender.ofTimbre("british_male"));
        assertEquals(TtsVoiceGender.MALE, TtsVoiceGender.ofTimbre("narrator"));
    }

    @Test
    public void voiceNamesAreReadByWholeWord() {
        assertEquals(TtsVoiceGender.FEMALE, TtsVoiceGender.ofVoiceName("en-us-x-sfg#female_1-local"));
        assertEquals(TtsVoiceGender.MALE, TtsVoiceGender.ofVoiceName("en-us-x-sfb#male_2-local"));
        assertEquals(TtsVoiceGender.MALE, TtsVoiceGender.ofVoiceName("en-gb-x-rjs-local"));
        assertEquals(TtsVoiceGender.UNKNOWN, TtsVoiceGender.ofVoiceName("en-us-default"));
    }
}
