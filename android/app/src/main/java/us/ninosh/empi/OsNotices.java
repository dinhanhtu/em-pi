package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** What the PC's voice agent forwarded from the desktop's notification daemon (GET /api/os-notices, web OsNotices.tsx). */
final class OsNotices {
    static final class Notice {
        final String id;
        final long at;
        final String app;
        final String title;
        final String body;
        final boolean read;

        Notice(JSONObject o) {
            id = o.optString("id");
            at = o.optLong("at");
            app = o.optString("app");
            title = o.optString("title");
            body = o.optString("body");
            read = !o.isNull("readAt");
        }

        /** "Signal · 5m ago": where it came from and how long ago. */
        String source(long now) {
            String t = PaneOrder.timeAgo(at, now);
            String ago = t.equals("now") ? "just now" : t + " ago";
            return app.isEmpty() ? ago : app + " \u00b7 " + ago;
        }
    }

    final List<Notice> unread = new ArrayList<>();
    final List<Notice> read = new ArrayList<>();

    static OsNotices parse(String json) throws JSONException {
        OsNotices out = new OsNotices();
        JSONArray all = new JSONObject(json).optJSONArray("notices");
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null || o.optString("id").isEmpty()) continue;
            Notice n = new Notice(o);
            (n.read ? out.read : out.unread).add(n);
        }
        return out;
    }

    boolean empty() {
        return unread.isEmpty() && read.isEmpty();
    }

    /** A notice another device marked read must not stay ticked here. */
    Set<String> stillUnread(Set<String> picked) {
        Set<String> keep = new java.util.LinkedHashSet<>();
        for (Notice n : unread) if (picked.contains(n.id)) keep.add(n.id);
        return keep;
    }

    static String readBody(Set<String> ids) {
        JSONArray a = new JSONArray();
        for (String id : ids) a.put(id);
        try {
            return new JSONObject().put("ids", a).toString();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }
}
