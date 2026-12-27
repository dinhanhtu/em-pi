package us.ninosh.empi;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * The native screens' way to the paired server: the same origin choice and device cookie the notification buttons use
 * ({@link AnswerReceiver}), so what the screens may do is exactly what the signed-in dashboard may do.
 */
final class NativeApi {
    private static final int TIMEOUT_MS = 15_000;
    private static final int MAX_BODY = 4 * 1024 * 1024;
    /** A probe per address on every 3 s poll would double the traffic; the choice holds until a request fails. */
    private static final long KEEP_MS = 60_000;

    private static volatile String chosen;
    private static volatile long chosenAt;

    /** The server (or the lack of a sign-in) said no: unlike a connection failure, the server was reached. */
    static final class Refusal extends IOException {
        final int status;

        Refusal(String message, int status) {
            super(message);
            this.status = status;
        }
    }

    private NativeApi() {}

    static String get(Context ctx, String path) throws IOException {
        return call(ctx, "GET", path, null);
    }

    static String post(Context ctx, String path, String json) throws IOException {
        return call(ctx, "POST", path, json);
    }

    private static String call(Context ctx, String method, String path, String json) throws IOException {
        String server = Session.server(ctx);
        if (server == null) throw new Refusal("Not paired.", 0);
        String origin = origin(ctx, server);
        String cookie = Session.cookie(ctx, origin);
        if (cookie == null) throw new Refusal("Sign in again", 401);
        HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
        boolean answered = false;
        try {
            c.setRequestMethod(method);
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Accept", "application/json");
            // A login redirect from a tunnel is a refusal, not a page to follow.
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(TIMEOUT_MS);
            c.setReadTimeout(TIMEOUT_MS);
            if (json != null) {
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = c.getResponseCode();
            answered = true;
            if (status >= 200 && status < 300) {
                try (InputStream in = c.getInputStream()) {
                    return read(in);
                }
            }
            try (InputStream err = c.getErrorStream()) {
                throw new Refusal(refusal(status, err == null ? "" : read(err)), status);
            }
        } catch (IOException e) {
            if (!answered) chosen = null; // no answer at all: look for another address next time
            throw e;
        } finally {
            c.disconnect();
        }
    }

    private static String origin(Context ctx, String server) {
        long now = System.currentTimeMillis();
        String at = chosen;
        if (at != null && now - chosenAt < KEEP_MS) return at;
        at = Fallback.choose(Session.addresses(ctx), server, Fallback::reachable);
        chosen = at;
        chosenAt = now;
        return at;
    }

    /** The message to show for a refused request: sign-in wording for 401, else the server's own `error`. */
    static String refusal(int status, String body) {
        if (status == 401) return "Sign in again";
        try {
            String why = new JSONObject(body).optString("error", "");
            if (!why.isEmpty()) return why;
        } catch (JSONException ignored) {
            // an HTML or empty error page: fall through to the status
        }
        return "Server answered " + status;
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        for (int n; (n = in.read(chunk)) > 0; ) {
            if (buf.size() + n > MAX_BODY) throw new IOException("The answer is too large.");
            buf.write(chunk, 0, n);
        }
        return buf.toString("UTF-8");
    }
}
