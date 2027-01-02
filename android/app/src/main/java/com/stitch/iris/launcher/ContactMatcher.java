package com.stitch.iris.launcher;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public final class ContactMatcher {

    public enum Kind { CLEAR, SEVERAL, NONE }

    public static final class Entry {
        public final String personId;
        public final String name;
        public final String number;
        public final boolean mobile;
        public final boolean primary;

        public Entry(String personId, String name, String number, boolean mobile, boolean primary) {
            this.personId = personId;
            this.name = name;
            this.number = number;
            this.mobile = mobile;
            this.primary = primary;
        }
    }

    public static final class Result {
        public final Kind kind;
        public final boolean exact;
        public final String name;
        public final String number;
        public final List<String> names;

        private Result(Kind kind, boolean exact, String name, String number, List<String> names) {
            this.kind = kind;
            this.exact = exact;
            this.name = name;
            this.number = number;
            this.names = names;
        }
    }

    private static final Result NO_MATCH = new Result(Kind.NONE, false, null, null, Collections.emptyList());

    private ContactMatcher() {}

    public static Result match(String query, List<Entry> entries) {
        List<String> wanted = words(query);
        if (wanted.isEmpty() || entries == null) return NO_MATCH;

        List<Entry> exact = new ArrayList<>();
        List<Entry> partial = new ArrayList<>();
        for (Entry e : entries) {
            if (e == null) continue;
            List<String> have = words(e.name);
            if (have.equals(wanted)) exact.add(e);
            else if (containsInOrder(have, wanted)) partial.add(e);
        }
        boolean isExact = !exact.isEmpty();
        List<List<Entry>> people = groupByPerson(isExact ? exact : partial);
        if (people.isEmpty()) return NO_MATCH;

        List<String> names = new ArrayList<>();
        for (List<Entry> person : people) names.add(person.get(0).name.trim());
        if (people.size() > 1) return new Result(Kind.SEVERAL, isExact, null, null, names);
        return new Result(Kind.CLEAR, isExact, names.get(0), pickNumber(people.get(0)), names);
    }

    public static boolean sameName(String a, String b) {
        List<String> first = words(a);
        return !first.isEmpty() && first.equals(words(b));
    }

    public static String describe(List<String> names) {
        boolean allSame = true;
        for (String n : names) allSame &= sameName(names.get(0), n);
        if (allSame) return names.size() + " contacts named " + names.get(0);
        int shown = Math.min(names.size(), 4);
        String list = String.join(", ", names.subList(0, shown));
        return names.size() > shown ? list + " and " + (names.size() - shown) + " more" : list;
    }

    static List<String> words(String raw) {
        List<String> out = new ArrayList<>();
        if (raw == null) return out;
        String folded = Normalizer.normalize(raw.toLowerCase(Locale.ROOT), Normalizer.Form.NFKD)
                .replaceAll("[\\u0300-\\u036F\\uFE00-\\uFE0F\\p{Cf}'\u2018\u2019`]", "")
                .replace("ß", "ss")
                .replace("æ", "ae")
                .replace("œ", "oe")
                .replace('ø', 'o')
                .replace('ł', 'l')
                .replace('đ', 'd')
                .replace('ı', 'i');
        for (String word : folded.split("[^\\p{L}\\p{N}\\p{M}]+")) {
            if (word.matches(".*[\\p{L}\\p{N}].*")) out.add(word);
        }
        return out;
    }

    private static boolean containsInOrder(List<String> have, List<String> wanted) {
        int next = 0;
        for (String word : have) {
            if (next < wanted.size() && word.equals(wanted.get(next))) next++;
        }
        return next == wanted.size();
    }

    private static List<List<Entry>> groupByPerson(List<Entry> entries) {
        Map<String, List<Entry>> byId = new LinkedHashMap<>();
        for (Entry e : entries) {
            byId.computeIfAbsent(String.valueOf(e.personId), k -> new ArrayList<>()).add(e);
        }
        List<List<Entry>> people = new ArrayList<>();
        for (List<Entry> candidate : byId.values()) {
            List<Entry> known = null;
            for (List<Entry> person : people) {
                if (sameName(person.get(0).name, candidate.get(0).name) && shareNumber(person, candidate)) {
                    known = person;
                    break;
                }
            }
            if (known != null) known.addAll(candidate);
            else people.add(new ArrayList<>(candidate));
        }
        return people;
    }

    private static boolean shareNumber(List<Entry> a, List<Entry> b) {
        for (Entry x : a) {
            for (Entry y : b) {
                if (sameNumber(x.number, y.number)) return true;
            }
        }
        return false;
    }

    private static String pickNumber(List<Entry> person) {
        List<Entry> mobiles = new ArrayList<>();
        List<Entry> primaries = new ArrayList<>();
        for (Entry e : person) {
            if (e.mobile) mobiles.add(e);
            if (e.primary) primaries.add(e);
        }
        String only = onlyNumber(person);
        if (only == null) only = onlyNumber(mobiles);
        if (only == null) only = onlyNumber(primaries);
        return only;
    }

    private static String onlyNumber(List<Entry> entries) {
        String found = null;
        for (Entry e : entries) {
            if (significantDigits(e.number).isEmpty()) continue;
            if (found == null) found = e.number;
            else if (!sameNumber(found, e.number)) return null;
            else if (!found.trim().startsWith("+") && e.number.trim().startsWith("+")) found = e.number;
        }
        return found;
    }

    static boolean sameNumber(String a, String b) {
        String x = significantDigits(a);
        String y = significantDigits(b);
        if (x.isEmpty() || y.isEmpty()) return false;
        if (x.equals(y)) return true;
        String shorter = x.length() < y.length() ? x : y;
        String longer = x.length() < y.length() ? y : x;
        return shorter.length() >= 8 && longer.length() - shorter.length() <= 3 && longer.endsWith(shorter);
    }

    private static String significantDigits(String number) {
        return number == null ? "" : number.replaceAll("[^0-9]", "").replaceFirst("^0+", "");
    }
}
