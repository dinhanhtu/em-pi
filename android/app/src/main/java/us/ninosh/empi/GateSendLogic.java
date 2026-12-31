package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What "Send to pane" sends and which panes it offers first (web ui/GateSend.tsx). */
final class GateSendLogic {
    /** The longest message the pane takes in one go. */
    static final int MAX = 4000;

    private GateSendLogic() {}

    /** The question as the agent will read it: its title, then its body. */
    static String text(GateInfo g) {
        String all = g.body.isEmpty() ? g.title : g.title + "\n\n" + g.body;
        return all.length() > MAX ? all.substring(0, MAX) : all;
    }

    /** The panes with an agent in them, those named in the question (by project or name) first, then by title. */
    static List<PaneInfo> rank(List<PaneInfo> panes, GateInfo g) {
        String hay = (g.title + " " + g.body + " " + g.routine).toLowerCase(Locale.ROOT);
        List<PaneInfo> agents = new ArrayList<>();
        for (PaneInfo pane : panes) if (pane.agent != null) agents.add(pane);
        agents.sort((a, b) -> {
            int by = score(b, hay) - score(a, hay);
            return by != 0 ? by : a.title().compareToIgnoreCase(b.title());
        });
        return agents;
    }

    private static int score(PaneInfo pane, String hay) {
        String label = (pane.title() + " " + (pane.cwd == null ? "" : pane.cwd)).toLowerCase(Locale.ROOT);
        for (String word : label.split("[^a-z0-9]+")) if (word.length() >= 3 && hay.contains(word)) return 1;
        return 0;
    }
}
