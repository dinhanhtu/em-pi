package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MicGrantTest {
    private static final String SERVER = "https://em-pi.ninosh.us";
    private static final String[] MIC = {"android.webkit.resource.AUDIO_CAPTURE"};

    @Test
    public void thePairedServerMayRecord() {
        assertTrue(MicGrant.allowed(MIC, "https://em-pi.ninosh.us/", SERVER));
    }

    @Test
    public void anotherOriginMayNot() {
        assertFalse(MicGrant.allowed(MIC, "https://em-pi.ninosh.us.evil.example/", SERVER));
        assertFalse(MicGrant.allowed(MIC, "http://em-pi.ninosh.us/", SERVER));
        assertFalse(MicGrant.allowed(MIC, "https://em-pi.ninosh.us/", null));
    }

    @Test
    public void onlyAudioCaptureIsGranted() {
        assertFalse(MicGrant.allowed(new String[] {"android.webkit.resource.VIDEO_CAPTURE"}, "https://em-pi.ninosh.us/", SERVER));
        assertFalse(MicGrant.allowed(new String[] {"android.webkit.resource.AUDIO_CAPTURE", "android.webkit.resource.VIDEO_CAPTURE"}, "https://em-pi.ninosh.us/", SERVER));
        assertFalse(MicGrant.allowed(new String[0], "https://em-pi.ninosh.us/", SERVER));
    }
}
