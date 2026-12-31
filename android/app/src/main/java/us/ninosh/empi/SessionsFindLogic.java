package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Search of what was said in the latest sessions of every agent (web ContentSearch.tsx, `GET /api/search`). */
final class SessionsFindLogic {
    /** The server refuses fewer than 2 or more than 200 characters. */
    static final int MIN = 2;
    static final int MAX = 200;

    private SessionsFindLogic() {}

    static final class Hit {
        final String id;
        final long at;
        final String snippet;

        Hit(JSONObject o) {
            id = o.optString("id");
            at = o.optLong("at");
            snippet = o.optString("snippet");
        }
    }

    static final class Result {
        final String id;
        final String agent;
        final String project;
        final String title;
        final long updated;
        final List<Hit> hits = new ArrayList<>();

        Result(JSONObject o) throws JSONException {
            id = o.getString("id");
            agent = o.optString("agent");
            project = o.optString("project");
            title = o.optString("title");
            updated = o.optLong("updated");
            JSONArray rows = o.optJSONArray("hits");
            for (int i = 0; rows != null && i < rows.length(); i++) hits.add(new Hit(rows.getJSONObject(i)));
        }
    }

    static final class Found {
        final List<Result> results = new ArrayList<>();
        final int searched;
        final int total;
        final boolean partial;

        Found(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            JSONArray rows = o.getJSONArray("results");
            for (int i = 0; i < rows.length(); i++) results.add(new Result(rows.getJSONObject(i)));
            searched = o.optInt("searched");
            total = o.optInt("total");
            partial = o.optBoolean("partial");
        }
    }

    static boolean valid(String text) {
        int n = text.trim().length();
        return n >= MIN && n <= MAX;
    }

    /** `encoded` is the trimmed words already percent-encoded (android.net.Uri stays out of this class so it runs in a plain JVM test); `agent` is "all" for every agent. */
    static String path(String encoded, String agent) {
        String q = "/api/search?q=" + encoded;
        return "all".equals(agent) ? q : q + "&agent=" + agent;
    }

    /** How many sessions had the words and how far back the search looked, and that it did not get through them all. */
    static String note(Found f) {
        int n = f.results.size();
        String hits = n == 0 ? "No session has those words" : n + (n == 1 ? " session" : " sessions") + " with those words";
        String covered = f.partial ? "looked through " + f.searched + " of the latest " + f.total + "; pick one agent to go further" : "looked through the latest " + f.total;
        return hits + " \u00b7 " + covered;
    }

    /** Start and end offsets, pairwise, of each case-blind occurrence of `query` in `text`. */
    static List<int[]> marks(String text, String query) {
        List<int[]> out = new ArrayList<>();
        String q = query.trim().toLowerCase();
        if (q.isEmpty()) return out;
        String lower = text.toLowerCase();
        // lower-casing can change the length of an odd letter; the offsets would then point into the wrong text
        if (lower.length() != text.length()) return out;
        for (int i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, i + q.length())) out.add(new int[] {i, i + q.length()});
        return out;
    }
}
