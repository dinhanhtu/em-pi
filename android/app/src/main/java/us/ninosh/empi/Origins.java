package us.ninosh.empi;

import java.net.URI;
import java.net.URISyntaxException;

/** Where a URL points, as scheme, host and port: what the app compares to the server it is paired with. */
final class Origins {
    private Origins() {}

    /** {@code https://host:port} of an http(s) URL, or null for anything else. */
    static String of(String url) {
        if (url == null) return null;
        URI uri;
        try {
            uri = new URI(url.trim());
        } catch (URISyntaxException e) {
            return null;
        }
        String scheme = uri.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        if (uri.getHost() == null || uri.getUserInfo() != null) return null;
        return scheme + "://" + uri.getHost() + (uri.getPort() >= 0 ? ":" + uri.getPort() : "");
    }
}
