package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What the Console screen reads and says: the runs of `GET .../console`, their status line, the history and the request bodies (web consoleLogic.ts). */
final class ConsoleLogic {
    static final String LAST_KEY = "em-pi.global-console.project";
    static final int MAX_COMMAND = 4000;
    /** The server refuses a longer name for a run. */
    static final int MAX_LABEL = 80;
    private static final int MAX_ASK = 4000;
    /** Short pieces a phone keyboard makes awkward to type (web SNIPPETS). */
    static final String[] SNIPPETS = {"|", "/", "~", "-", "--", "&&", ">", "$", "*", "\"", "'", ".", "../", "2>&1"};

    private ConsoleLogic() {}

    /** One command and what it printed so far; `ended` and `exit` are -1 while it runs. */
    static final class Run {
        final String id;
        final String command;
        final long started;
        final long ended;
        final int exit;
        final String output;
        final boolean pinned;
        final boolean shortened;
        final String label;
        /** The public link to this output, "" and 0 when it has none (the server drops one that has expired). */
        final String shareToken;
        final long shareExpires;

        Run(JSONObject o) throws JSONException {
            id = o.getString("id");
            command = o.getString("command");
            started = o.getLong("started");
            ended = o.isNull("ended") ? -1 : o.getLong("ended");
            exit = o.isNull("exit") ? -1 : o.getInt("exit");
            output = o.optString("output", "");
            pinned = o.optBoolean("pinned");
            shortened = o.optBoolean("shortened");
            label = o.optString("label", "");
            JSONObject share = o.optJSONObject("share");
            shareToken = share == null ? "" : share.getString("token");
            shareExpires = share == null ? 0 : share.getLong("expires");
        }

        boolean running() {
            return ended < 0;
        }
    }

    /** The runs newest first, since the command box is above them. */
    static final class Listing {
        final List<Run> runs = new ArrayList<>();
        String cwd = "";
        /** The projects-root folder the runs belong to; empty when the folder is outside it. */
        String project = "";

        Listing(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            cwd = o.optString("cwd", "");
            project = o.isNull("project") ? "" : o.optString("project", "");
            JSONArray a = o.getJSONArray("runs");
            for (int i = a.length() - 1; i >= 0; i--) runs.add(new Run(a.getJSONObject(i)));
        }

        boolean anyRunning() {
            for (Run r : runs) if (r.running()) return true;
            return false;
        }

        Run find(String id) {
            for (Run r : runs) if (r.id.equals(id)) return r;
            return null;
        }
    }

    static Run one(String json) throws JSONException {
        return new Run(new JSONObject(json).getJSONObject("run"));
    }

    static List<String> projectNames(String json) throws JSONException {
        JSONArray a = new JSONObject(json).getJSONArray("projects");
        List<String> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) out.add(a.getJSONObject(i).getString("name"));
        return out;
    }

    /** The project last used first, the rest as the server lists them. */
    static List<String> order(List<String> names, String last) {
        List<String> out = new ArrayList<>(names);
        if (out.remove(last)) out.add(0, last);
        return out;
    }

    static String base(String project) {
        return "/api/projects/" + enc(project) + "/console";
    }

    /** A pane's own Console: the same routes as a project's, run in the folder that pane works in. */
    static String paneBase(String paneId) {
        return "/api/panes/" + enc(paneId) + "/console";
    }

    static String paneReply(String paneId) {
        return "/api/panes/" + enc(paneId) + "/reply";
    }

    private static String enc(String part) {
        try {
            return URLEncoder.encode(part, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String flat(String s) {
        return s.replaceAll("\\s+", " ").trim();
    }

    /**
     * What is handed to the pane's agent to fix a run: the command, how it ended and the output flattened to one line (the agent's
     * input is one line). Too long, and the end is kept, since the error is usually there (web agentAsk).
     */
    static String agentAsk(String command, int exit, String output) {
        String c = flat(command);
        String head = "Console command `" + (c.length() > 800 ? c.substring(0, 800) : c) + "` " + (exit > 0 ? "failed (exit " + exit + ")" : "finished") + ". Output: ";
        String tail = " Please fix it.";
        String log = flat(output);
        int room = Math.max(0, MAX_ASK - head.length() - tail.length());
        String kept = log.length() > room ? "\u2026" + log.substring(Math.max(0, log.length() - room + 1)) : log;
        return head + kept + tail;
    }

    static String replyBody(String text) throws JSONException {
        return new JSONObject().put("text", text).toString();
    }

    private static final java.util.regex.Pattern SUDO = java.util.regex.Pattern.compile("(?:^|[;&|({`\\n]|\\$\\()\\s*(?:[A-Za-z_]\\w*=\\S*\\s+)*sudo(?:\\s|$)");

    /** True when the command runs sudo: it asks for a password, which the log has no terminal to read, so a shell must run it. */
    static boolean needsTerminal(String command) {
        return SUDO.matcher(command).find();
    }

    static boolean canRun(String line) {
        String t = line.trim();
        return !t.isEmpty() && t.length() <= MAX_COMMAND;
    }

    static String commandBody(String line) throws JSONException {
        return new JSONObject().put("command", line.trim()).toString();
    }

    /** One line for the command's input, or the ^C and end-of-input keys. */
    static String lineBody(String line) throws JSONException {
        return new JSONObject().put("line", line).toString();
    }

    static String keyBody(String key) throws JSONException {
        return new JSONObject().put(key, true).toString();
    }

    static String pinBody(boolean pinned) throws JSONException {
        return new JSONObject().put("pinned", pinned).toString();
    }

    static String labelBody(String label) throws JSONException {
        return new JSONObject().put("label", label).toString();
    }

    /** "3.2 s" under a minute (one decimal under 10), then "1m 05s". */
    static String took(long ms) {
        long s = Math.max(0, ms) / 1000;
        if (ms < 10_000) return String.format(Locale.US, "%.1f s", Math.max(0, ms) / 1000.0);
        if (s < 60) return s + " s";
        return (s / 60) + "m " + String.format(Locale.US, "%02d", s % 60) + "s";
    }

    static String status(Run r, long now) {
        if (r.running()) return "running " + took(now - r.started);
        String t = took(r.ended - r.started);
        return r.exit == 0 ? "done \u00b7 " + t : "exit " + r.exit + " \u00b7 " + t;
    }

    /** The commands newest first, each once, for stepping with the arrows. */
    static List<String> history(List<Run> runsNewestFirst) {
        List<String> out = new ArrayList<>();
        for (Run r : runsNewestFirst) if (!out.contains(r.command)) out.add(r.command);
        return out;
    }

    /** From `at` (-1 is the line being typed), older with `by` 1 and back with -1; the result is the new position. */
    static int step(int at, int by, int size) {
        return Math.max(-1, Math.min(size - 1, at + by));
    }

    /** The output without colour codes, as the Copy button puts it on the clipboard. */
    static String plain(String output) {
        StringBuilder sb = new StringBuilder();
        for (PaneTermAnsi.Span s : PaneTermAnsi.parse(output, false)) sb.append(s.text);
        return sb.toString();
    }

    /** A refusal came from the server; anything else means it was not reached. */
    static String words(IOException e) {
        if (e instanceof NativeApi.Refusal) return e.getMessage();
        return "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage());
    }
}
