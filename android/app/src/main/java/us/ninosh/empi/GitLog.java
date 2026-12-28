package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/** The History tab's reads (web GitLog.tsx): a page of commits, one commit's files, and a file's diff. */
final class GitLog {
    static final int PAGE = 30;
    private static final long DAY = 86_400_000L;

    private GitLog() {}

    static final class Commit {
        final String hash;
        final String shortHash;
        final String author;
        final String date;
        final List<String> refs = new ArrayList<>();
        final String subject;

        Commit(JSONObject j) {
            hash = j.optString("hash");
            shortHash = j.optString("short");
            author = j.optString("author");
            date = j.optString("date");
            subject = j.optString("subject");
            JSONArray r = j.optJSONArray("refs");
            for (int i = 0; r != null && i < r.length(); i++) refs.add(r.optString(i));
        }
    }

    static final class Page {
        final List<Commit> commits = new ArrayList<>();
        final boolean more;

        Page(String body) throws JSONException {
            JSONObject j = new JSONObject(body);
            JSONArray a = j.getJSONArray("commits");
            for (int i = 0; i < a.length(); i++) commits.add(new Commit(a.getJSONObject(i)));
            more = j.optBoolean("more");
        }
    }

    static final class Changed {
        final String path;
        final String from;
        final String status;

        Changed(JSONObject j) {
            path = j.optString("path");
            from = j.has("from") ? j.optString("from") : null;
            status = j.optString("status");
        }

        String shown() {
            return from == null ? path : from + " \u2192 " + path;
        }
    }

    static final class Detail {
        final String body;
        final List<Changed> files = new ArrayList<>();

        Detail(String json) throws JSONException {
            JSONObject c = new JSONObject(json).getJSONObject("commit");
            body = c.optString("body");
            JSONArray a = c.optJSONArray("files");
            for (int i = 0; a != null && i < a.length(); i++) files.add(new Changed(a.getJSONObject(i)));
        }
    }

    static final class Diff {
        final String text;
        final boolean truncated;

        Diff(String json) throws JSONException {
            JSONObject j = new JSONObject(json);
            text = j.optString("diff");
            truncated = j.optBoolean("truncated");
        }
    }

    /** A page of the current branch's log; `query` matches message or author. */
    static String page(String base, int skip, String query) {
        String q = query.trim();
        return base + "/log?skip=" + skip + "&limit=" + PAGE + (q.isEmpty() ? "" : "&q=" + GitLogic.enc(q));
    }

    static String commit(String base, String hash) {
        return base + "/commit?hash=" + GitLogic.enc(hash);
    }

    static String commitFile(String base, String hash, String path) {
        return commit(base, hash) + "&path=" + GitLogic.enc(path);
    }

    /** "3h ago" for a recent commit, the date for an older one: a history reads in dates, not in "212d". */
    static String age(String iso, long now) {
        try {
            long t = OffsetDateTime.parse(iso).toInstant().toEpochMilli();
            return now - t < 30 * DAY ? StatsLogic.agoLabel(t, now) : iso.substring(0, 10);
        } catch (RuntimeException e) {
            return "";
        }
    }

    /** What an empty page says. */
    static String none(String query) {
        return query.trim().isEmpty() ? "No commits yet." : "No commits match \u201c" + query.trim() + "\u201d.";
    }
}
