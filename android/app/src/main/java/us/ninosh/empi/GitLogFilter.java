package us.ninosh.empi;

import java.time.DateTimeException;
import java.time.LocalDate;

/** What narrows the History tab (web GitLogFilters.tsx, mobile/git-log-filter.ts): words, a file or folder, a first and last day. */
final class GitLogFilter {
    static final GitLogFilter NONE = new GitLogFilter("", "", "", "");

    final String query;
    final String path;
    final String since;
    final String until;

    GitLogFilter(String query, String path, String since, String until) {
        this.query = query.trim();
        this.path = path.trim();
        this.since = since.trim();
        this.until = until.trim();
    }

    boolean isEmpty() {
        return query.isEmpty() && path.isEmpty() && since.isEmpty() && until.isEmpty();
    }

    /** A real calendar day as YYYY-MM-DD; 2026-02-31 is not one. */
    static boolean isDay(String d) {
        if (d.length() != 10) return false;
        try {
            LocalDate.parse(d);
            return true;
        } catch (DateTimeException e) {
            return false;
        }
    }

    /**
     * Whether the days can be sent: a day still being typed (under 10 characters) waits quietly, a whole one that is not a day or
     * a first day after the last is refused with a sentence (null when fine).
     */
    String problem() {
        if (since.length() == 10 && !isDay(since)) return "From must be a date like 2026-12-31.";
        if (until.length() == 10 && !isDay(until)) return "To must be a date like 2026-12-31.";
        if (isDay(since) && isDay(until) && since.compareTo(until) > 0) return "The first day is after the last day.";
        return null;
    }

    /** Ready to ask git: each day is empty or whole and real, and in order. */
    boolean ready() {
        return (since.isEmpty() || isDay(since)) && (until.isEmpty() || isDay(until)) && problem() == null;
    }

    /** The filter as the log route's query-string tail ("" when it filters nothing). */
    String queryString() {
        StringBuilder b = new StringBuilder();
        if (!query.isEmpty()) b.append("&q=").append(GitLogic.enc(query));
        if (!path.isEmpty()) b.append("&path=").append(GitLogic.enc(path));
        if (!since.isEmpty()) b.append("&since=").append(GitLogic.enc(since));
        if (!until.isEmpty()) b.append("&until=").append(GitLogic.enc(until));
        return b.toString();
    }

    boolean same(GitLogFilter o) {
        return query.equals(o.query) && path.equals(o.path) && since.equals(o.since) && until.equals(o.until);
    }

    /** What an empty page says. */
    String none() {
        if (isEmpty()) return "No commits yet.";
        boolean onlyWords = path.isEmpty() && since.isEmpty() && until.isEmpty();
        return onlyWords ? "No commits match \u201c" + query + "\u201d." : "No commits match these filters.";
    }
}
