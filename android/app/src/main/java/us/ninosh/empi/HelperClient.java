package us.ninosh.empi;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** One blocking call to the paired Wording helper's {@code /complete}. Run it off the main thread. */
final class HelperClient {
    private static final int TIMEOUT_MS = 60_000; // a slow model, not a dead helper

    private HelperClient() {}

    static String complete(WordingHelper helper, String body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(helper.url + "/complete").openConnection();
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(10_000);
            c.setReadTimeout(TIMEOUT_MS);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("X-Reply-Token", helper.token);
            c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            int status = c.getResponseCode();
            return parse(status, read(status < 400 ? c.getInputStream() : c.getErrorStream()));
        } finally {
            c.disconnect();
        }
    }

    /** The model's text from a helper answer; the helper's own message when it refused. */
    static String parse(int status, String json) throws IOException {
        try {
            JSONObject o = new JSONObject(json);
            if (status >= 400) throw new IOException(o.optString("error", "helper answered " + status));
            String content = o.optString("content").trim();
            if (content.isEmpty()) throw new IOException("the model returned nothing");
            return content;
        } catch (JSONException e) {
            throw new IOException(status >= 400 ? "helper answered " + status : "helper sent something unexpected");
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream src = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = src.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }
}
