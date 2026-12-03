package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class PairLinkTest {
    @Test
    public void acceptsTheDashboardsPairingLink() {
        PairLink link = PairLink.parse("https://em-pi.ninosh.us/pair?code=GT96TMymFQkrnvN-JQjxIg");
        assertNotNull(link);
        assertEquals("https://em-pi.ninosh.us", link.origin);
    }

    @Test
    public void keepsThePortAndAllowsPlainHttp() {
        PairLink link = PairLink.parse("  http://100.64.0.7:4790/pair?code=abcdefgh12345678\n");
        assertNotNull(link);
        assertEquals("http://100.64.0.7:4790", link.origin);
        assertEquals("http://100.64.0.7:4790/pair?code=abcdefgh12345678", link.url);
    }

    @Test
    public void findsTheCodeAmongOtherParameters() {
        assertNotNull(PairLink.parse("https://h.example/pair?x=1&code=abcdefgh12345678&y=2"));
    }

    @Test
    public void refusesAnythingElse() {
        assertNull(PairLink.parse(null));
        assertNull(PairLink.parse(""));
        assertNull(PairLink.parse("hello"));
        assertNull(PairLink.parse("https://h.example/")); // not the pairing path
        assertNull(PairLink.parse("https://h.example/login?token=abcdefgh12345678"));
        assertNull(PairLink.parse("https://h.example/pair")); // no code
        assertNull(PairLink.parse("https://h.example/pair?code=short")); // not a code this server makes
        assertNull(PairLink.parse("https://h.example/pair?code=abcdefgh1234%0A5678"));
        assertNull(PairLink.parse("javascript:alert(1)//pair?code=abcdefgh12345678"));
        assertNull(PairLink.parse("intent://h.example/pair?code=abcdefgh12345678"));
        assertNull(PairLink.parse("https://user:pw@h.example/pair?code=abcdefgh12345678")); // credentials in the host part
        assertNull(PairLink.parse("https://h.example/pair?code=abcdefgh12345678#frag"));
        assertNull(PairLink.parse("https://h.example/pair/../x?code=abcdefgh12345678"));
    }

    @Test
    public void addsTheDeviceNameEscaped() {
        PairLink link = PairLink.parse("https://h.example/pair?code=abcdefgh12345678");
        assertEquals("https://h.example/pair?code=abcdefgh12345678&name=Pixel+7+%26+co", link.withName("Pixel 7 & co"));
    }
}
