package us.ninosh.empi;

import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** When a queued message may go out (the web's queueTime.ts). The agent must also be idle: the server holds the message until it is. */
final class PaneQueueTime {
    /** A quota that resets gets this long to actually be usable before the message is sent. */
    static final long RESET_MARGIN_MS = 60_000;
    /** Uploads are kept a week; a message with pictures may wait this long. The server refuses more. */
    static final long MAX_FILE_AHEAD_MS = 5 * 86_400_000L;

    private static final Pattern CLOCK = Pattern.compile("^([01]\\d|2[0-3]):([0-5]\\d)$");

    /** A choice of send time: idle, a number of minutes ahead, a clock reading, or a quota reset. */
    static final class When {
        static final When IDLE = new When("idle", 0, null, 0);
        final String kind;
        final int minutes;
        final String hhmm;
        final long resetsAtSec;

        private When(String kind, int minutes, String hhmm, long resetsAtSec) {
            this.kind = kind;
            this.minutes = minutes;
            this.hhmm = hhmm;
            this.resetsAtSec = resetsAtSec;
        }

        static When in(int minutes) {
            return new When("in", minutes, null, 0);
        }

        static When clock(String hhmm) {
            return new When("clock", 0, hhmm, 0);
        }

        static When reset(long resetsAtSec) {
            return new When("reset", 0, null, resetsAtSec);
        }
    }

    private PaneQueueTime() {}

    /** Whether a quota reset may be picked: with pictures attached, one past the pictures' horizon is refused. */
    static boolean resetOfferable(long resetsAtSec, boolean pictures, long now) {
        return !pictures || resetsAtSec * 1000 + RESET_MARGIN_MS <= now + MAX_FILE_AHEAD_MS;
    }

    /** The next time the clock in `zone` reads `hhmm`: today if still ahead, else tomorrow; null for a value that is not HH:MM. */
    static Long nextClock(String hhmm, long now, TimeZone zone) {
        Matcher m = CLOCK.matcher(hhmm);
        if (!m.matches()) return null;
        Calendar at = Calendar.getInstance(zone);
        at.setTimeInMillis(now);
        at.set(Calendar.HOUR_OF_DAY, Integer.parseInt(m.group(1)));
        at.set(Calendar.MINUTE, Integer.parseInt(m.group(2)));
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= now) at.add(Calendar.DAY_OF_MONTH, 1);
        return at.getTimeInMillis();
    }

    /** What to send as `at` for a choice. Returns false for "as soon as the agent is idle" (no time), and null `at` for an unusable choice. */
    static final class At {
        final boolean timed;
        final long at;

        At(boolean timed, long at) {
            this.timed = timed;
            this.at = at;
        }
    }

    /** The send time for a choice, or null when the choice cannot be used (a time that has passed). */
    static At whenToAt(When w, long now, TimeZone zone) {
        switch (w.kind) {
            case "idle":
                return new At(false, 0);
            case "in":
                return new At(true, now + w.minutes * 60_000L);
            case "clock":
                Long next = nextClock(w.hhmm, now, zone);
                return next == null ? null : new At(true, next);
            default:
                return w.resetsAtSec * 1000 > now ? new At(true, w.resetsAtSec * 1000 + RESET_MARGIN_MS) : null;
        }
    }

    /** "when idle", "at 14:05" or "at Tue 09:00": the row under a queued message. */
    static String dueLabel(long notBefore, long createdAt, long now, Locale locale, TimeZone zone) {
        if (notBefore - createdAt < 1000) return "when idle";
        DateFormat time = DateFormat.getTimeInstance(DateFormat.SHORT, locale);
        SimpleDateFormat day = new SimpleDateFormat("EEE", locale);
        SimpleDateFormat date = new SimpleDateFormat("yyyyMMdd", locale);
        time.setTimeZone(zone);
        day.setTimeZone(zone);
        date.setTimeZone(zone);
        Date at = new Date(notBefore);
        String sameDay = date.format(at).equals(date.format(new Date(now))) ? "" : day.format(at) + " ";
        return (notBefore > now ? "at " : "was due ") + sameDay + time.format(at);
    }

    /** The HH:MM to restore when editing a queued item that waits for a time; null for one that goes when idle. */
    static String queuedClock(long notBefore, long createdAt, long now, TimeZone zone) {
        if (notBefore - createdAt < 1000 || notBefore <= now) return null;
        Calendar at = Calendar.getInstance(zone);
        at.setTimeInMillis(notBefore);
        return String.format(Locale.ROOT, "%02d:%02d", at.get(Calendar.HOUR_OF_DAY), at.get(Calendar.MINUTE));
    }

    /** How long until a reset: "now", "12m", "2h 10m", "1d 3h" (web logic.ts resetLabel). */
    static String resetLabel(long resetsAtSec, long now) {
        long m = Math.max(0, Math.round((resetsAtSec * 1000 - now) / 60000.0));
        if (m < 1) return "now";
        if (m < 60) return m + "m";
        if (m < 1440) return m / 60 + "h " + m % 60 + "m";
        return m / 1440 + "d " + (m % 1440) / 60 + "h";
    }

    /** Confirmation text if editing a queued message replaces a draft or drops attached pictures; null when none is needed. */
    static String editPrompt(String draft, int pictures) {
        boolean replace = !draft.trim().isEmpty();
        if (!replace && pictures == 0) return null;
        String drop = "drop the " + pictures + " attached picture" + (pictures == 1 ? "" : "s");
        String parts = replace && pictures > 0 ? "replace what is in the box and " + drop : replace ? "replace what is in the box" : drop;
        return "Editing this queued message will " + parts + ". Continue?";
    }
}
