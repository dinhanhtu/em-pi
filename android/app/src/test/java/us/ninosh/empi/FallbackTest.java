package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class FallbackTest {
    @Test
    public void acceptsAnHttpsAddressLearnedOverASafeChannel() {
        assertEquals("https://em-pi.ninosh.us", Fallback.accept("http://100.101.2.3:4790", "https://em-pi.ninosh.us/"));
        assertEquals("https://em-pi.ninosh.us", Fallback.accept("https://box.tail1234.ts.net", "https://em-pi.ninosh.us"));
    }

    @Test
    public void neverTakesAnAddressFromAnUnprotectedLan() {
        assertNull(Fallback.accept("http://192.168.1.20:4790", "https://em-pi.ninosh.us"));
        assertNull(Fallback.accept("http://100.200.2.3:4790", "https://em-pi.ninosh.us")); // outside the Tailscale range
    }

    @Test
    public void refusesWhatTheDeviceTokenShouldNotGoTo() {
        assertNull(Fallback.accept("https://a.example", "http://b.example")); // plain http
        assertNull(Fallback.accept("https://a.example", "https://a.example/x")); // the same server
        assertNull(Fallback.accept("https://a.example", "https://user@b.example"));
        assertNull(Fallback.accept("https://a.example", ""));
    }

    @Test
    public void readsOneCookieOutOfTheHeader() {
        assertEquals("abc123", Fallback.cookieValue("x=1; dash_token=abc123; y=2", "dash_token"));
        assertNull(Fallback.cookieValue("x_dash_token=1", "dash_token"));
        assertNull(Fallback.cookieValue(null, "dash_token"));
    }

    @Test
    public void picksTheFallbackOnlyWhenThePairedAddressIsDownAndTheFallbackIsUp() {
        assertEquals("p", Fallback.pick("p", null, o -> false));
        assertEquals("p", Fallback.pick("p", "f", o -> true));
        assertEquals("f", Fallback.pick("p", "f", o -> o.equals("f")));
        assertEquals("p", Fallback.pick("p", "f", o -> false));
    }
}
