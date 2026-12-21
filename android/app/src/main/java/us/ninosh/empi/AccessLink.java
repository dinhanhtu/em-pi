package us.ninosh.empi;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLEncoder;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Where to sign in through Cloudflare Access: the server's address as typed ({@code em-pi.ninosh.us} or
 * {@code https://em-pi.ninosh.us}). Only https is taken, since the sign-in hands the device a cookie.
 */
final class AccessLink {
    private static final Pattern HOST = Pattern.compile("[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:[0-9]{1,5})?");

    /** The server: scheme, host and port, no path. */
    final String origin;

    private AccessLink(String origin) {
        this.origin = origin;
    }

    /** The address, or null when {@code raw} is not a bare https host (a path, a query or another scheme is refused). */
    static AccessLink parse(String raw) {
        if (raw == null) return null;
        String text = raw.trim().toLowerCase(Locale.ROOT);
        if (text.startsWith("https://")) text = text.substring("https://".length());
        if (text.endsWith("/")) text = text.substring(0, text.length() - 1);
        if (!HOST.matcher(text).matches()) return null;
        try {
            new URI("https://" + text);
        } catch (URISyntaxException e) {
            return null;
        }
        return new AccessLink("https://" + text);
    }

    /** The sign-in page, with the device's name so the dashboard's device list says which phone this is. */
    String url(String name) {
        try {
            return origin + "/access-login?name=" + URLEncoder.encode(name, "UTF-8");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e); // UTF-8 is always there
        }
    }

    /** True for the host Cloudflare Access sends the person to for the email PIN. */
    static boolean isAccessHost(String host) {
        return host != null && host.toLowerCase(Locale.ROOT).endsWith(".cloudflareaccess.com");
    }
}
