package com.stitch.iris.launcher;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class PingOutputParser {
    private static final Pattern HOST = Pattern.compile("[A-Za-z0-9](?:[A-Za-z0-9._:-]{0,252})|::[A-Fa-f0-9:.]*");
    private static final Pattern REPLY = Pattern.compile("(?:icmp_)?seq=(\\d+).*?time=([0-9.]+) ?ms");

    private PingOutputParser() {}

    static boolean isValidHost(String host) {
        return host != null && HOST.matcher(host).matches();
    }

    static Double[] parse(String output, int count) {
        Double[] samples = new Double[count];
        Matcher matcher = REPLY.matcher(output == null ? "" : output);
        while (matcher.find()) {
            int index = Integer.parseInt(matcher.group(1)) - 1;
            if (index >= 0 && index < count && samples[index] == null) {
                samples[index] = Double.parseDouble(matcher.group(2));
            }
        }
        return samples;
    }
}
