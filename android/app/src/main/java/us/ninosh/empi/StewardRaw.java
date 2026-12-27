package us.ninosh.empi;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/**
 * The steward box's two requests with a raw body, which {@link NativeApi} (JSON only) does not make: a recording to
 * /api/stt and a picked file to /api/upload/*, the same as web/src/attachUpload.ts and ui/MicButton.tsx send them.
 */
final class StewardRaw {
    private static final int MAX_UPLOAD = 25 * 1024 * 1024;

    /** A file that went up: the path an agent reads it at and the name to show. */
    static final class Uploaded {
        final String path;
        final String name;

        Uploaded(String path, String name) {
            this.path = path;
            this.name = name;
        }
    }

    private StewardRaw() {}

    /** Posts `body` and returns the JSON answer; a refusal carries the server's own words. */
    static JSONObject post(Context ctx, String path, String type, byte[] body) throws IOException {
        String server = Session.server(ctx);
        if (server == null) throw new NativeApi.Refusal("Not paired.", 0);
        String origin = Fallback.choose(Session.addresses(ctx), server, Fallback::reachable);
        String cookie = Session.cookie(ctx, origin);
        if (cookie == null) throw new NativeApi.Refusal("Sign in again", 401);
        HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
        try {
            c.setRequestMethod("POST");
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Content-Type", type);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15_000);
            c.setReadTimeout(120_000);
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(body.length);
            c.getOutputStream().write(body);
            int status = c.getResponseCode();
            boolean ok = status >= 200 && status < 300;
            try (InputStream in = ok ? c.getInputStream() : c.getErrorStream()) {
                String text = in == null ? "" : read(in);
                if (!ok) throw new NativeApi.Refusal(NativeApi.refusal(status, text), status);
                return new JSONObject(text);
            }
        } catch (JSONException e) {
            throw new NativeApi.Refusal("The server's answer was not understood.", 0);
        } finally {
            c.disconnect();
        }
    }

    /** What a recording says, or the reason it could not be made out. */
    static String transcribe(Context ctx, String engine, byte[] clip) throws IOException {
        JSONObject j = post(ctx, "/api/stt?engine=" + engine, "audio/mp4", clip);
        String text = j.optString("text", "");
        if (j.optBoolean("ok") && !text.isEmpty()) return text;
        throw new NativeApi.Refusal(j.optString("error", "Could not make out any words."), 0);
    }

    /** Uploads one picked file or picture; blocks, so call it off the main thread. */
    static Uploaded upload(Context ctx, Uri uri) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        String name = "file";
        try (Cursor c = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) name = c.getString(0);
        } catch (RuntimeException ignored) {
            // a provider without a name: the file keeps a generic one
        }
        String type = cr.getType(uri);
        boolean image = type != null && type.startsWith("image/");
        byte[] bytes;
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new NativeApi.Refusal("Could not read the file.", 0);
            bytes = read(in, MAX_UPLOAD);
        }
        String path = image ? "/api/upload/image" : "/api/upload/file?name=" + URLEncoder.encode(name, "UTF-8");
        String stored = post(ctx, path, image ? type : "application/octet-stream", bytes).optString("path", "");
        if (stored.isEmpty()) throw new NativeApi.Refusal("The server's answer was not understood.", 0);
        return new Uploaded(stored, name);
    }

    private static String read(InputStream in) throws IOException {
        return new String(read(in, 4 * 1024 * 1024), "UTF-8");
    }

    private static byte[] read(InputStream in, int max) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        for (int n; (n = in.read(chunk)) > 0; ) {
            if (buf.size() + n > max) throw new NativeApi.Refusal("That is too large to send.", 0);
            buf.write(chunk, 0, n);
        }
        return buf.toByteArray();
    }
}
