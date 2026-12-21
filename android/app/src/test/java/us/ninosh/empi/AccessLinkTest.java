package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AccessLinkTest {
    @Test
    public void takesABareHostOrAnHttpsAddress() {
        assertEquals("https://em-pi.ninosh.us", AccessLink.parse("em-pi.ninosh.us").origin);
        assertEquals("https://em-pi.ninosh.us", AccessLink.parse("  HTTPS://Em-Pi.Ninosh.us/ \n").origin);
        assertEquals("https://h.example:8443", AccessLink.parse("h.example:8443").origin);
    }

    @Test
    public void refusesPlainHttpPathsAndAnythingElse() {
        assertNull(AccessLink.parse(null));
        assertNull(AccessLink.parse(""));
        assertNull(AccessLink.parse("localhost")); // no dot: not a public address
        assertNull(AccessLink.parse("http://em-pi.ninosh.us"));
        assertNull(AccessLink.parse("https://em-pi.ninosh.us/pair?code=abcdefgh12345678"));
        assertNull(AccessLink.parse("https://user@em-pi.ninosh.us"));
        assertNull(AccessLink.parse("javascript:alert(1)"));
        assertNull(AccessLink.parse("em-pi.ninosh.us evil.example"));
    }

    @Test
    public void buildsTheSignInUrlWithTheDeviceName() {
        AccessLink link = AccessLink.parse("em-pi.ninosh.us");
        assertNotNull(link);
        assertEquals("https://em-pi.ninosh.us/access-login?name=Xiaomi+23127PN0CG", link.url("Xiaomi 23127PN0CG"));
    }

    @Test
    public void recognisesOnlyAccessSubdomains() {
        assertTrue(AccessLink.isAccessHost("lucky-art-9424.cloudflareaccess.com"));
        assertFalse(AccessLink.isAccessHost("cloudflareaccess.com.evil.example"));
        assertFalse(AccessLink.isAccessHost("evil-cloudflareaccess.com"));
        assertFalse(AccessLink.isAccessHost(null));
    }
}
