package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What the Explorer routes answer (mobile/explorer-routes.ts), read once into plain fields. */
final class ExplorerData {
    private ExplorerData() {}

    static final class Entry {
        final String name;
        final String path;
        final boolean dir;
        final long size;
        final long mtime;
        final boolean symlink;

        Entry(String name, String path, boolean dir, long size, long mtime, boolean symlink) {
            this.name = name;
            this.path = path;
            this.dir = dir;
            this.size = size;
            this.mtime = mtime;
            this.symlink = symlink;
        }

        static Entry of(JSONObject j) {
            return new Entry(j.optString("name"), j.optString("path"), "dir".equals(j.optString("kind")), j.optLong("size"), j.optLong("mtime"), j.optBoolean("symlink"));
        }
    }

    /** One folder's listing. */
    static final class Dir {
        final String root;
        final String rootName;
        final String path;
        final List<Entry> entries = new ArrayList<>();
        final boolean truncated;

        Dir(String json) throws JSONException {
            JSONObject j = new JSONObject(json);
            root = j.optString("root");
            rootName = j.optString("rootName");
            path = j.optString("path");
            truncated = j.optBoolean("truncated");
            JSONArray a = j.optJSONArray("entries");
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject e = a.optJSONObject(i);
                if (e != null) entries.add(Entry.of(e));
            }
        }
    }

    /** One opened file; `text` is empty for a binary one. */
    static final class File {
        final String path;
        final long size;
        final long mtime;
        final boolean binary;
        final String text;
        final boolean truncated;
        final boolean tail;

        File(String json) throws JSONException {
            JSONObject j = new JSONObject(json);
            path = j.optString("path");
            size = j.optLong("size");
            mtime = j.optLong("mtime");
            binary = j.optBoolean("binary");
            text = j.optString("text");
            truncated = j.optBoolean("truncated");
            tail = j.optBoolean("tail");
        }
    }

    /** The shareable address of a file, or null when this machine has no files host or the file is outside its root. */
    static String link(String json) {
        try {
            JSONObject j = new JSONObject(json);
            return j.isNull("url") ? null : j.optString("url", null);
        } catch (JSONException bad) {
            return null;
        }
    }

    /** A hit of find (`dir` set for a folder) or newest (`size` and `mtime` set). */
    static final class Hit {
        final String path;
        final boolean dir;
        final long size;
        final long mtime;

        Hit(String path, boolean dir, long size, long mtime) {
            this.path = path;
            this.dir = dir;
            this.size = size;
            this.mtime = mtime;
        }
    }

    /** The hits under `key` ("matches" for find, "files" for newest). */
    static List<Hit> hits(String json, String key) throws JSONException {
        JSONArray a = new JSONObject(json).optJSONArray(key);
        List<Hit> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (h != null) out.add(new Hit(h.optString("path"), "dir".equals(h.optString("kind")), h.optLong("size"), h.optLong("mtime")));
        }
        return out;
    }

    static boolean truncated(String json) {
        try {
            return new JSONObject(json).optBoolean("truncated");
        } catch (JSONException e) {
            return false;
        }
    }

    /** The paths git reports changed; a failed read only means no marks. */
    static List<String> changed(String json) {
        List<String> out = new ArrayList<>();
        try {
            JSONArray a = new JSONObject(json).optJSONArray("paths");
            for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        } catch (JSONException e) {
            out.clear();
        }
        return out;
    }
}
