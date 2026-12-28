package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Whether a routine's time windows are open (web routineLogic.ts openNow, nextOpen, breakNote); "mon,tue" days, "09:00-12:00" windows. */
final class RoutineBreak {
    private static final String[] DAYS = {"sun", "mon", "tue", "wed", "thu", "fri", "sat"};
    private static final Pattern WINDOW = Pattern.compile("^(\\d{1,2}):(\\d{2})\\s*-\\s*(\\d{1,2}):(\\d{2})$");

    private RoutineBreak() {}

    /** Why a run marked running that is not moving sits idle: the routine is outside its windows. Null when it could move now or the schedule is unknown. */
    static String note(JSONObject known, long now, ZoneId zone) {
        if (known == null) return null;
        ZonedDateTime at = ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(now), zone);
        List<String> days = strings(known.optJSONArray("days"));
        List<int[]> spans = spans(strings(known.optJSONArray("windows")));
        if (open(days, spans, at)) return null;
        ZonedDateTime next = next(days, spans, at);
        if (next == null) return null;
        return "On a break, outside its time windows: it continues " + RoutineWords.when(next.toInstant().toEpochMilli(), now, zone) + ".";
    }

    private static List<String> strings(JSONArray a) {
        List<String> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    private static List<int[]> spans(List<String> windows) {
        List<int[]> out = new ArrayList<>();
        for (String w : windows) {
            Matcher m = WINDOW.matcher(w.trim());
            if (!m.matches()) continue;
            int a = Integer.parseInt(m.group(1)) * 60 + Integer.parseInt(m.group(2));
            int b = Integer.parseInt(m.group(3)) * 60 + Integer.parseInt(m.group(4));
            if (b > a) out.add(new int[] {a, b});
        }
        Collections.sort(out, (x, y) -> x[0] - y[0]);
        return out;
    }

    private static boolean dayOk(List<String> days, ZonedDateTime d) {
        String today = DAYS[d.getDayOfWeek().getValue() % 7];
        for (String x : days) if (x.trim().toLowerCase(Locale.ROOT).startsWith(today)) return true;
        return days.isEmpty();
    }

    private static boolean open(List<String> days, List<int[]> spans, ZonedDateTime at) {
        if (!dayOk(days, at)) return false;
        int t = at.getHour() * 60 + at.getMinute();
        for (int[] s : spans) if (s[0] <= t && t < s[1]) return true;
        return spans.isEmpty();
    }

    /** The next moment the windows open after {@code at}, or null when they do not within 8 days. */
    private static ZonedDateTime next(List<String> days, List<int[]> spans, ZonedDateTime at) {
        for (int ahead = 0; ahead <= 8; ahead++) {
            ZonedDateTime d = at.toLocalDate().plusDays(ahead).atStartOfDay(at.getZone());
            if (!dayOk(days, d)) continue;
            if (spans.isEmpty()) {
                if (d.isAfter(at)) return d;
                continue;
            }
            for (int[] s : spans) {
                ZonedDateTime t = d.plusMinutes(s[0]);
                if (t.isAfter(at)) return t;
            }
        }
        return null;
    }
}
