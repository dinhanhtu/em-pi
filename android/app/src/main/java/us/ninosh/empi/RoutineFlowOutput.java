package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;

import java.util.List;

/** A Flow node's Output button: what that step printed, and Open session for the agent sessions that ran it (web PlanFlow.tsx). */
final class RoutineFlowOutput {
    private RoutineFlowOutput() {}

    static void add(Activity host, Palette p, LinearLayout body, RoutineCards.Card c, RoutineFlow.Node n, RoutineGo go, Runnable redraw) {
        String pref = "em-pi.inbox." + c.name + ".flow." + c.runKey + "." + n.key;
        boolean open = PaneListPrefs.flag(host, pref, false);
        body.addView(UiKit.button(host, p, open ? "Hide output" : "Output", UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, pref, !open);
            redraw.run();
        }), UiKit.wide(host, 4));
        if (!open) return;
        List<RoutineSessions.Session> sessions = RoutineSessionsFold.quiet(host, c.name, c.runKey, redraw);
        List<RoutineSessions.Session> mine = new java.util.ArrayList<>();
        for (RoutineSessions.Session s : sessions == null ? new java.util.ArrayList<RoutineSessions.Session>() : sessions) {
            for (String part : s.step.split(", ")) if (n.ids.contains(part)) { mine.add(s); break; }
        }
        LinearLayout actions = UiKit.row(host);
        for (RoutineSessions.Session s : mine) {
            actions.addView(UiKit.button(host, p, mine.size() > 1 ? "Open " + s.step : "Open session", UiKit.PLAIN, v -> go.openSession.accept(s.id)));
        }
        if (!mine.isEmpty()) body.addView(actions, UiKit.wide(host, 4));
        List<RoutineOutputs.Out> printed = RoutineOutputsFold.read(host, c.name, c.runKey, redraw);
        if (RoutineOutputsFold.gone(c.name, c.runKey)) RoutineNotes.line(host, body, "That run's output is gone.", p.muted);
        RoutineNotes.line(host, body, RoutineOutputsFold.error(c.name, c.runKey), p.bad);
        if (printed == null) return;
        int shown = 0;
        for (RoutineOutputs.Out o : printed) {
            if (!n.ids.contains(o.id)) continue;
            shown++;
            if (n.ids.size() > 1) RoutineNotes.line(host, body, o.id, p.muted);
            OutputText.add(host, p, body, o.text);
        }
        if (shown == 0) RoutineNotes.line(host, body, "This step printed nothing.", p.muted);
    }
}
