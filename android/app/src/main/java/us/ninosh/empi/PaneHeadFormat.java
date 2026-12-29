package us.ninosh.empi;

import org.json.JSONObject;

import java.util.Locale;

/** The words a pane card's header uses for git, cost and context: the web's helpers of the same names in web/src/logic.ts. */
final class PaneHeadFormat {
    static final int OK = 0;
    static final int WARN = 1;
    static final int BAD = 2;
    /** Compactions in an hour that say the context fills straight back up. */
    static final int COMPACTED_WARN = 2;
    /** Where an agent whose window is unknown starts to be worth compacting. */
    private static final long UNKNOWN_WINDOW_WARN = 200_000;
    static final String ALIBABA = "alibaba-token-plan";

    /** A piece of text with how worrying it is. */
    static final class Part {
        final String text;
        final int tone;

        Part(String text, int tone) {
            this.text = text;
            this.tone = tone;
        }
    }

    private PaneHeadFormat() {}

    private static String fixed(double v, int digits) {
        return String.format(Locale.ROOT, "%." + digits + "f", v);
    }

    /** The pane's working directory with the home folder as "~" (/home/travis/Develop/x becomes ~/Develop/x); "" when the pane reports none. */
    static String folder(String cwd) {
        if (cwd == null || cwd.isEmpty()) return "";
        String home = cwd.replaceFirst("^/(?:home|Users)/[^/]+(?=/|$)", "~");
        return home.length() > 1 && home.endsWith("/") ? home.substring(0, home.length() - 1) : home;
    }

    /** "main · 3 changed · ↑2 ↓1"; a detached HEAD shows its commit. Null when the folder is no repository. */
    static String gitLabel(JSONObject git) {
        return gitLabel(git, false);
    }

    /**
     * gitLabel, with "main → origin/main" when `withUpstream` and the branch tracks one (the upstream already starts with its
     * remote's name); a branch tracking nothing shows "main · remote origin" instead, when the repository has a remote.
     * With an upstream, the end says how far apart they are: "↑2 ↓1" (ahead, behind), or "up to date" when neither.
     */
    static String gitLabel(JSONObject git, boolean withUpstream) {
        if (git == null) return null;
        String branch = git.isNull("branch") ? ("detached " + git.optString("head", "")).trim() : git.optString("branch");
        StringBuilder out = new StringBuilder(branch);
        boolean tracking = false;
        if (withUpstream) {
            String upstream = git.isNull("branch") || git.isNull("upstream") ? "" : git.optString("upstream");
            tracking = !upstream.isEmpty();
            JSONObject remote = git.optJSONObject("remote");
            String remoteName = remote == null || remote.isNull("name") ? "" : remote.optString("name");
            if (!upstream.isEmpty()) out.append(" \u2192 ").append(upstream);
            else if (!remoteName.isEmpty()) out.append(" \u00b7 remote ").append(remoteName);
        }
        int changed = git.optInt("changed", 0);
        if (changed > 0) out.append(" \u00b7 ").append(changed).append(" changed");
        int ahead = git.optInt("ahead", 0);
        int behind = git.optInt("behind", 0);
        if (ahead > 0 || behind > 0) {
            out.append(" \u00b7 ");
            if (ahead > 0) out.append('\u2191').append(ahead);
            if (ahead > 0 && behind > 0) out.append(' ');
            if (behind > 0) out.append('\u2193').append(behind);
        } else if (tracking) {
            out.append(" \u00b7 up to date");
        }
        return out.toString();
    }

    /** "128 tool calls" for the pane's session; "" when the server has no count yet (a missing key or JSON null). */
    static String toolCalls(JSONObject pane) {
        if (pane.isNull("toolCalls")) return "";
        long n = pane.optLong("toolCalls", 0);
        return n == 1 ? "1 tool call" : compact(n) + " tool calls";
    }

    /** "42 messages" (or "1 message") for the pane's session; "" when the server has no count yet (a missing key or JSON null). */
    static String messages(JSONObject pane) {
        if (pane.isNull("messages")) return "";
        long n = pane.optLong("messages", 0);
        return n == 1 ? "1 message" : compact(n) + " messages";
    }

    /** The name of the tool the agent called most recently ("bash", "edit"); "" when the server has none (a missing key, JSON null or an empty name). */
    static String lastTool(JSONObject pane) {
        if (pane.isNull("lastTool")) return "";
        return pane.optString("lastTool", "").trim();
    }

    /** The account the pane's agent is signed in with, as its email ("me@x.com"); the organisation omp adds after a space is left out. "" when the server has none (a missing key, JSON null or an empty name). */
    static String account(JSONObject pane) {
        if (pane.isNull("account")) return "";
        String a = pane.optString("account", "").trim();
        int space = a.indexOf(' ');
        return space < 0 ? a : a.substring(0, space);
    }

    /** The name of the machine the pane runs on ("travis"); "" when the server has none (a missing key or JSON null). */
    static String host(JSONObject pane) {
        if (pane.isNull("host")) return "";
        return pane.optString("host", "").trim();
    }

    /** The first eight characters of the session's id ("07449502"); "" when the server has none (a missing key or JSON null). */
    static String sessionId(JSONObject pane) {
        if (pane.isNull("sessionId")) return "";
        String id = pane.optString("sessionId", "").trim();
        return id.length() > 8 ? id.substring(0, 8) : id;
    }

    /** "3 sub-agents, 2 working" (or "1 sub-agent"): the sub-agents the activity block lists; "" when the pane has none. */
    static String subAgents(JSONObject pane) {
        java.util.List<PaneHeadBars.Sub> rows = PaneHeadBars.subRows(pane.optJSONArray("subs"));
        if (rows.isEmpty()) return "";
        int going = 0;
        for (PaneHeadBars.Sub r : rows) if (r.working) going++;
        return rows.size() + (rows.size() == 1 ? " sub-agent" : " sub-agents") + (going > 0 ? ", " + going + " working" : "");
    }

    /** "task 2h 10m": how long the pane's session has existed; "" when the server has no start yet (a missing key or JSON null). */
    static String taskAge(JSONObject pane, long now) {
        return spanSince(pane, "sessionStart", "task ", now);
    }

    /** "up 5d 3h": how long the pane's own process has run (the server's `startedAt`); "" when the server could not tell. */
    static String uptime(JSONObject pane, long now) {
        return spanSince(pane, "startedAt", "up ", now);
    }

    /** `prefix` and the time since the epoch-ms `key` as "<1m", "45m", "2h 10m" or "3d 4h"; "" for a missing key or JSON null. */
    private static String spanSince(JSONObject pane, String key, String prefix, long now) {
        long start = pane.isNull(key) ? 0 : pane.optLong(key, 0);
        if (start <= 0) return "";
        long minutes = Math.max(0, now - start) / 60_000;
        if (minutes < 1) return prefix + "<1m";
        if (minutes < 60) return prefix + minutes + "m";
        long hours = minutes / 60;
        if (hours < 24) return prefix + hours + "h" + (minutes % 60 == 0 ? "" : " " + minutes % 60 + "m");
        return prefix + hours / 24 + "d" + (hours % 24 == 0 ? "" : " " + hours % 24 + "h");
    }

    /** 1.2K / 3.4M / 5.6B for token and request counts. */
    static String compact(double n) {
        double[] sizes = {1e9, 1e6, 1e3};
        String[] units = {"B", "M", "K"};
        for (int i = 0; i < sizes.length; i++) {
            if (Math.abs(n) >= sizes[i]) {
                double v = n / sizes[i];
                return (v >= 100 ? String.valueOf(Math.round(v)) : fixed(v, 1).replaceAll("\\.0$", "")) + units[i];
            }
        }
        return String.valueOf(Math.round(n));
    }

    static String money(double n) {
        if (n >= 100) return "$" + Math.round(n);
        if (n >= 1) return "$" + fixed(n, 2);
        return n > 0 ? "$" + fixed(n, 3) : "$0";
    }

    /** "$149 · 570M tokens"; an agent with no price shows tokens only. */
    static String totalsLabel(JSONObject t) {
        double cost = t.isNull("cost") ? 0 : t.optDouble("cost", 0);
        return (cost != 0 ? money(cost) + " \u00b7 " : "") + compact(t.optDouble("tokens", 0)) + " tokens";
    }

    /** The figure alone, for a chip with no room for a sentence: "$149", "570M tok", or "Session" with nothing counted. */
    static String shortTotals(JSONObject t) {
        double tokens = t == null ? 0 : t.optDouble("tokens", 0);
        if (tokens <= 0) return "Session";
        double cost = t.isNull("cost") ? 0 : t.optDouble("cost", 0);
        return cost != 0 ? money(cost) : compact(tokens) + " tok";
    }

    /** "in 2.1M · out 1.3M · cache 707M"; "" when the agent does not log the split. */
    static String tokenSplit(JSONObject t) {
        double in = t.optDouble("input", 0);
        double out = t.optDouble("output", 0);
        if (in == 0 && out == 0) return "";
        double cache = t.optDouble("tokens", 0) - in - out;
        String s = "in " + compact(in) + " \u00b7 out " + compact(out);
        return cache > 0 ? s + " \u00b7 cache " + compact(cache) : s;
    }

    /** "latest in 2 · out 900 · cache 168K": what the last reply used. */
    static String lastSplit(JSONObject last) {
        return "latest in " + compact(last.optDouble("input", 0)) + " \u00b7 out " + compact(last.optDouble("output", 0)) + " \u00b7 cache " + compact(last.optDouble("cache", 0));
    }

    /** How full a context is in percent; null when the window is unknown. */
    static Double contextPercent(JSONObject c) {
        double window = c.isNull("window") ? 0 : c.optDouble("window", 0);
        return window > 0 ? Math.min(100, c.optDouble("tokens", 0) / window * 100) : null;
    }

    static int contextTone(double percent) {
        return percent < 70 ? OK : percent < 90 ? WARN : BAD;
    }

    private static String percentText(double pct) {
        return pct < 10 ? fixed(pct, 1) : String.valueOf(Math.round(pct));
    }

    /** "context 25%" with a window, "context 182K" without, and the tone; null when there is no context. */
    static Part cardContext(JSONObject c) {
        if (c == null) return null;
        Double pct = contextPercent(c);
        if (pct == null) return new Part("context " + compact(c.optDouble("tokens", 0)), c.optDouble("tokens", 0) >= UNKNOWN_WINDOW_WARN ? WARN : OK);
        return new Part("context " + percentText(pct) + "%", contextTone(pct));
    }

    /** "142K of 1M · 14%" with a window, "142K" without. */
    static String contextLabel(JSONObject c) {
        Double pct = contextPercent(c);
        double tokens = c.optDouble("tokens", 0);
        return pct == null ? compact(tokens) : compact(tokens) + " of " + compact(c.optDouble("window", 0)) + " \u00b7 " + percentText(pct) + "%";
    }

    /**
     * The last commit in the pane's repository as "author · 3h ago · subject" (the subject is the long part and is cut off
     * first, so it comes last); a missing part is left out, and so is its dot. The age is "3h ago" within 30 days, else the
     * date. "" when the server has nothing (no repository, no commit yet, or a read still running).
     */
    static String lastCommit(JSONObject git, long now) {
        if (git == null) return "";
        StringBuilder out = new StringBuilder();
        String author = git.isNull("author") ? "" : git.optString("author", "").trim();
        String subject = git.isNull("subject") ? "" : git.optString("subject", "").trim();
        String when = git.isNull("at") ? "" : commitAge(git.optLong("at"), now);
        for (String part : new String[] {author, when, subject}) {
            if (part.isEmpty()) continue;
            if (out.length() > 0) out.append(" \u00b7 ");
            out.append(part);
        }
        return out.toString();
    }

    private static String commitAge(long at, long now) {
        if (at <= 0) return "";
        if (now - at < 30L * 24 * 3600 * 1000) return StatsLogic.agoLabel(at, now);
        return java.time.Instant.ofEpochMilli(at).atZone(java.time.ZoneId.systemDefault()).toLocalDate().toString();
    }

    /** The short model name from a pane's context ("sonnet-4-6"); "" when the pane has no context or the log names no model. */
    static String cardModel(JSONObject context) {
        if (context == null || context.isNull("model")) return "";
        return shortModel(context.optString("model"));
    }

    /** The family a short model name belongs to, for its chip's hue: opus, sonnet, haiku, gpt, gemini, or other. */
    static String modelFamily(String model) {
        String m = model.toLowerCase(Locale.ROOT);
        for (String f : new String[] {"opus", "sonnet", "haiku", "gemini"}) if (m.contains(f)) return f;
        return m.startsWith("gpt") || m.startsWith("codex") || m.matches("o\\d.*") ? "gpt" : "other";
    }

    /** "anthropic/claude-sonnet-4-6" and "claude-sonnet-4-6-20250929" both read "sonnet-4-6". */
    static String shortModel(String m) {
        return m.replaceAll("^.*/", "").replaceAll("^claude-", "").replaceAll("-\\d{8}$", "");
    }

    /** "just started", "12 min", "1h 05m". */
    static String runLength(long startMs, long now) {
        long m = Math.max(0, now - startMs) / 60000;
        if (m < 1) return "just started";
        return m < 60 ? m + " min" : (m / 60) + "h " + String.format(Locale.ROOT, "%02d", m % 60) + "m";
    }

    /** "2h 10m" / "3d 4h" until a unix-seconds reset, "now" once passed. */
    static String resetLabel(long resetsAtSec, long nowMs) {
        long m = Math.max(0, Math.round((resetsAtSec * 1000.0 - nowMs) / 60000));
        if (m < 1) return "now";
        if (m < 60) return m + "m";
        if (m < 1440) return (m / 60) + "h " + (m % 60) + "m";
        return (m / 1440) + "d " + ((m % 1440) / 60) + "h";
    }

    static int quotaTone(double remaining) {
        return remaining >= 40 ? OK : remaining >= 15 ? WARN : BAD;
    }

    /** One quota window's short text ("5h 12% (resets in 2h 10m)" when low, "5h 80%" when healthy) and tone. */
    static Part quotaPart(JSONObject w, long now) {
        double remaining = w.optDouble("remaining", 0);
        int tone = quotaTone(remaining);
        long resets = w.isNull("resetsAt") ? 0 : w.optLong("resetsAt", 0);
        String name = w.isNull("label") ? w.optString("key") : w.optString("label");
        String reset = tone != OK && resets > 0 ? " (resets in " + resetLabel(resets, now) + ")" : "";
        return new Part(name + " " + percentText(remaining) + "%" + reset, tone);
    }

    /** "compacted 3× in 1h" in a warning tone once the hour holds enough of them; null before. */
    static Part compactedPart(JSONObject compactions) {
        if (compactions == null) return null;
        int n = compactions.optInt("lastHour", 0);
        return n >= COMPACTED_WARN ? new Part("compacted " + n + "\u00d7 in 1h", WARN) : null;
    }
}
