package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.List;

/** The pure side of a session page's buttons: who a session can be handed to, where it is open now, and the words each press shows (web Transcript.tsx, ResumeButton, HandoverBar). */
final class SessionActionsLogic {
    private static final String[] NONE = {};

    private SessionActionsLogic() {}

    /** The agents a session of `agent` can continue in (the web's HANDOVER_TO). */
    static String[] handoverTargets(String agent) {
        if ("omp".equals(agent)) return new String[] {"agy"};
        if ("agy".equals(agent)) return new String[] {"omp"};
        if ("claude".equals(agent)) return new String[] {"omp", "agy"};
        return NONE;
    }

    /** The pane this session is open in now, from GET /api/sessions/open; null when it is in none. */
    static String openPane(String json, String id) throws JSONException {
        JSONArray list = new JSONObject(json).optJSONArray("sessions");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) return o.optString("paneId");
        }
        return null;
    }

    /** The same agent already running in this folder: resuming would start a second one beside it. */
    static PaneInfo running(List<PaneInfo> panes, String agent, String project) {
        for (PaneInfo q : panes) {
            String ran = q.agent == null ? "omp" : q.agent;
            if (ran.equals(agent) && q.cwd != null && !q.cwd.isEmpty() && q.project().equals(project)) return q;
        }
        return null;
    }

    /** Resume's three looks: a first press only asks, a second starts it. */
    static String resumeLabel(int step) {
        return step == 0 ? "Resume" : step == 1 ? "Start it?" : "Starting\u2026";
    }

    /** What shows when Resume or a hand-over did not start a pane. */
    static String failure(String message) {
        return "Could not start it: " + (message == null ? "the session did not start" : message);
    }

    /** The note under the header when the same agent already runs in the folder. */
    static String runningNote(String agent) {
        return agent + " is already running in this folder. Tap to open it, or tap Start it? again to start another.";
    }

    /** The header's name until the session says its project. */
    static final String UNNAMED = "Session";

    /** One hand-over chip: `asked` is the agent the person pressed once, `busy` that it is starting. */
    static String handoverLabel(String to, String asked, boolean busy) {
        if (!to.equals(asked)) return "Continue in " + to;
        return busy ? "Starting\u2026" : "Hand over to " + to + "?";
    }
}
