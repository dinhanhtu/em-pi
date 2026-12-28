package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;

/**
 * The Inbox's project filter (web Inbox.tsx). Shut it is one button naming the project with what waits there, and in all
 * of them when that is more; a tap lists the projects, and picking one shuts it again.
 */
final class InboxProjectBar {
    private static final String KEY = "em-pi.inbox.project";

    private final Activity host;
    private final Palette p;
    private final LinearLayout box;
    private final Runnable changed;
    private InboxScope scope;
    private List<String> openRoutines = new ArrayList<>();
    private boolean listed;
    private String drawn = "";

    InboxProjectBar(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    /** The project the Inbox shows, or null for all of them. */
    String pick() {
        if (scope == null) return null;
        return InboxScope.validPick(PaneListPrefs.text(host, KEY, InboxScope.ALL), scope.chips());
    }

    /** What the Inbox was last told, so a screen that is not yet loaded filters nothing. */
    boolean shows(String routine) {
        return scope == null || scope.inProject(pick(), routine);
    }

    void update(InboxScope next, List<String> openGateRoutines) {
        scope = next;
        openRoutines = openGateRoutines;
        // the polls arrive every few seconds: buttons are only made again when what they say changed
        StringBuilder sig = new StringBuilder().append(listed).append(pick());
        for (InboxScope.Chip c : next.chips()) sig.append('|').append(c.folder).append(next.attention(c.folder, openGateRoutines));
        String now = sig.append('|').append(next.attention(null, openGateRoutines)).toString();
        if (now.equals(drawn)) return;
        drawn = now;
        draw();
    }

    private void draw() {
        box.removeAllViews();
        List<InboxScope.Chip> chips = scope == null ? new ArrayList<>() : scope.chips();
        box.setVisibility(chips.isEmpty() ? View.GONE : View.VISIBLE);
        if (chips.isEmpty()) return;
        String pick = pick();
        if (!listed) {
            int here = scope.attention(pick, openRoutines);
            int all = scope.attention(null, openRoutines);
            String name = "All";
            for (InboxScope.Chip c : chips) if (pick != null && c.folder.equals(pick)) name = c.name;
            // what waits in the other projects must not hide behind the shut button
            String label = name + (here > 0 ? " \u00b7 " + here : "") + (all > here ? " (" + all + " in all)" : "");
            Button b = UiKit.button(host, p, label + " \u25be", UiKit.PLAIN, v -> {
                listed = true;
                draw();
            });
            b.setContentDescription("Project: " + label);
            box.addView(b, UiKit.wide(host, 0));
            return;
        }
        LinearLayout row = UiKit.row(host);
        row.addView(chip("All", scope.attention(null, openRoutines), pick == null, null));
        for (InboxScope.Chip c : chips) row.addView(chip(c.name, scope.attention(c.folder, openRoutines), c.folder.equals(pick), c.folder));
        Button hide = UiKit.button(host, p, "\u00d7", UiKit.PLAIN, v -> {
            listed = false;
            draw();
        });
        hide.setContentDescription("Hide the projects");
        row.addView(hide);
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.addView(row);
        box.addView(scroll, UiKit.wide(host, 0));
    }

    private View chip(String name, int waiting, boolean on, String folder) {
        Button b = UiKit.button(host, p, name + (waiting > 0 ? " \u00b7 " + waiting : ""), on ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
            PaneListPrefs.setText(host, KEY, folder == null ? InboxScope.ALL : folder);
            listed = false;
            draw();
            changed.run();
        });
        b.setSelected(on);
        return b;
    }
}
