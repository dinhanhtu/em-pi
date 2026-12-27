package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What the message box keeps between launches (the web's packDraft/unpackDraft and pushRecent/unpackRecent). */
final class ComposeHistory {
    private static final long DRAFT_MS = 7 * 86_400_000L;
    private static final int DRAFT_MAX = 20_000;
    static final int RECENT_MAX = 20;

    private ComposeHistory() {}

    /** A half-written message for storing; empty text stores nothing (null). */
    static String packDraft(String text, long now) {
        if (text.trim().isEmpty()) return null;
        try {
            return new JSONObject().put("t", text.length() > DRAFT_MAX ? text.substring(0, DRAFT_MAX) : text).put("at", now).toString();
        } catch (JSONException e) {
            return null;
        }
    }

    /** The text of a stored draft, or "" when there is none, it is damaged, or older than a week (pane ids are reused). */
    static String unpackDraft(String raw, long now) {
        if (raw == null || raw.isEmpty()) return "";
        try {
            JSONObject d = new JSONObject(raw);
            if (!(d.opt("t") instanceof String) || !(d.opt("at") instanceof Number)) return "";
            return now - d.getLong("at") > DRAFT_MS ? "" : d.getString("t");
        } catch (JSONException e) {
            return "";
        }
    }

    /** The messages sent lately, newest first: `text` first, an earlier copy of it dropped. */
    static List<String> pushRecent(List<String> list, String text) {
        String t = text.trim();
        List<String> out = new ArrayList<>(list);
        if (t.isEmpty()) return out;
        out.remove(t);
        out.add(0, t);
        return new ArrayList<>(out.subList(0, Math.min(RECENT_MAX, out.size())));
    }

    static List<String> unpackRecent(String raw) {
        List<String> out = new ArrayList<>();
        if (raw == null) return out;
        try {
            JSONArray a = new JSONArray(raw);
            for (int i = 0; i < a.length() && out.size() < RECENT_MAX; i++) if (a.opt(i) instanceof String) out.add(a.getString(i));
        } catch (JSONException e) {
            out.clear();
        }
        return out;
    }

    static String packRecent(List<String> list) {
        return new JSONArray(list).toString();
    }
}
