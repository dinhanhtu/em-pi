package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** One pane of GET /api/panes, with the fields the native card shows (web/src/types/pane.ts has the rest). */
final class PaneInfo {
    /** The pane exactly as the server sent it, for the card sections that read fields this class does not name. */
    final JSONObject raw;
    final String id;
    final String target;
    final String name;
    final String cwd;
    /** The agent running in it ("omp", "claude", ...), or null for a plain shell. */
    final String agent;
    /** "attention", "working" or "idle". */
    final String status;
    final String lastPrompt;
    final String sessionTitle;
    final String lastReply;
    final List<String> lastReplyImages;
    final String preview;
    final String provider;
    final long lastChange;
    /** When the current run began, or 0. */
    final long runStart;
    /** When it was pinned, or -1. */
    final long pinnedAt;

    private PaneInfo(JSONObject o) {
        raw = o;
        id = text(o, "paneId");
        target = text(o, "target");
        name = text(o, "name");
        cwd = text(o, "cwd");
        agent = text(o, "agent");
        status = text(o, "status");
        lastPrompt = text(o, "lastPrompt");
        sessionTitle = text(o, "sessionTitle");
        lastReply = text(o, "lastReply");
        List<String> imgs = new ArrayList<>();
        JSONArray imgArr = o.optJSONArray("lastReplyImages");
        if (imgArr != null) {
            for (int i = 0; i < imgArr.length(); i++) {
                String u = imgArr.optString(i, "");
                if (!u.isEmpty()) imgs.add(u);
            }
        }
        lastReplyImages = imgs;
        String shown = text(o, "preview");
        preview = shown == null ? "" : shown;
        JSONObject context = o.optJSONObject("context");
        provider = context == null ? null : text(context, "provider");
        lastChange = o.optLong("lastChange", 0);
        runStart = o.optLong("runStart", 0);
        pinnedAt = o.isNull("pinnedAt") ? -1 : o.optLong("pinnedAt", -1);
    }

    static List<PaneInfo> parse(String json) throws JSONException {
        JSONArray array = new JSONArray(json);
        List<PaneInfo> panes = new ArrayList<>();
        for (int i = 0; i < array.length(); i++) {
            JSONObject o = array.optJSONObject(i);
            if (o == null) continue;
            PaneInfo p = new PaneInfo(o);
            // A pane without a usable id could not be opened or answered; it would only be a dead card.
            if (PaneIds.valid(p.id)) panes.add(p);
        }
        return panes;
    }

    /** A JSON null or a missing key is null (Android's optString turns a JSON null into the text "null"). */
    private static String text(JSONObject o, String key) {
        return o.isNull(key) ? null : o.optString(key, null);
    }

    /** The folder's last path segment, as the web shows it. */
    String project() {
        String[] parts = cwd == null ? new String[0] : cwd.split("/");
        for (int i = parts.length - 1; i >= 0; i--) if (!parts[i].isEmpty()) return parts[i];
        return cwd == null ? "" : cwd;
    }

    /** The name it was given, else its project folder. */
    String title() {
        return name != null && !name.isEmpty() ? name : project();
    }

    /** The last non-empty line of the pane's screen. */
    String lastLine() {
        String[] lines = preview.split("\n");
        for (int i = lines.length - 1; i >= 0; i--) if (!lines[i].trim().isEmpty()) return lines[i].trim();
        return "";
    }

    /** The agents whose permission dialog the server can read and answer (APPROVAL_AGENTS in mobile/approval.ts). */
    boolean canApprove() {
        return "omp".equals(agent) || "claude".equals(agent) || "gemini".equals(agent) || "opencode".equals(agent);
    }

    boolean needsYou() {
        return agent != null && "attention".equals(status);
    }
}
