package us.ninosh.empi;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** The facts the steward desk counts and says: web/src/stewardLogic.ts. */
final class StewardLogic {
    /** The user's own `tiny` role: answers in about 3 s and spends none of the Anthropic quota that the agents run on. */
    static final String SUGGESTED_MODEL = "alibaba-token-plan/qwen3.6-flash";
    /** Where an agent whose window is unknown starts to be worth compacting. */
    private static final double UNKNOWN_WINDOW_WARN = 200_000;

    /** The agent panes counted for the desk. */
    static final class Desk {
        /** Agent panes that wait on the person. */
        final List<PaneInfo> waiting = new ArrayList<>();
        int working;
        int idle;
        /** Panes whose context is getting full (amber or red on the card). */
        final List<PaneInfo> full = new ArrayList<>();
        /** Panes with commits not pushed yet. */
        final List<PaneInfo> unpushed = new ArrayList<>();
    }

    private StewardLogic() {}

    /** The card's context tone: below 70% fine, below 90% amber; with no known window it is amber from 200K tokens. */
    static boolean contextFull(PaneInfo p) {
        JSONObject c = p.raw.optJSONObject("context");
        if (c == null) return false;
        double window = c.isNull("window") ? 0 : c.optDouble("window", 0);
        double tokens = c.optDouble("tokens", 0);
        return window > 0 ? Math.min(100, tokens / window * 100) >= 70 : tokens >= UNKNOWN_WINDOW_WARN;
    }

    static Desk deskGlance(List<PaneInfo> panes) {
        Desk d = new Desk();
        for (PaneInfo p : panes) {
            if (p.agent == null) continue;
            if ("attention".equals(p.status)) d.waiting.add(p);
            else if ("working".equals(p.status)) d.working++;
            else if ("idle".equals(p.status)) d.idle++;
            if (contextFull(p)) d.full.add(p);
            JSONObject git = p.raw.optJSONObject("git");
            if (git != null && git.optInt("ahead", 0) > 0) d.unpushed.add(p);
        }
        return d;
    }

    /** "2 need you · 3 working · 1 idle": the counts that are not zero. */
    static String deskSummary(Desk d) {
        List<String> bits = new ArrayList<>();
        if (!d.waiting.isEmpty()) bits.add(d.waiting.size() + (d.waiting.size() == 1 ? " needs you" : " need you"));
        if (d.working > 0) bits.add(d.working + " working");
        if (d.idle > 0) bits.add(d.idle + " idle");
        return bits.isEmpty() ? "No agent panes" : String.join(" \u00b7 ", bits);
    }

    /** "3 with a full context · 1 not pushed": what is worth a look; "" when nothing is. */
    static String deskHint(Desk d) {
        List<String> bits = new ArrayList<>();
        if (!d.full.isEmpty()) bits.add(d.full.size() + " with a full context");
        if (!d.unpushed.isEmpty()) bits.add(d.unpushed.size() + " not pushed");
        return String.join(" \u00b7 ", bits);
    }

    private static String names(List<PaneInfo> panes) {
        List<String> out = new ArrayList<>();
        for (PaneInfo p : panes) out.add(p.title());
        return String.join(", ", out);
    }

    /** What the desk says aloud with no model: who needs you, then what is worth a look. */
    static String deskPlain(Desk d) {
        List<String> said = new ArrayList<>();
        said.add(d.waiting.isEmpty() ? "Nothing needs you." : d.waiting.size() + (d.waiting.size() == 1 ? " pane needs" : " panes need") + " you: " + names(d.waiting) + ".");
        if (d.working > 0) said.add(d.working + " working.");
        if (!d.full.isEmpty()) said.add("Context is getting full in " + names(d.full) + ".");
        if (!d.unpushed.isEmpty()) said.add("Not pushed yet: " + names(d.unpushed) + ".");
        return String.join(" ", said);
    }

    /** The ids of the panes that wait now. */
    static Set<String> waitingIds(Desk d) {
        Set<String> ids = new HashSet<>();
        for (PaneInfo p : d.waiting) ids.add(p.id);
        return ids;
    }

    /** The panes that wait now and did not at the last look; none until there was a last look, so opening the app says nothing. */
    static List<PaneInfo> newlyWaiting(Set<String> before, Desk d) {
        List<PaneInfo> out = new ArrayList<>();
        if (before == null) return out;
        for (PaneInfo p : d.waiting) if (!before.contains(p.id)) out.add(p);
        return out;
    }

    /** "Review needs you." / "Review and api need you." */
    static String needsSentence(List<PaneInfo> fresh) {
        return names(fresh) + (fresh.size() == 1 ? " needs" : " need") + " you.";
    }

    /** What a waiting pane is about, in one line: what the agent last said, else the question on its screen, else its last line. */
    static String needLine(PaneInfo p) {
        if (p.lastReply != null && !p.lastReply.isEmpty()) return p.lastReply;
        String last = "";
        String question = null;
        for (String raw : p.preview.split("\n")) {
            String l = raw.trim();
            if (l.isEmpty()) continue;
            last = l;
            if (l.endsWith("?")) question = l;
        }
        return question != null ? question : last;
    }

    /** One key per proposal card; the prefix keeps a pane id and a project name from ever colliding. */
    static String sendKey(String paneId) {
        return "send:" + paneId;
    }

    static String openKey(String name) {
        return "open:" + name;
    }

    /** The cards still on screen: Dismiss all earns its place only when there is more than one to clear. */
    static List<String> cardsLeft(List<StewardJob.Send> sends, List<String> opens, Set<String> gone) {
        List<String> out = new ArrayList<>();
        for (StewardJob.Send s : sends) if (!gone.contains(sendKey(s.paneId))) out.add(sendKey(s.paneId));
        for (String o : opens) if (!gone.contains(openKey(o))) out.add(openKey(o));
        return out;
    }
}
