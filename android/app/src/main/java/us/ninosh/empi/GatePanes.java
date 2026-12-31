package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Predicate;

/** What the agents in a routine's project folder are doing now, under its question; a tap on the name opens the pane (web GatePanes.tsx, gatePanes.ts). */
final class GatePanes {
    /** More would push the question itself off a phone screen. */
    static final int SHOWN = 2;

    static final class Live {
        final List<PaneInfo> shown;
        final int more;

        Live(List<PaneInfo> shown, int more) {
            this.shown = shown;
            this.more = more;
        }
    }

    static final Live NONE = new Live(new ArrayList<>(), 0);

    private final Activity host;
    private final Palette p;
    private final Consumer<String> openPane;
    private final LinearLayout box;

    GatePanes(Activity host, Palette p, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.openPane = openPane;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    /** The agents inside `folder` that have something to show, needs-you first; "~" has no path here, so it matches none. */
    static Live live(List<PaneInfo> panes, String folder) {
        if (folder == null || !folder.startsWith("/")) return NONE;
        String root = folder.replaceAll("/+$", "");
        return where(panes, pane -> pane.cwd != null && (pane.cwd.equals(root) || pane.cwd.startsWith(root + "/")));
    }

    /** The same for a project known only by name, as the stats rank it: the folder a pane runs in ends with that name. */
    static Live inProject(List<PaneInfo> panes, String name) {
        return where(panes, pane -> pane.cwd != null && PaneListGroups.projectOf(pane.cwd).equals(name));
    }

    private static Live where(List<PaneInfo> panes, Predicate<PaneInfo> inside) {
        List<PaneInfo> found = new ArrayList<>();
        for (PaneInfo pane : panes) if (pane.agent != null && inside.test(pane) && hasSomething(pane)) found.add(pane);
        List<PaneInfo> sorted = PaneOrder.sort(found);
        int cut = Math.min(SHOWN, sorted.size());
        return new Live(new ArrayList<>(sorted.subList(0, cut)), sorted.size() - cut);
    }

    private static boolean hasSomething(PaneInfo pane) {
        JSONArray jobs = pane.raw.optJSONArray("jobs");
        return PaneHeadBars.worthShowing(pane.raw.optJSONArray("activity"), pane.raw.optBoolean("busy") && pane.raw.optJSONObject("tool") != null)
            || (jobs != null && jobs.length() > 0);
    }

    /** Which panes have a strip to draw, so a screen that redraws only on change can tell when one appears or goes. */
    static String digest(List<PaneInfo> panes) {
        StringBuilder b = new StringBuilder();
        for (PaneInfo pane : panes) if (pane.agent != null && hasSomething(pane)) b.append(pane.id).append(pane.status).append(';');
        return b.toString();
    }

    /** The agents working in the project under its row in the stats, or null when none has anything to show. */
    static View under(Activity host, Palette p, List<PaneInfo> panes, String project, Consumer<String> openPane, long clock) {
        Live now = inProject(panes, project);
        if (now.shown.isEmpty()) return null;
        GatePanes box = new GatePanes(host, p, openPane);
        box.update(now, clock);
        return box.view();
    }

    void update(Live now, long clock) {
        box.removeAllViews();
        box.setVisibility(now.shown.isEmpty() ? View.GONE : View.VISIBLE);
        for (PaneInfo pane : now.shown) {
            TextView name = UiKit.text(host, "@" + pane.title(), 13, p.accentText, true);
            name.setMinHeight(UiKit.dp(host, 44));
            name.setGravity(android.view.Gravity.CENTER_VERTICAL);
            name.setOnClickListener(v -> openPane.accept(pane.id));
            box.addView(name);
            PaneHeadActivity strip = new PaneHeadActivity(host, p, false);
            strip.update(pane, clock);
            box.addView(strip.view(), UiKit.wide(host, 4));
        }
        if (now.more > 0) {
            box.addView(UiKit.text(host, "+" + now.more + " more agent" + (now.more == 1 ? "" : "s") + " in this project", 12, p.muted, false));
        }
    }
}
