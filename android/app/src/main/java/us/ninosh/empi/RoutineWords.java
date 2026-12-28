package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/** The wording of a routine card (web routineLogic.ts): run line, what a running run is doing, schedule, next run, hold. */
final class RoutineWords {
    private static final String[] DAYS = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
    private static final String[] MONTHS = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};

    private RoutineWords() {}

    /** The error of a failed run: its own, else the failed step's. */
    static String failure(JSONObject run) {
        String own = RoutineCards.str(run, "error");
        if (own != null) return own;
        JSONArray steps = run.optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s != null && "failed".equals(s.optString("status")) && RoutineCards.str(s, "error") != null) return s.optString("error");
        }
        return null;
    }

    /** A result quoting CI that is not success (and not still running) must not read like a green one. */
    static boolean ciBad(String result) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\bCI:\\s*([a-z_]+)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(result);
        if (!m.find()) return false;
        String w = m.group(1).toLowerCase(java.util.Locale.ROOT);
        return !(w.equals("success") || w.equals("in_progress") || w.equals("queued") || w.equals("pending"));
    }

    private static long millis(String iso) {
        try {
            return OffsetDateTime.parse(iso).toInstant().toEpochMilli();
        } catch (RuntimeException e) {
            return Long.MIN_VALUE;
        }
    }

    private static String ago(long ms, long now) {
        String t = PaneOrder.timeAgo(ms, now);
        return t.equals("now") ? "just now" : t + " ago";
    }

    static String span(long ms) {
        long m = ms / 60_000;
        if (m < 1) return Math.round(ms / 1000.0) + "s";
        return m < 60 ? m + "m" : (m / 60) + "h" + (m % 60 != 0 ? " " + (m % 60) + "m" : "");
    }

    /** "failed at scan \u00b7 12m ago", "waiting for you at pick", "done \u00b7 took 4m \u00b7 3d ago". */
    static String runLine(JSONObject run, long now) {
        String status = run.optString("status");
        String stepKind = status.equals("failed") ? "failed" : status.equals("waiting") ? "waiting" : status.equals("running") ? "pending" : null;
        JSONArray steps = run.optJSONArray("steps");
        String at = null;
        long asked = Long.MIN_VALUE;
        boolean allSkipped = status.equals("done") && steps != null && steps.length() > 0;
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null) continue;
            String st = s.optString("status");
            if (!st.equals("skipped")) allSkipped = false;
            if (at == null && st.equals(stepKind)) at = s.optString("id");
            if (asked == Long.MIN_VALUE && status.equals("waiting") && st.equals("waiting")) asked = millis(s.optString("since"));
        }
        if (at == null && "pending".equals(stepKind)) {
            for (int i = 0; steps != null && i < steps.length() && at == null; i++) {
                JSONObject s = steps.optJSONObject(i);
                if (s != null && s.optString("status").equals("retry")) at = s.optString("id");
            }
        }
        long t = asked != Long.MIN_VALUE ? asked : millis(RoutineCards.str(run, "finished") != null ? run.optString("finished") : run.optString("started"));
        String word = allSkipped ? "done, nothing ran" : status.equals("waiting") ? "waiting for you" : status;
        StringBuilder b = new StringBuilder(at != null ? word + " at " + at : word);
        JSONObject task = run.optJSONObject("task");
        if (task != null) {
            b.append(" \u00b7 task ").append(task.optInt("index")).append('/').append(task.optInt("total"));
            if (!task.optString("label").isEmpty()) b.append(": ").append(task.optString("label"));
        }
        long took = RoutineCards.str(run, "finished") == null ? -1 : millis(run.optString("finished")) - millis(run.optString("started"));
        if (took >= 5_000) b.append(" \u00b7 took ").append(span(took));
        if (t != Long.MIN_VALUE) b.append(" \u00b7 ").append(ago(t, now));
        return b.toString();
    }

    /**
     * What a run marked running is really doing: a lock means it moves; a named command with no lock means whatever ran it is
     * gone; a step waiting to retry is the run working as meant. {tone, text}, plus a third "slow" for a live run well past its usual time, or null for a run that is not running.
     * {@code known} is the routine's entry in the list (its time windows), or null.
     */
    static String[] live(JSONObject run, long now, ZoneId zone, JSONObject known) {
        if (!run.optString("status").equals("running")) return null;
        JSONObject cur = run.optJSONObject("current");
        if (run.optBoolean("live", false)) {
            long since = cur == null ? Long.MIN_VALUE : millis(cur.optString("since"));
            String when = since == Long.MIN_VALUE ? "" : " \u00b7 started " + ago(since, now);
            long began = millis(run.optString("started"));
            long usual = run.optLong("usualMs", 0);
            // Twice the usual and at least ten minutes over: a two-minute routine at five minutes is noise, an hour-long one at three is not.
            boolean slow = usual > 0 && began != Long.MIN_VALUE && now - began > 2 * usual && now - began - usual > 10 * 60_000L;
            String usually = usual > 0 && began != Long.MIN_VALUE ? " \u00b7 run started " + ago(began, now) + ", usually takes " + span(usual) : "";
            String text = (cur != null ? "Working now on " + cur.optString("step") + when : "Working now, between steps") + usually + (slow ? ": well past that" : "");
            return slow ? new String[] {"live", text, "slow"} : new String[] {"live", text};
        }
        if (cur != null) return new String[] {"stuck", "Stopped without finishing " + cur.optString("step") + ": nothing is running it. Stop run clears it; Retry or Run now starts again."};
        JSONArray steps = run.optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s != null && s.optString("status").equals("retry") && RoutineCards.str(s, "retryAt") != null) {
                String why = RoutineCards.str(s, "error") != null && s.optString("error").startsWith("rate limited:") ? "The agent is rate limited" : s.optString("id") + " failed";
                ZonedDateTime at = ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(millis(s.optString("retryAt"))), zone);
                return new String[] {"idle", why + ": em waits and tries " + s.optString("id") + " again at " + String.format("%02d:%02d", at.getHour(), at.getMinute()) + ". Nothing to do; Stop run ends it."};
            }
        }
        long age = millis(run.optString("started"));
        if ((steps == null || steps.length() == 0) && age != Long.MIN_VALUE && now - age > 15 * 60_000L) {
            return new String[] {"stuck", "Nothing has run in " + ago(age, now).replace(" ago", "") + ": no check has picked this run up. Stop run clears it; Run now starts again. If em refuses the file, a red line above says why."};
        }
        String brk = RoutineBreak.note(known, now, zone);
        if (brk != null) return new String[] {"idle", brk + " Nothing to do until then; Stop run ends it."};
        return new String[] {"idle", "Nothing is running it at this moment. The next check (every few minutes) carries on, or waits for the schedule's next window."};
    }

    /** A run that finished but did nothing: every step was skipped, so no `when` matched (it looks like a healthy "done"). */
    static String skipped(JSONObject run) {
        JSONArray steps = run.optJSONArray("steps");
        if (!run.optString("status").equals("done") || steps == null || steps.length() == 0) return null;
        for (int i = 0; i < steps.length(); i++) if (!"skipped".equals(steps.optJSONObject(i).optString("status"))) return null;
        return "Finished, but every step was skipped: no `when` matched, so nothing ran. Check the conditions in the file.";
    }

    /** "mon,tue \u00b7 09:00-12:00 \u00b7 every 2h", or "daily" for a routine with no schedule at all. */
    static String schedule(JSONObject k) {
        List<String> parts = new ArrayList<>();
        String days = join(k.optJSONArray("days"), ",");
        String windows = join(k.optJSONArray("windows"), " ");
        if (!days.isEmpty()) parts.add(days);
        if (!windows.isEmpty()) parts.add(windows);
        if (RoutineCards.str(k, "repeat") != null && !k.optString("repeat").isEmpty()) parts.add("every " + k.optString("repeat"));
        return parts.isEmpty() ? "daily" : String.join(" \u00b7 ", parts);
    }

    private static String join(JSONArray a, String sep) {
        List<String> parts = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) parts.add(a.optString(i));
        return String.join(sep, parts);
    }

    /** "next run today 14:30", "tomorrow 09:00" or "Mon 09:00"; null when none is known or it is more than a week off. */
    static String nextLine(String next, long now, ZoneId zone) {
        long t = next == null ? Long.MIN_VALUE : millis(next);
        if (t == Long.MIN_VALUE || t - now > 7 * 86_400_000L) return null;
        return "next run " + when(t, now, zone);
    }

    /** "today 14:30", "tomorrow 09:00" or "Mon 09:00". */
    static String when(long t, long now, ZoneId zone) {
        ZonedDateTime at = ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(t), zone);
        long ahead = ChronoUnit.DAYS.between(ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(now), zone).toLocalDate(), at.toLocalDate());
        String day = ahead <= 0 ? "today" : ahead == 1 ? "tomorrow" : DAYS[at.getDayOfWeek().getValue() % 7];
        return day + String.format(" %02d:%02d", at.getHour(), at.getMinute());
    }

    /** "on hold until Dec 20, 00:00", or "on hold" when the pause has no end. */
    static String holdLine(String until, ZoneId zone) {
        long t = until == null ? Long.MIN_VALUE : millis(until);
        if (t == Long.MIN_VALUE) return "on hold";
        ZonedDateTime at = ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(t), zone);
        return String.format("on hold until %s %d, %02d:%02d", MONTHS[at.getMonthValue() - 1], at.getDayOfMonth(), at.getHour(), at.getMinute());
    }
}
