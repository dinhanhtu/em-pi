package us.ninosh.empi;

import android.webkit.PermissionRequest;

/** Whether the dashboard may use the microphone: only for audio capture, and only on the server this app is paired with. */
final class MicGrant {
    private MicGrant() {}

    static boolean allowed(String[] resources, String requestUrl, String server) {
        if (resources == null || resources.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])) return false;
        String origin = Origins.of(requestUrl);
        return origin != null && origin.equals(server);
    }
}
