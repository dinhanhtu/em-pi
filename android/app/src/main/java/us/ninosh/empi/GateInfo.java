package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** One question a routine asked (a GateFile of mobile/gates.ts as GET /api/gates lists it), with the web's rules for answering it (web/src/gateLogic.ts). */
final class GateInfo {
    static final class Option {
        final String id;
        final String label;
        final String detail;

        Option(String id, String label, String detail) {
            this.id = id;
            this.label = label;
            this.detail = detail;
        }
    }

    final String id;
    final String routine;
    final String title;
    final String body;
    final List<Option> options = new ArrayList<>();
    final boolean multi;
    final int min;
    final boolean text;
    /** The longest typed answer; 2000 when the gate sets none. */
    final int max;
    final String placeholder;
    final String created;
    final String expires;
    /** "open", "answered", "expired" or "cancelled". */
    final String status;
    /** What an answered gate was answered with: the chosen labels' ids, or the typed text. */
    final String answered;

    private GateInfo(JSONObject o) {
        id = o.optString("id", "");
        routine = o.optString("routine", "");
        title = o.optString("title", "");
        body = o.optString("body", "");
        multi = o.optBoolean("multi", false);
        min = o.optInt("min", 0);
        text = "text".equals(o.optString("input", ""));
        max = o.has("max") && !o.isNull("max") ? o.optInt("max", 2000) : 2000;
        placeholder = o.isNull("placeholder") ? "" : o.optString("placeholder", "");
        created = o.isNull("created") ? null : o.optString("created", null);
        expires = o.isNull("expires") ? null : o.optString("expires", null);
        status = o.optString("status", "open");
        JSONArray opts = o.optJSONArray("options");
        for (int i = 0; opts != null && i < opts.length(); i++) {
            JSONObject opt = opts.optJSONObject(i);
            if (opt != null) options.add(new Option(opt.optString("id", ""), opt.optString("label", ""), opt.isNull("detail") ? "" : opt.optString("detail", "")));
        }
        answered = answeredText(o.optJSONObject("answer"), status);
    }

    /** The gates in the order the server listed them (open first), without any that cannot be answered by id. */
    static List<GateInfo> parse(String json) throws JSONException {
        JSONArray array = new JSONObject(json).optJSONArray("gates");
        List<GateInfo> gates = new ArrayList<>();
        for (int i = 0; array != null && i < array.length(); i++) {
            JSONObject o = array.optJSONObject(i);
            if (o == null) continue;
            GateInfo g = new GateInfo(o);
            if (Answers.validGateId(g.id)) gates.add(g);
        }
        return gates;
    }

    boolean open() {
        return "open".equals(status);
    }

    /** True when the selection satisfies the gate's minimum and, for a single choice, holds at most one known option. */
    boolean selectionValid(Set<String> selected) {
        if (selected.size() < min) return false;
        if (!multi && selected.size() > 1) return false;
        for (String s : selected) if (!hasOption(s)) return false;
        return true;
    }

    private boolean hasOption(String optionId) {
        for (Option o : options) if (o.id.equals(optionId)) return true;
        return false;
    }

    /** Characters typed as the server counts them: code points, after trimming. */
    static int typedLength(String typed) {
        String t = typed.trim();
        return t.codePointCount(0, t.length());
    }

    boolean textValid(String typed) {
        int n = typedLength(typed);
        return n >= min && n <= max;
    }

    /** "at least 3 characters · 12 of 40": the hint under the box. */
    String textHint(String typed) {
        String least = min > 0 ? "at least " + min + " character" + (min == 1 ? "" : "s") + " · " : "";
        return least + typedLength(typed) + " of " + max;
    }

    /** The two-button layout of an approve/deny question. */
    boolean approve() {
        return !multi && options.size() == 2 && "approve".equals(options.get(0).id) && "deny".equals(options.get(1).id);
    }

    /** The one-button layout of a question that only asks for an OK. */
    boolean ack() {
        return !multi && options.size() == 1 && "ok".equals(options.get(0).id);
    }

    /** "expires in 3h 12m", "expired", or null when the gate has no (readable) expiry. */
    String expiresLabel(long now) {
        if (expires == null) return null;
        long at;
        try {
            at = Instant.parse(expires).toEpochMilli();
        } catch (DateTimeParseException e) {
            return null;
        }
        long ms = at - now;
        if (ms <= 0) return "expired";
        long totalMin = (ms + 59_999) / 60_000;
        if (totalMin < 60) return "expires in " + totalMin + "m";
        long h = totalMin / 60;
        long m = totalMin % 60;
        return m == 0 ? "expires in " + h + "h" : "expires in " + h + "h " + m + "m";
    }

    /** "asked 2h ago": how long an open question has waited. */
    String askedLabel(long now) {
        if (created == null) return null;
        try {
            String ago = PaneOrder.timeAgo(Instant.parse(created).toEpochMilli(), now);
            return "asked " + ("now".equals(ago) ? "just now" : ago + " ago");
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** What an answered question shows: the choices, or the start of what was typed. */
    private static String answeredText(JSONObject answer, String status) {
        if (answer == null) return status;
        if (!answer.isNull("text")) {
            String t = answer.optString("text", "");
            return t.length() > 60 ? t.substring(0, 60) + "…" : t;
        }
        JSONArray sel = answer.optJSONArray("selected");
        StringBuilder out = new StringBuilder();
        for (int i = 0; sel != null && i < sel.length(); i++) out.append(i == 0 ? "" : ", ").append(sel.optString(i, ""));
        return out.length() == 0 ? status : out.toString();
    }

    /** The refusals that mean the question is gone say so; anything else passes through. Gone ones stop the buttons. */
    static String refusal(String message) {
        if ("expired".equals(message)) return "This question expired before your answer reached it.";
        if ("not open".equals(message)) return "This question was already answered or withdrawn.";
        return message;
    }

    static boolean gone(String message) {
        return "expired".equals(message) || "not open".equals(message);
    }
}
