package us.ninosh.empi;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLEncoder;
import java.util.regex.Pattern;

/**
 * A pairing link as the dashboard's QR code carries it: {@code https://host/pair?code=...}. Only that shape is
 * accepted, so a QR code of anything else (a web page, another app's login) is never loaded into the app.
 */
final class PairLink {
    private static final Pattern CODE = Pattern.compile("[A-Za-z0-9_-]{8,128}");

    /** The server the link points at: scheme, host and port, no path. */
    final String origin;
    /** The link as scanned. */
    final String url;

    private PairLink(String origin, String url) {
        this.origin = origin;
        this.url = url;
    }

    /** The parsed link, or null when {@code raw} is not a pairing link. */
    static PairLink parse(String raw) {
        if (raw == null) return null;
        String text = raw.trim();
        URI uri;
        try {
            uri = new URI(text);
        } catch (URISyntaxException e) {
            return null;
        }
        String scheme = uri.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        if (uri.getHost() == null || uri.getUserInfo() != null || uri.getFragment() != null) return null;
        if (!"/pair".equals(uri.getPath())) return null;
        String code = null;
        String query = uri.getRawQuery();
        if (query != null) {
            for (String pair : query.split("&")) {
                if (pair.startsWith("code=")) code = pair.substring("code=".length());
            }
        }
        if (code == null || !CODE.matcher(code).matches()) return null;
        String origin = scheme + "://" + uri.getHost() + (uri.getPort() >= 0 ? ":" + uri.getPort() : "");
        return new PairLink(origin, text);
    }

    /** The link with the device's name added, so the dashboard's device list says which phone this is. */
    String withName(String name) {
        try {
            return url + "&name=" + URLEncoder.encode(name, "UTF-8");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e); // UTF-8 is always there
        }
    }
}
