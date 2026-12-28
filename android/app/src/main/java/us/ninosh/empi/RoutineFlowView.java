package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The Plan fold's List / Flow / Time choice (web RoutineRuns.tsx) and the two drawn views: a vertical chain of steps, and bars along the run's time. */
final class RoutineFlowView {
    private RoutineFlowView() {}

    /** Draws the three buttons and returns the view in use: "time" needs a run, so without one it reads "list". */
    static String modes(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, Runnable redraw) {
        String key = "em-pi.inbox." + c.name + ".plan-view";
        String saved = PaneListPrefs.text(host, key, "list");
        String shown = saved.equals("time") && c.runJson == null ? "list" : saved;
        LinearLayout row = UiKit.row(host);
        for (String m : new String[] {"list", "flow", "time"}) {
            if (m.equals("time") && c.runJson == null) continue;
            Button t = UiKit.button(host, p, Character.toUpperCase(m.charAt(0)) + m.substring(1), m.equals(shown) ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
                PaneListPrefs.setText(host, key, m);
                redraw.run();
            });
            row.addView(t, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 6), 0));
        }
        b.addView(row, UiKit.wide(host, 6));
        return shown;
    }

    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, String mode, RoutineGo go, Runnable redraw) {
        List<RoutineFlow.Node> nodes = RoutineFlow.nodes(c.planJson, c.runJson, c.runningStep);
        if (mode.equals("time")) time(host, p, b, c, nodes);
        else for (RoutineFlow.Node n : nodes) node(host, p, b, c, n, go, redraw);
    }

    static int tint(Palette p, String state) {
        switch (state) {
            case "done": return p.ok;
            case "failed": return p.bad;
            case "running": return p.accent;
            case "waiting": case "retry": return p.amber;
            default: return p.muted;
        }
    }

    private static void time(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, List<RoutineFlow.Node> nodes) {
        long start = RoutineWords.millis(c.runJson.optString("started"));
        long finished = RoutineWords.millis(c.runJson.optString("finished"));
        List<RoutineFlow.Bar> bars = start == Long.MIN_VALUE ? new java.util.ArrayList<>()
            : RoutineFlow.bars(nodes, start, finished == Long.MIN_VALUE ? null : finished, System.currentTimeMillis());
        if (bars.isEmpty()) RoutineNotes.line(host, b, "No step has started yet.", p.muted);
        for (RoutineFlow.Bar bar : bars) {
            LinearLayout col = UiKit.column(host);
            col.setPadding(UiKit.dp(host, 12 * bar.node.depth), 0, 0, 0);
            col.addView(UiKit.text(host, bar.line(), 13, p.muted, false));
            col.addView(new TrackBar(host, Palette.mix(p.text, p.surface, 0.1f), tint(p, bar.node.state), bar.left, bar.width), UiKit.lp(-1, UiKit.dp(host, 8), 0, UiKit.dp(host, 3), 0, 0));
            b.addView(col, UiKit.wide(host, 8));
        }
    }

    private static void node(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, RoutineFlow.Node n, RoutineGo go, Runnable redraw) {
        LinearLayout row = UiKit.row(host);
        row.setPadding(UiKit.dp(host, 16 * n.depth), 0, 0, 0);
        row.setAlpha(n.state.equals("todo") ? 0.6f : 1f);
        row.addView(UiKit.text(host, n.mark(), 16, tint(p, n.state), true), UiKit.lp(UiKit.dp(host, 22), -2, 0, 0, 0, 0));
        LinearLayout body = UiKit.column(host);
        TextView head = UiKit.text(host, n.id, 14, p.text, true);
        head.setTextIsSelectable(true);
        body.addView(head);
        RoutineNotes.line(host, body, n.kindLine(), p.muted);
        RoutineNotes.line(host, body, n.facts, p.muted);
        RoutineNotes.line(host, body, n.what, p.text);
        RoutineNotes.line(host, body, n.error, p.bad);
        if (n.hasOutput() && c.runJson != null) RoutineFlowOutput.add(host, p, body, c, n, go, redraw);
        row.addView(body, new LinearLayout.LayoutParams(0, -2, 1));
        b.addView(row, UiKit.wide(host, 8));
    }
}
