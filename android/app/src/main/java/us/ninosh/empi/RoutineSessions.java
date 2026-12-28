package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The agent sessions a run's steps started (GET /api/routines/:name/sessions?key=...), as web StepSessions shows them. */
final class RoutineSessions {
    static final class Session {
        String step;
        String status;
        String id;
        String agent;
        String title;
        String needsYou;
        /** The session's context as the pane header words it ("142K of 1M \u00b7 14%"), and how full it is. */
        String context;
        int tone = PaneHeadFormat.OK;

        /** "gap \u00b7 done \u00b7 claude": the agent is named unless it is omp. */
        String line() {
            return step + " \u00b7 " + status + (agent != null && !agent.equals("omp") ? " \u00b7 " + agent : "");
        }

        /** Compact is offered for a context that is past 70% full, but not for agy (its own session manages that). */
        boolean canCompact() {
            return context != null && !"agy".equals(agent) && tone != PaneHeadFormat.OK;
        }
    }

    private RoutineSessions() {}

    static List<Session> parse(String json) throws JSONException {
        List<Session> out = new ArrayList<>();
        JSONArray list = new JSONObject(json).optJSONArray("sessions");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            Session s = new Session();
            s.step = o.optString("step");
            s.status = o.optString("status");
            s.id = o.optString("id");
            s.agent = o.isNull("agent") ? null : o.optString("agent", null);
            s.title = o.optString("title");
            s.needsYou = o.isNull("needsYou") || o.optString("needsYou").isEmpty() ? null : o.optString("needsYou");
            JSONObject c = o.optJSONObject("context");
            if (c != null) {
                s.context = PaneHeadFormat.contextLabel(c);
                Double pct = PaneHeadFormat.contextPercent(c);
                s.tone = pct == null ? PaneHeadFormat.OK : PaneHeadFormat.contextTone(pct);
            }
            if (!s.id.isEmpty()) out.add(s);
        }
        return out;
    }
}
