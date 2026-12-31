package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The pure side of the Sessions screen: the list as the server sends it, the filters, the totals line and the day headings (web Sessions.tsx, logic.ts). */
final class SessionsLogic {
    static final String[] AGENTS = {"all", "omp", "agy", "claude", "alibaba"};
    /** Sessions asked for per agent, and how many more each "Load more" adds. */
    static final int STEP = 100;
    private static final int PREVIEW_CLIP = 320;
    private static final String ALIBABA = "alibaba-token-plan";

    private SessionsLogic() {}

    static final class Session {
        final String id;
        final String agent;
        final String project;
        final String cwd;
        final String title;
        final String routine;
        final String provider;
        final long updated;
        final long size;
        final double cost;
        final double tokens;
        /** Titles of its sub-agents at any depth: only what the search reads, since the list is asked without the rows. */
        final List<String> subTitles = new ArrayList<>();

        Session(JSONObject o) {
            id = o.optString("id");
            agent = o.isNull("agent") ? "omp" : o.optString("agent", "omp");
            project = o.optString("project");
            cwd = o.optString("cwd");
            title = o.optString("title");
            routine = o.isNull("routine") ? "" : o.optString("routine");
            provider = o.isNull("provider") ? "" : o.optString("provider");
            updated = o.optLong("updated");
            size = o.optLong("size");
            cost = o.optDouble("cost", 0);
            tokens = o.optDouble("tokens", 0);
            JSONArray subs = o.optJSONArray("subTitles");
            if (subs != null) for (int i = 0; i < subs.length(); i++) subTitles.add(subs.optString(i));
        }
    }

    /** The pane a session is open in now: its id and the tmux address the button names. */
    static final class Open {
        final String paneId;
        final String label;

        Open(String paneId, String label) {
            this.paneId = paneId;
            this.label = label;
        }
    }

    static List<Session> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).getJSONArray("sessions");
        List<Session> out = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) out.add(new Session(rows.getJSONObject(i)));
        return out;
    }

    /** By session id; an empty answer (the read failed, which only costs the "open now" marks) is an empty map. */
    static Map<String, Open> parseOpen(String json) throws JSONException {
        Map<String, Open> out = new HashMap<>();
        if (json == null || json.isEmpty()) return out;
        JSONArray rows = new JSONObject(json).getJSONArray("sessions");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject o = rows.getJSONObject(i);
            out.put(o.optString("id"), new Open(o.optString("paneId"), o.optString("label")));
        }
        return out;
    }

    /** "alibaba" is the omp sessions served by the Alibaba Token Plan, so it overlaps the omp filter. */
    static boolean isAgent(Session s, String agent) {
        if ("all".equals(agent)) return true;
        return "alibaba".equals(agent) ? ALIBABA.equals(s.provider) : s.agent.equals(agent);
    }

    static int count(List<Session> rows, String agent) {
        int n = 0;
        for (Session s : rows) if (isAgent(s, agent)) n++;
        return n;
    }

    static Set<String> routineNames(List<Session> rows) {
        Set<String> out = new LinkedHashSet<>();
        for (Session s : rows) if (!s.routine.isEmpty()) out.add(s.routine);
        return out;
    }

    /** A stored routine pick that no longer names any session must not hide every session. */
    static String validRoutine(String stored, Set<String> names) {
        return !stored.isEmpty() && names.contains(stored) ? stored : "";
    }

    private static List<String> words(String query) {
        List<String> words = new ArrayList<>(Arrays.asList(query.toLowerCase().trim().split("\\s+")));
        words.remove("");
        return words;
    }

    private static boolean hasAll(String text, List<String> words) {
        for (String w : words) if (!text.contains(w)) return false;
        return true;
    }

    /** The sub-agent title that explains a hit the session's own title, project and folder do not: "" when they match alone or no title has a typed word. */
    static String subHit(Session s, String query) {
        List<String> words = words(query);
        if (words.isEmpty() || hasAll((s.title + " " + s.project + " " + s.cwd).toLowerCase(), words)) return "";
        for (String t : s.subTitles) {
            String low = t.toLowerCase();
            for (String w : words) if (low.contains(w)) return t;
        }
        return "";
    }

    /** `routine` empty means any routine; every typed word must be in the title, project, folder or a sub-agent's title. */
    static List<Session> filter(List<Session> rows, String agent, boolean onlyOpen, Map<String, Open> open, boolean onlyRoutine, String routine, String query) {
        List<String> words = words(query);
        List<Session> out = new ArrayList<>();
        for (Session s : rows) {
            if (!isAgent(s, agent) || onlyOpen && !open.containsKey(s.id)) continue;
            if (onlyRoutine && (routine.isEmpty() ? s.routine.isEmpty() : !s.routine.equals(routine))) continue;
            if (hasAll((s.title + " " + s.project + " " + s.cwd + " " + String.join(" ", s.subTitles)).toLowerCase(), words)) out.add(s);
        }
        return out;
    }

    /** True when an agent returned as many sessions as were asked for, so there may be older ones. */
    static boolean capped(List<Session> shown, List<Session> rows, int limit) {
        for (String a : new String[] {"omp", "agy", "claude"}) {
            boolean listed = false;
            for (Session s : shown) listed |= s.agent.equals(a);
            if (listed && count(rows, a) >= limit) return true;
        }
        return false;
    }

    /** "198 sessions · $9857 (agy has no price) · 23.2B tokens incl. cached · latest 100 per agent". */
    static String totals(List<Session> shown, int cappedAt) {
        double cost = 0;
        double tokens = 0;
        boolean agy = false;
        for (Session s : shown) {
            cost += s.cost;
            tokens += s.tokens;
            agy |= s.agent.equals("agy");
        }
        String price = cost == 0 && agy ? "no price (agy has none)" : PaneHeadFormat.money(cost) + (agy ? " (agy has no price)" : "");
        String head = shown.size() + (shown.size() == 1 ? " session" : " sessions");
        return head + " \u00b7 " + price + " \u00b7 " + PaneHeadFormat.compact(tokens) + " tokens incl. cached" + (cappedAt > 0 ? " \u00b7 latest " + cappedAt + " per agent" : "");
    }

    static String sizeLabel(long bytes) {
        if (bytes >= 1048576) return String.format(java.util.Locale.US, "%.1f MB", bytes / 1048576.0);
        return Math.max(1, Math.round(bytes / 1024.0)) + " KB";
    }

    /** The sub-agents in GET /api/sessions/<id>'s answer, nested as sent; empty when the session spawned none. */
    static JSONArray subAgents(String body) throws JSONException {
        JSONArray kids = new JSONObject(body).optJSONArray("children");
        return kids == null ? new JSONArray() : kids;
    }

    /** The last prompt and the last reply in GET /api/sessions/<id>'s newest page, clipped for a card; "" for one that is not there (web SessionPreview). */
    static String[] preview(String body) throws JSONException {
        JSONArray entries = new JSONObject(body).optJSONArray("entries");
        String[] out = {"", ""};
        if (entries == null) return out;
        for (int i = entries.length() - 1; i >= 0 && (out[0].isEmpty() || out[1].isEmpty()); i--) {
            JSONObject e = entries.getJSONObject(i);
            String text = e.optString("text", "").trim();
            if (text.isEmpty()) continue;
            int slot = PaneTxEntry.USER.equals(e.optString("kind")) ? 0 : PaneTxEntry.ASSISTANT.equals(e.optString("kind")) ? 1 : -1;
            if (slot >= 0 && out[slot].isEmpty()) out[slot] = text.length() > PREVIEW_CLIP ? text.substring(0, PREVIEW_CLIP).trim() + "\u2026" : text;
        }
        return out;
    }

    /** What an open fold says when it lists nothing: none at all, or none in the recent days (the older ones sit behind a button); "" otherwise. */
    static String noSubsNote(int listed, int older) {
        if (listed > 0) return "";
        return older > 0 ? "No sub-agents in " + PaneTxSubs.RECENT_DAYS + " days." : "No sub-agents.";
    }

    /** "17h ago · 340 KB · $1.20 · 2.1M tokens". */
    static String sub(Session s, long now) {
        StringBuilder b = new StringBuilder(StatsLogic.agoLabel(s.updated, now)).append(" \u00b7 ").append(sizeLabel(s.size));
        if (s.cost > 0) b.append(" \u00b7 ").append(PaneHeadFormat.money(s.cost));
        if (s.tokens > 0) b.append(" \u00b7 ").append(PaneHeadFormat.compact(s.tokens)).append(" tokens");
        return b.toString();
    }

    /** The heading above each session that starts a new day, by session id; the list is newest first. */
    static Map<String, String> dayHeadings(List<Session> rows, long now) {
        Map<String, String> out = new LinkedHashMap<>();
        String prev = "";
        for (Session s : rows) {
            String heading = AlertsLogic.dayHeading(s.updated, now);
            if (!heading.equals(prev)) out.put(s.id, heading);
            prev = heading;
        }
        return out;
    }
}
