package us.ninosh.empi;

import org.json.JSONObject;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What the router's proposal card shows and what a Confirm means in terms of the routes that already exist: web/src/routerLogic.ts. */
final class StewardRouteLogic {
    private static final Pattern CALL = Pattern.compile("^(POST|GET) (/\\S*)$");
    private static final Pattern PARAM = Pattern.compile(":(\\w+)");

    /** `POST /api/router`: a decision the 135 M model proposed, or why there is none. */
    static final class Proposal {
        /** "proposed", "none" or "off". */
        final String state;
        final String reason;
        final JSONObject decision;
        final String label;
        final String id;
        final String execPane;
        /** "safe" or "confirm". */
        final String danger;

        Proposal(JSONObject j) {
            state = j.optString("state", "none");
            reason = j.isNull("reason") ? null : j.optString("reason");
            decision = j.optJSONObject("decision");
            label = j.isNull("label") ? null : j.optString("label");
            id = j.optString("id", "");
            execPane = j.isNull("execPane") ? null : j.optString("execPane");
            danger = j.optString("danger", "safe");
        }
    }

    /** The request a Confirm runs. `kind` is send, open, doc or call. */
    static final class Exec {
        final String kind;
        final String url;
        final String method;
        final JSONObject body;
        final String pane;
        final String doc;

        Exec(String kind, String method, String url, JSONObject body, String pane, String doc) {
            this.kind = kind;
            this.method = method;
            this.url = url;
            this.body = body;
            this.pane = pane;
            this.doc = doc;
        }
    }

    private StewardRouteLogic() {}

    /** The one-line health readout of the steward settings, from `GET /api/router/status`. */
    static String healthLine(JSONObject s) {
        if (s.optBoolean("up")) return "router up \u00b7 p50 " + (s.isNull("p50Ms") ? "\u2014" : String.valueOf(s.optInt("p50Ms"))) + " ms \u00b7 " + s.optInt("rows") + " decisions collected";
        return "router down (" + (s.isNull("lastError") ? "not probed" : s.optString("lastError")) + ")";
    }

    static String reasonLine(Proposal p) {
        if ("none".equals(p.state)) return "The router had no proposal. Ask or send as usual.";
        String r = p.reason == null ? "error" : p.reason;
        switch (r) {
            case "down": return "The router is off right now.";
            case "busy": return "Already routing a message.";
            case "timeout": return "The model took too long. Send it yourself.";
            case "reject": return "The answer named nothing that exists. Send it yourself.";
            default: return "The router hit an error. Send it yourself.";
        }
    }

    /** The first `skip` words were addressing, not instruction; the agent receives what is left. */
    static String dropWords(String text, int skip) {
        String trimmed = text.trim();
        String[] words = trimmed.split("\\s+");
        if (skip > 0 && words.length > skip) {
            StringBuilder out = new StringBuilder();
            for (int i = skip; i < words.length; i++) out.append(i > skip ? " " : "").append(words[i]);
            return out.toString();
        }
        return trimmed;
    }

    /** "POST /api/panes/:id/answer" -> {method, path}; null when it is neither. */
    static String[] callTarget(String tool) {
        Matcher m = CALL.matcher(tool);
        return m.matches() ? new String[] {m.group(1), m.group(2)} : null;
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e); // UTF-8 is always there
        }
    }

    /** The request a Confirm runs, through routes that already exist; null when the decision cannot be carried out. */
    static Exec execRequest(Proposal p, String text) throws org.json.JSONException {
        JSONObject d = p.decision;
        if (d == null) return null;
        switch (d.optString("do")) {
            case "forward":
                return new Exec("send", "POST", "/api/panes/" + enc(d.optString("pane")) + "/send", new JSONObject().put("text", dropWords(text, d.optInt("skip", 0))), null, null);
            case "start":
                return new Exec("open", "POST", "/api/projects/open", new JSONObject().put("name", d.optString("project")).put("agent", d.optString("agent")), null, null);
            case "show":
                return p.execPane == null ? null : new Exec("doc", "GET", "/api/panes/" + enc(p.execPane) + "/git/doc?path=" + enc(d.optString("doc")), null, p.execPane, d.optString("doc"));
            case "call": {
                String[] t = callTarget(d.optString("tool"));
                if (t == null) return null;
                JSONObject args = d.optJSONObject("args") == null ? new JSONObject() : d.optJSONObject("args");
                Matcher m = PARAM.matcher(t[1]);
                StringBuffer path = new StringBuffer(); // Matcher.appendReplacement takes a StringBuilder only from API 34
                while (m.find()) m.appendReplacement(path, Matcher.quoteReplacement(enc(args.optString(m.group(1), ""))));
                m.appendTail(path);
                JSONObject rest = new JSONObject();
                for (Iterator<String> it = args.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (!t[1].contains(":" + k)) rest.put(k, args.get(k));
                }
                return new Exec("call", t[0], path.toString(), rest.length() > 0 ? rest : null, null, null);
            }
            default:
                return null;
        }
    }

    /** A proposal whose pane vanished must type nothing: the caller passes the live pane ids it now sees. */
    static String refusalFor(Proposal p, List<String> live) {
        JSONObject d = p.decision;
        if (d == null) return null;
        if ("forward".equals(d.optString("do")) && !live.contains(d.optString("pane"))) return "That pane is gone. Nothing was sent.";
        if ("show".equals(d.optString("do")) && (p.execPane == null || !live.contains(p.execPane))) return "The project that held that doc is gone. Nothing was opened.";
        return null;
    }

    /** The card for a danger "confirm" call lists the exact method, route and every value. */
    static List<String> displayArgs(Proposal p) {
        List<String> out = new ArrayList<>();
        JSONObject d = p.decision;
        if (d == null || !"call".equals(d.optString("do"))) {
            if (p.label != null) out.add(p.label);
            return out;
        }
        String[] t = callTarget(d.optString("tool"));
        out.add(t == null ? "? " + d.optString("tool") : t[0] + " " + t[1]);
        JSONObject args = d.optJSONObject("args");
        if (args != null && args.length() > 0) {
            List<String> kv = new ArrayList<>();
            for (Iterator<String> it = args.keys(); it.hasNext(); ) {
                String k = it.next();
                kv.add(k + "=" + args.opt(k));
            }
            out.add(String.join(", ", kv));
        }
        return out;
    }

    /** The body of `POST /api/router/confirm`; a null decision cancels. */
    static JSONObject confirmBody(String id, JSONObject decision) throws org.json.JSONException {
        return new JSONObject().put("id", id).put("action", decision == null ? JSONObject.NULL : decision).put("edited", false);
    }
}
