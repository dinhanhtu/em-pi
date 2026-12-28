package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The per-agent totals (GET /api/stats/summary) and the per-routine spend (GET /api/stats/routines) the Stats screen tabulates. */
final class StatsTotals {
    private StatsTotals() {}

    static final class Agent {
        final String source;
        final boolean available;
        final double requests;
        final double tokens;
        /** Null where the agent records no price. */
        final Double cost;
        final boolean hasBefore;
        final Double beforeCost;
        final Double beforeTokens;

        Agent(JSONObject o) {
            source = o.optString("source");
            available = o.optBoolean("available", false);
            requests = o.optDouble("requests", 0);
            tokens = o.optDouble("tokens", 0);
            cost = o.isNull("cost") ? null : o.optDouble("cost", 0);
            JSONObject before = o.isNull("before") ? null : o.optJSONObject("before");
            hasBefore = before != null;
            beforeCost = before == null || before.isNull("cost") ? null : before.optDouble("cost", 0);
            beforeTokens = before == null || before.isNull("tokens") ? null : before.optDouble("tokens", 0);
        }
    }

    static final class Summary {
        final String range;
        final List<Agent> agents = new ArrayList<>();
        /** The Alibaba Token Plan, a slice of omp's row; null when omp has none of it. */
        final Agent alibaba;

        Summary(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            range = o.optString("range");
            JSONArray a = o.optJSONArray("agents");
            for (int i = 0; a != null && i < a.length(); i++) agents.add(new Agent(a.getJSONObject(i)));
            JSONObject al = o.isNull("alibaba") ? null : o.optJSONObject("alibaba");
            alibaba = al == null ? null : new Agent(al);
        }
    }

    static final class Spend {
        final String routine;
        final double requests;
        final double cost;
        final double tokens;

        Spend(JSONObject o) {
            routine = o.optString("routine");
            requests = o.optDouble("requests", 0);
            cost = o.optDouble("cost", 0);
            tokens = o.optDouble("tokens", 0);
        }
    }

    static List<Spend> spends(String json) throws JSONException {
        List<Spend> out = new ArrayList<>();
        JSONArray a = new JSONObject(json).optJSONArray("routines");
        for (int i = 0; a != null && i < a.length(); i++) out.add(new Spend(a.getJSONObject(i)));
        return out;
    }
}
