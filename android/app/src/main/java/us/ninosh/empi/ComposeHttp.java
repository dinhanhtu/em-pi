package us.ninosh.empi;

import android.content.Context;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * The requests {@link NativeApi} does not make: PUT, DELETE and a raw body (an upload, a recording). Same origin choice and device
 * cookie; a refusal is a {@link NativeApi.Refusal} with the server's own words, anything else means it was not reached.
 */
final class ComposeHttp {
    private static final int TIMEOUT_MS = 15_000;
    private static final int UPLOAD_TIMEOUT_MS = 120_000;
    private static final int MAX_ANSWER = 4 * 1024 * 1024;
    private static final long KEEP_MS = 60_000;

    private static volatile String chosen;
    private static volatile long chosenAt;

    /** A body to send: what it holds and how long it is (-1: not known, sent in chunks). */
    interface Body {
        InputStream open() throws IOException;

        long length();
    }

    private ComposeHttp() {}

    static String json(Context ctx, String method, String path, String json) throws IOException {
        byte[] bytes = json == null ? null : json.getBytes(StandardCharsets.UTF_8);
        if (bytes == null) return call(ctx, method, path, null, null, TIMEOUT_MS);
        return call(ctx, method, path, "application/json", new Body() {
            @Override
            public InputStream open() {
                return new ByteArrayInputStream(bytes);
            }

            @Override
            public long length() {
                return bytes.length;
            }
        }, TIMEOUT_MS);
    }

    static String upload(Context ctx, String path, String type, Body body) throws IOException {
        return call(ctx, "POST", path, type, body, UPLOAD_TIMEOUT_MS);
    }

    private static String call(Context ctx, String method, String path, String type, Body body, int timeout) throws IOException {
        String server = Session.server(ctx);
        if (server == null) throw new NativeApi.Refusal("Not paired.", 0);
        String origin = origin(ctx, server);
        String cookie = Session.cookie(ctx, origin);
        if (cookie == null) throw new NativeApi.Refusal("Sign in again", 401);
        HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
        boolean answered = false;
        try {
            c.setRequestMethod(method);
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Accept", "application/json");
            c.setInstanceFollowRedirects(false); // a tunnel's login redirect is a refusal, not a page to follow
            c.setConnectTimeout(TIMEOUT_MS);
            c.setReadTimeout(timeout);
            if (body != null) {
                c.setRequestProperty("Content-Type", type);
                c.setDoOutput(true);
                long length = body.length();
                if (length >= 0) c.setFixedLengthStreamingMode(length);
                else c.setChunkedStreamingMode(0);
                try (InputStream in = body.open(); OutputStream out = c.getOutputStream()) {
                    byte[] chunk = new byte[16 * 1024];
                    for (int n; (n = in.read(chunk)) > 0; ) out.write(chunk, 0, n);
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
                throw new NativeApi.Refusal(NativeApi.refusal(status, err == null ? "" : read(err)), status);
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

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        for (int n; (n = in.read(chunk)) > 0; ) {
            if (buf.size() + n > MAX_ANSWER) throw new IOException("The answer is too large.");
            buf.write(chunk, 0, n);
        }
        return buf.toString("UTF-8");
    }
}
