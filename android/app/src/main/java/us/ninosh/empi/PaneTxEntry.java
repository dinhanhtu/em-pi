package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** One message of a session's transcript as the server sends it (web types/session.ts Entry). */
final class PaneTxEntry {
    static final String USER = "user";
    static final String ASSISTANT = "assistant";
    static final String TOOL = "tool";
    static final String RESULT = "result";
    static final String MARKER = "marker";

    final String id;
    final String ts;
    final String kind;
    final String text;
    final String tool;
    final boolean truncated;
    final List<String> images;
    /** Where its line starts in the session file; -1 when the server did not say, which is not a place to open or pin. */
    final long at;
    /** A file-changing tool call or an omp edit result: "+" lines added, "-" removed, "@" the file or operation. */
    final String diff;

    PaneTxEntry(String id, String ts, String kind, String text, String tool, boolean truncated, List<String> images, long at, String diff) {
        this.id = id;
        this.ts = ts;
        this.kind = kind;
        this.text = text;
        this.tool = tool;
        this.truncated = truncated;
        this.images = images;
        this.at = at;
        this.diff = diff;
    }

    static PaneTxEntry parse(JSONObject o) {
        JSONArray pics = o.optJSONArray("images");
        List<String> images = new ArrayList<>();
        for (int i = 0; pics != null && i < pics.length(); i++) images.add(pics.optString(i));
        return new PaneTxEntry(
            o.optString("id"),
            o.optString("ts"),
            o.optString("kind"),
            o.optString("text"),
            o.isNull("tool") ? null : o.optString("tool"),
            o.optBoolean("truncated"),
            Collections.unmodifiableList(images),
            o.has("at") && !o.isNull("at") ? o.optLong("at", -1) : -1,
            o.isNull("diff") ? null : o.optString("diff"));
    }

    boolean isToolStep() {
        return TOOL.equals(kind) || RESULT.equals(kind);
    }

    boolean isMessage() {
        return USER.equals(kind) || ASSISTANT.equals(kind);
    }

    boolean hasImages() {
        return !images.isEmpty();
    }
}
