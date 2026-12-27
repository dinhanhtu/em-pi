package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

/**
 * The pane page's tools under the header (the "pane-tools" of web/src/views/PaneView.tsx): the walk arrows and the places
 * beside a Settings chip that opens the rarer ones. It draws what {@link State} says and tells {@link Actions} what was tapped.
 */
final class PaneScreenTray {
    /** What the tray shows; the page fills one in whenever something changes. */
    static final class State {
        boolean more;
        boolean settings;
        boolean agent;
        boolean interactive;
        boolean reading;
        boolean finding;
        boolean watching;
        boolean pinned;
        boolean later;
        int laterCount;
        boolean wrap;
        boolean mini;
        boolean noUsage;
        boolean back;
        boolean next;
        int bump;
        boolean hasPrev;
        boolean hasNext;
        int consoleCount;
        boolean canClear;
        String gitLabel = "Git";
    }

    interface Actions {
        void walk(int by);

        void place(String which);

        void settings(boolean open);

        void flipTranscript();

        void search();

        void notifyWhenDone();

        void later();

        void pin();

        void wrap();

        void mini();

        void usageLog();

        void backAfterSend();

        void nextAfterSend();

        void bump(int to);

        void clear();
    }

    private final Activity host;
    private final Palette p;
    private final Actions actions;
    private final PaneHeadFlow flow;
    private final View nameBox;
    private final View agentControls;

    /** `nameBox` and `agentControls` are the pieces that belong to the page's own state; they are shown in the settings when given. */
    PaneScreenTray(Activity host, Palette p, Actions actions, View nameBox, View agentControls) {
        this.host = host;
        this.p = p;
        this.actions = actions;
        this.nameBox = nameBox;
        this.agentControls = agentControls;
        flow = new PaneHeadFlow(host, 6);
    }

    View view() {
        return flow;
    }

    void update(State s) {
        flow.setVisibility(s.more ? View.VISIBLE : View.GONE);
        // the views owned by the page are taken out before the rebuild, or they would be destroyed with the old buttons
        flow.removeAllViews();
        if (!s.more) return;
        add(s.hasPrev ? "\u2039 Previous" : null, false, v -> actions.walk(-1));
        add(s.hasNext ? "Next \u203a" : null, false, v -> actions.walk(1));
        add(s.consoleCount > 0 ? "Console (" + s.consoleCount + ")" : "Console", s.consoleCount > 0, v -> actions.place("console"));
        add(s.gitLabel, false, v -> actions.place("git"));
        add("Explorer", false, v -> actions.place("explorer"));
        if (!s.settings) {
            add("Settings \u25be", s.pinned || s.later || s.laterCount > 0 || s.finding || s.watching || s.back || s.mini || s.noUsage || s.bump != 0, v -> actions.settings(true));
            return;
        }
        if (s.agent) add(s.reading ? "Screen" : "Transcript", false, v -> actions.flipTranscript());
        if (!s.reading) add(s.finding ? "Close search" : "Search", s.finding, v -> actions.search());
        add(s.watching ? "Notifying" : "Notify", s.watching, v -> actions.notifyWhenDone());
        if (s.interactive) add(s.laterCount > 0 ? "Later (" + s.laterCount + ")" : "Later", s.later || s.laterCount > 0, v -> actions.later());
        add(s.pinned ? "Unpin" : "Pin", s.pinned, v -> actions.pin());
        if (!s.reading) add(s.wrap ? "Fit" : "Wrap", s.wrap, v -> actions.wrap());
        add("Mini", s.mini, v -> actions.mini());
        add(s.noUsage ? "Usage log off" : "Usage log on", s.noUsage, v -> actions.usageLog());
        add("Back after send", s.back && !s.next, v -> actions.backAfterSend());
        add("Next after send", s.back && s.next, v -> actions.nextAfterSend());
        if (nameBox != null) flow.addView(nameBox);
        if (!s.reading) {
            LinearLayout size = UiKit.row(host);
            Button smaller = UiKit.button(host, p, "A\u2212", UiKit.PLAIN, v -> actions.bump(s.bump - 1));
            smaller.setEnabled(s.bump > PaneScreenLogic.MIN_BUMP);
            Button larger = UiKit.button(host, p, "A+", UiKit.PLAIN, v -> actions.bump(s.bump + 1));
            larger.setEnabled(s.bump < PaneScreenLogic.MAX_BUMP);
            smaller.setContentDescription("Smaller text");
            larger.setContentDescription("Larger text");
            size.addView(smaller);
            size.addView(larger);
            if (s.bump != 0) {
                Button reset = UiKit.button(host, p, "Reset", UiKit.PLAIN, v -> actions.bump(0));
                reset.setContentDescription("Default text size");
                size.addView(reset);
            }
            flow.addView(size);
        }
        if (!s.reading && s.canClear) add("Clear", false, v -> actions.clear());
        if (agentControls != null) flow.addView(agentControls);
        Button shut = add("\u00d7", false, v -> actions.settings(false));
        shut.setContentDescription("Close settings");
    }

    /** A null label draws nothing; `on` draws the button filled the way a pressed toggle is. */
    private Button add(String label, boolean on, View.OnClickListener onClick) {
        if (label == null) return null;
        Button b = UiKit.button(host, p, label, on ? UiKit.PRIMARY : UiKit.PLAIN, onClick);
        flow.addView(b);
        return b;
    }
}
