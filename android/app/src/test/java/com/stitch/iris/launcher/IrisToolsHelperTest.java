package com.stitch.iris.launcher;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.HashSet;
import org.junit.Test;

public class IrisToolsHelperTest {
    @Test
    public void readsPingRepliesAndLostPackets() {
        String output = "PING 192.168.1.1 (192.168.1.1) 56(84) bytes of data.\n"
                + "64 bytes from 192.168.1.1: icmp_seq=1 ttl=64 time=3.42 ms\n"
                + "64 bytes from 192.168.1.1: icmp_seq=3 ttl=64 time=12 ms\n";
        assertArrayEquals(new Double[] { 3.42, null, 12.0, null }, PingOutputParser.parse(output, 4));
        assertArrayEquals(new Double[] { null, null }, PingOutputParser.parse("ping: unknown host", 2));
    }

    @Test
    public void refusesHostsThatCouldBeOptions() {
        assertTrue(PingOutputParser.isValidHost("google.com"));
        assertTrue(PingOutputParser.isValidHost("2606:4700::1111"));
        assertTrue(PingOutputParser.isValidHost("::1"));
        assertFalse(PingOutputParser.isValidHost("-f"));
        assertFalse(PingOutputParser.isValidHost("a b"));
        assertFalse(PingOutputParser.isValidHost("a;reboot"));
        assertFalse(PingOutputParser.isValidHost(""));
    }

    @Test
    public void readsPackagesFromEnabledServices() {
        assertEquals(new HashSet<>(Arrays.asList("com.a", "com.b")),
                SpecialAccessReader.packagesOf("com.a/.Service:com.b/com.b.Listener:broken"));
        assertTrue(SpecialAccessReader.packagesOf(null).isEmpty());
    }
}
