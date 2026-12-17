package us.ninosh.empi;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.WebView;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Wording assistant (inline wording checks, Reply, local style learning) inside the dashboard page. The page
 * script ships in the APK; the only thing it needs from outside is a Reply helper: an https address on the tailnet
 * and its token, which arrive as {@code wording-helper://setup?url=...&token=...} (the QR code from the Wording
 * repo's {@code npm run helper:link}) and are saved only after the user confirms the host.
 */
final class WordingHelper {
    static final String SCHEME = "wording-helper";
    private static final String ASSET = "wording.webview.js";
    private static final String KEY_URL = "wording_url";
    private static final String KEY_TOKEN = "wording_token";
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9._~-]{16,200}");
    private static String bundle; // the script, read from the APK once

    /** Origin of the helper: {@code https://host.tailnet.ts.net[:port]}. */
    final String url;
    final String token;

    private WordingHelper(String url, String token) {
        this.url = url;
        this.token = token;
    }

    /** The helper a link names, or null. Only https on a {@code .ts.net} host is accepted, so a link cannot send the page's text and token elsewhere. */
    static WordingHelper parse(String raw) {
        if (raw == null) return null;
        URI link;
        try {
            link = new URI(raw.trim());
        } catch (URISyntaxException e) {
            return null;
        }
        if (!SCHEME.equals(link.getScheme()) || !"setup".equals(link.getHost()) || link.getRawQuery() == null) return null;
        String url = null;
        String token = null;
        try {
            for (String pair : link.getRawQuery().split("&")) {
                if (pair.startsWith("url=")) url = URLDecoder.decode(pair.substring(4), "UTF-8");
                if (pair.startsWith("token=")) token = URLDecoder.decode(pair.substring(6), "UTF-8");
            }
        } catch (java.io.UnsupportedEncodingException | IllegalArgumentException e) {
            return null;
        }
        String origin = Origins.of(url);
        if (origin == null || !origin.startsWith("https://")) return null;
        String host = URI.create(origin).getHost();
        if (!host.endsWith(".ts.net") || token == null || !TOKEN.matcher(token).matches()) return null;
        return new WordingHelper(origin, token);
    }

    /** The saved helper, or null before the first pairing. */
    static WordingHelper saved(SharedPreferences prefs) {
        String url = prefs.getString(KEY_URL, null);
        String token = prefs.getString(KEY_TOKEN, null);
        return url == null || token == null ? null : new WordingHelper(url, token);
    }

    /** Asks before keeping a helper: the host is what the user can check against their own machine. */
    void confirm(Context context, SharedPreferences prefs, Runnable saved) {
        new AlertDialog.Builder(context)
                .setTitle(R.string.wording_title)
                .setMessage(context.getString(R.string.wording_confirm, url.substring("https://".length())))
                .setPositiveButton(R.string.wording_use, (d, w) -> {
                    prefs.edit().putString(KEY_URL, url).putString(KEY_TOKEN, token).apply();
                    saved.run();
                })
                .setNegativeButton(android.R.string.cancel, null)
                .show();
    }

    /** The page script: this helper's settings, then the bundle, run once per page load. */
    String script(String bundle) throws JSONException {
        JSONObject config = new JSONObject()
                .put("enabled", true)
                .put("completeViaHelper", true)
                .put("replyHelperMode", true)
                .put("replyHelperUrl", url)
                .put("replyHelperToken", token);
        return "if (!globalThis.__wordingInjected) { globalThis.__wordingInjected = true;"
                + " globalThis.__WORDING_CONFIG__ = " + config + ";\n" + bundle + "\n}";
    }

    /** Runs the assistant in {@code web}. Call only for a page on the paired server. */
    void inject(Context context, WebView web) {
        try {
            web.evaluateJavascript(script(bundle(context)), null);
        } catch (IOException | JSONException e) {
            android.util.Log.w("WordingHelper", "not injected: " + e);
        }
    }

    private static synchronized String bundle(Context context) throws IOException {
        if (bundle != null) return bundle;
        try (InputStream in = context.getAssets().open(ASSET)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            bundle = out.toString(StandardCharsets.UTF_8.name());
        }
        return bundle;
    }
}
