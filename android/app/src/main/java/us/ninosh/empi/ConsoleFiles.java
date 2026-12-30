package us.ninosh.empi;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** What the Console puts in a command line besides typing: the project's recent files and a file sent from the phone (web consoleLogic.ts and ConsoleView). */
final class ConsoleFiles {
    private static final Pattern BARE = Pattern.compile("^[\\w@%+=:,./~-]+$");

    /** One entry of `GET <base>/recent`: a path relative to the folder, when it changed and how big it is. */
    static final class Recent {
        final String path;
        final long mtime;
        final long size;

        Recent(String path, long mtime, long size) {
            this.path = path;
            this.mtime = mtime;
            this.size = size;
        }
    }

    /** `text` put over the selection, and where the caret goes after it. */
    static final class Edit {
        final String value;
        final int caret;

        Edit(String value, int caret) {
            this.value = value;
            this.caret = caret;
        }
    }

    private ConsoleFiles() {}

    /** A path as one shell word: left bare when that is safe, else single-quoted. */
    static String shellWord(String path) {
        return BARE.matcher(path).matches() ? path : "'" + path.replace("'", "'\\''") + "'";
    }

    /** `text` where the caret is (replacing a selection); `spaced` adds a space either side when it would otherwise run into a word. */
    static Edit insert(String value, int start, int end, String text, boolean spaced) {
        int a = Math.max(0, Math.min(start, end));
        int b = Math.min(value.length(), Math.max(start, end));
        String before = value.substring(0, a);
        String after = value.substring(b);
        String pre = spaced && !before.isEmpty() && !Character.isWhitespace(before.charAt(before.length() - 1)) ? " " : "";
        String post = spaced && !after.isEmpty() && !Character.isWhitespace(after.charAt(0)) ? " " : "";
        return new Edit(before + pre + text + post + after, before.length() + pre.length() + text.length() + post.length());
    }

    /** The files of a `/recent` answer; an entry without a path cannot be put in a command, so it is left out. */
    static List<Recent> parse(String json) throws JSONException {
        JSONArray a = new JSONObject(json).getJSONArray("files");
        List<Recent> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject f = a.getJSONObject(i);
            String path = f.optString("path", "");
            if (!path.isEmpty()) out.add(new Recent(path, f.optLong("mtime"), f.optLong("size")));
        }
        return out;
    }

    static String label(Recent f, long now) {
        return SessionsLogic.sizeLabel(f.size) + " \u00b7 " + PaneOrder.timeAgo(f.mtime, now);
    }

    /** Sends a picked file to the folder's upload route and returns where the server put it; blocks, so call it off the main thread. */
    static String send(Context ctx, String base, Uri uri) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        String name = "file";
        long size = -1;
        try (Cursor c = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
            }
        } catch (RuntimeException ignored) {
            // a provider without those columns: the name stays generic and the size unknown
        }
        if (size > ComposeLimits.MAX_FILE_BYTES) throw new NativeApi.Refusal(name + " is over the 50 MB the server takes.", 0);
        long length = size;
        try {
            String answer = ComposeHttp.upload(ctx, base + "/upload?name=" + URLEncoder.encode(name, "UTF-8"), "application/octet-stream", new ComposeHttp.Body() {
                @Override
                public InputStream open() throws IOException {
                    InputStream in = cr.openInputStream(uri);
                    if (in == null) throw new NativeApi.Refusal("Could not read the file.", 0);
                    return in;
                }

                @Override
                public long length() {
                    return length;
                }
            });
            String path = new JSONObject(answer).optString("path", "");
            if (path.isEmpty()) throw new NativeApi.Refusal("The server's answer was not understood.", 0);
            return path;
        } catch (JSONException e) {
            throw new NativeApi.Refusal("The server's answer was not understood.", 0);
        }
    }
}
