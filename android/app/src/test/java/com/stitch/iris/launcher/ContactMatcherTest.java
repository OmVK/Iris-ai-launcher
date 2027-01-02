package com.stitch.iris.launcher;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import com.stitch.iris.launcher.ContactMatcher.Entry;
import com.stitch.iris.launcher.ContactMatcher.Kind;
import com.stitch.iris.launcher.ContactMatcher.Result;
import java.util.Arrays;
import org.junit.Test;

public class ContactMatcherTest {

    private static Entry entry(String id, String name, String number) {
        return new Entry(id, name, number, false, false);
    }

    private static Entry mobile(String id, String name, String number) {
        return new Entry(id, name, number, true, false);
    }

    private static Entry primary(String id, String name, String number) {
        return new Entry(id, name, number, true, true);
    }

    private static Result match(String query, Entry... entries) {
        return ContactMatcher.match(query, Arrays.asList(entries));
    }

    @Test
    public void omNeverMatchesTom() {
        assertEquals(Kind.NONE, match("Om", entry("1", "Tom", "111"), entry("2", "Omar", "222"), entry("3", "Om's wife", "333")).kind);
    }

    @Test
    public void singleFirstNameIsClear() {
        Result r = match("om", entry("1", "Om Sharma", "111"), entry("2", "Tom", "222"));
        assertEquals(Kind.CLEAR, r.kind);
        assertFalse(r.exact);
        assertEquals("Om Sharma", r.name);
        assertEquals("111", r.number);
    }

    @Test
    public void sharedFirstNameIsNotClear() {
        Result r = match("Om", entry("1", "Om Sharma", "111"), entry("2", "Om Patel", "222"));
        assertEquals(Kind.SEVERAL, r.kind);
        assertNull(r.number);
        assertEquals(Arrays.asList("Om Sharma", "Om Patel"), r.names);
        assertEquals("Om Sharma, Om Patel", ContactMatcher.describe(r.names));
    }

    @Test
    public void exactNameWins() {
        Result r = match("Om", entry("1", "Om Sharma", "111"), entry("2", "Om", "222"), entry("3", "Om Patel", "333"));
        assertEquals(Kind.CLEAR, r.kind);
        assertTrue(r.exact);
        assertEquals("Om", r.name);
        assertEquals("222", r.number);
    }

    @Test
    public void ignoresAccentsCaseSpacesAndEmoji() {
        assertEquals("José  García", match("jose garcia", entry("1", "José  García", "111")).name);
        assertEquals("Łukasz", match("lukasz", entry("1", "Łukasz", "111")).name);
        assertTrue(match("  MOM ", entry("1", "Mom \u2764\uFE0F", "111")).exact);
    }

    @Test
    public void keepsIndicVowelSigns() {
        assertEquals(Kind.NONE, match("राम", entry("1", "रमा", "111")).kind);
        assertEquals(Kind.CLEAR, match("राम", entry("1", "राम शर्मा", "111")).kind);
    }

    @Test
    public void noMatch() {
        assertEquals(Kind.NONE, match("Ravi", entry("1", "Om Sharma", "111")).kind);
        assertEquals(Kind.NONE, match("Om Sharma", entry("1", "Om", "111")).kind);
        assertEquals(Kind.NONE, match("  ", entry("1", "Om", "111")).kind);
        assertEquals(Kind.NONE, match("Om").kind);
    }

    @Test
    public void onePersonWithSeveralNumbers() {
        Result unclear = match("Om", entry("1", "Om Sharma", "9876543210"), entry("1", "Om Sharma", "9123456780"));
        assertEquals(Kind.CLEAR, unclear.kind);
        assertEquals("Om Sharma", unclear.name);
        assertNull(unclear.number);

        assertEquals("9876543210", match("Om", entry("1", "Om", "0221234567"), mobile("1", "Om", "9876543210")).number);
        assertEquals("9123456780", match("Om", mobile("1", "Om", "9876543210"), primary("1", "Om", "9123456780")).number);
        assertNull(match("Om", mobile("1", "Om", "9876543210"), mobile("1", "Om", "9123456780")).number);
    }

    @Test
    public void sameNumberWrittenTwiceIsOneNumber() {
        assertEquals("+91 98765 43210", match("Om", entry("1", "Om", "098765 43210"), entry("1", "Om", "+91 98765 43210")).number);
    }

    @Test
    public void twoContactsWithTheSameName() {
        Result different = match("Om", entry("1", "Om", "9876543210"), entry("2", "Om", "9123456780"));
        assertEquals(Kind.SEVERAL, different.kind);
        assertEquals("2 contacts named Om", ContactMatcher.describe(different.names));
        assertEquals(Kind.CLEAR, match("Om", entry("1", "Om", "9876543210"), entry("2", "Om", "+919876543210")).kind);
    }

    @Test
    public void chatTitleMustBeTheSameName() {
        assertTrue(ContactMatcher.sameName("Om Sharma", "om  sharma"));
        assertFalse(ContactMatcher.sameName("Om", "Om Sharma"));
        assertFalse(ContactMatcher.sameName("Om", "Tom"));
        assertFalse(ContactMatcher.sameName("", ""));
    }
}
