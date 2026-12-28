package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** One page of a session as GET /api/sessions/<id> answers (web TranscriptBody Page): its header, totals, sub-agents and messages. */
final class PaneTxPage {
    final String project;
    final String title;
    final String agentName;
    /** The agent the session ran in ("omp", "agy" or "claude"); omp when the server does not say. */
    final String agent;
    final String parentId;
    final String parentTitle;
    /** The session's cost and token figures, left as sent: {@link PaneHeadFormat} reads them. */
    final JSONObject totals;
    /** The sub-agents, nested; null when there are none. */
    final JSONArray children;
    final List<PaneTxEntry> entries;
    /** Where the messages older than these end, null when these are the first. */
    final Long cursor;
    /** Reading forward from the start: where the messages after these begin. */
    final Long next;

    private PaneTxPage(JSONObject o, List<PaneTxEntry> entries) {
        project = o.optString("project");
        title = o.optString("title");
        agentName = o.optString("agentName");
        agent = o.optString("agent", "omp");
        JSONObject parent = o.optJSONObject("parent");
        parentId = parent == null ? null : parent.optString("id");
        parentTitle = parent == null ? null : parent.optString("title");
        totals = o.optJSONObject("totals");
        JSONArray kids = o.optJSONArray("children");
        children = kids != null && kids.length() > 0 ? kids : null;
        this.entries = entries;
        cursor = o.isNull("cursor") ? null : o.optLong("cursor");
        next = o.isNull("next") ? null : o.optLong("next");
    }

    static PaneTxPage parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        JSONArray list = o.optJSONArray("entries");
        List<PaneTxEntry> entries = new ArrayList<>();
        for (int i = 0; list != null && i < list.length(); i++) entries.add(PaneTxEntry.parse(list.getJSONObject(i)));
        return new PaneTxPage(o, entries);
    }

    /** The agent a sub-agent was spawned as, for the link back to its parent. */
    String parentLine() {
        return (agentName.isEmpty() ? "Sub-agent" : agentName + " sub-agent") + " of \u00b7 " + parentTitle;
    }
}
