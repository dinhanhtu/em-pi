package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What the Panes list shows and in which order: the web's sortPanes, filterPanes and searchPanes (web/src/logic.ts). */
final class PaneOrder {
    private PaneOrder() {}

    private static int rank(String status) {
        if ("attention".equals(status)) return 0;
        return "idle".equals(status) ? 1 : 2;
    }

    /** Pinned panes first in the order they were pinned; then needs-you, idle, working, the latest change first within a group. */
    static List<PaneInfo> sort(List<PaneInfo> panes) {
        List<PaneInfo> out = new ArrayList<>(panes);
        out.sort((a, b) -> {
            if (a.pinnedAt >= 0 || b.pinnedAt >= 0) {
                if (a.pinnedAt < 0) return 1;
                if (b.pinnedAt < 0) return -1;
                return Long.compare(a.pinnedAt, b.pinnedAt);
            }
            int byRank = Integer.compare(rank(a.status), rank(b.status));
            return byRank != 0 ? byRank : Long.compare(b.lastChange, a.lastChange);
        });
        return out;
    }

    /** The panes that run an agent, or all of them. */
    static List<PaneInfo> only(List<PaneInfo> panes, boolean showAll) {
        if (showAll) return panes;
        List<PaneInfo> out = new ArrayList<>();
        for (PaneInfo p : panes) if (p.agent != null) out.add(p);
        return out;
    }

    /** The panes whose name, shown session title, folder, path, target, agent, provider, status, prompt, reply or screen hold every word of `query`. */
    static List<PaneInfo> search(List<PaneInfo> panes, String query) {
        String[] words = query.toLowerCase(Locale.ROOT).trim().split("\\s+");
        if (query.trim().isEmpty()) return panes;
        List<PaneInfo> out = new ArrayList<>();
        for (PaneInfo p : panes) {
            String text = haystack(p);
            boolean all = true;
            for (String w : words) if (!text.contains(w)) all = false;
            if (all) out.add(p);
        }
        return out;
    }

    private static String haystack(PaneInfo p) {
        String md = p.raw.isNull("lastReplyMd") ? "" : p.raw.optString("lastReplyMd", "");
        return (shown(p) + " " + md + " " + p.preview).toLowerCase(Locale.ROOT);
    }

    /** What the card itself shows of a pane: a search word found here needs no excerpt. */
    static String shown(PaneInfo p) {
        // The session title counts only where the card shows it, under a pane with no name, so a match always has a reason on screen.
        String title = p.name != null && !p.name.isEmpty() ? "" : orEmpty(p.sessionTitle);
        return orEmpty(p.name) + " " + title + " " + p.project() + " " + orEmpty(p.cwd) + " " + orEmpty(p.target) + " " + orEmpty(p.agent)
                + " " + orEmpty(p.provider) + " " + orEmpty(p.status) + " " + orEmpty(p.lastPrompt) + " " + orEmpty(p.lastReply);
    }

    /** An idle agent pane whose box holds a suggested next message: the card's one-tap send. */
    static boolean hasSuggestion(PaneInfo p) {
        return p.raw.has("ghost") && !p.raw.isNull("ghost") && !p.raw.optString("ghost", "").isEmpty() && !p.raw.optBoolean("busy", false);
    }

    static boolean onAlibaba(PaneInfo p) {
        return BulkModelLogic.ALIBABA.equals(p.provider);
    }

    static String orEmpty(String s) {
        return s == null ? "" : s;
    }

    /** How many agent panes wait on the person. */
    static int waiting(List<PaneInfo> panes) {
        int n = 0;
        for (PaneInfo p : panes) if (p.needsYou()) n++;
        return n;
    }

    /** The chip's word: a pane that waits shows "needs approval" when a tool dialog is open and "waiting" otherwise. */
    static String statusLabel(PaneInfo p, boolean approvalOpen) {
        if ("attention".equals(p.status)) return approvalOpen ? "needs approval" : "waiting";
        return "idle".equals(p.status) ? "idle" : "busy";
    }

    /** "now", "5m", "3h", "2d": the web's timeAgo. */
    static String timeAgo(long ms, long now) {
        long s = Math.max(0, Math.round((now - ms) / 1000.0));
        if (s < 60) return "now";
        if (s < 3600) return (s / 60) + "m";
        if (s < 86400) return (s / 3600) + "h";
        return (s / 86400) + "d";
    }
}
