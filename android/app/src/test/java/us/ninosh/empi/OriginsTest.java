package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class OriginsTest {
    @Test
    public void givesSchemeHostAndPort() {
        assertEquals("https://em-pi.ninosh.us", Origins.of("https://em-pi.ninosh.us/api/sessions/x?export=md&download=1"));
        assertEquals("http://100.64.0.7:4790", Origins.of(" http://100.64.0.7:4790/ "));
    }

    @Test
    public void aLookalikeHostIsAnotherOrigin() {
        assertEquals("https://em-pi.ninosh.us.evil.example", Origins.of("https://em-pi.ninosh.us.evil.example/x"));
        assertNull(Origins.of("https://em-pi.ninosh.us@evil.example/x")); // user info is how a lookalike hides the real host
    }

    @Test
    public void nothingButHttpIsAnOrigin() {
        assertNull(Origins.of(null));
        assertNull(Origins.of("blob:https://em-pi.ninosh.us/1234"));
        assertNull(Origins.of("data:text/plain,hi"));
        assertNull(Origins.of("file:///sdcard/x"));
        assertNull(Origins.of("javascript:alert(1)"));
        assertNull(Origins.of("https://user@em-pi.ninosh.us/x"));
        assertNull(Origins.of("not a url"));
    }
}
