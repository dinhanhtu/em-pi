package us.ninosh.empi;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/**
 * A pane's pending notification on a full screen (web/src/ui/AttentionPopup.tsx), opened by the "needs you" chip of a card so
 * every approval and question option fits. The header's arrows and a sideways swipe walk to the pane before or after in the
 * list; with "Next after send" on, an answer or message goes on to the next pane instead of closing.
 */
final class AttentionPopup {
    /** What the popup needs from the list around it. */
    interface Host {
        /** The pane as the last read of the list has it; null once it is gone. */
        PaneInfo pane(String id);

        /** The panes the list shows, in its order, that an agent runs in. */
        List<String> walk();

        /** Shows the pane in the dashboard. */
        void open(String id);

        /** Something was sent or answered: read the list again now. */
        void changed();
    }

    private final Activity host;
    private final Palette p;
    private final Host cb;
    private Dialog dialog;
    private LinearLayout head;
    private LinearLayout tools;
    private LinearLayout slot;
    private ScrollView scroll;
    private AttentionBody body;
    private String id;

    AttentionPopup(Activity host, Palette p, Host cb) {
        this.host = host;
        this.p = p;
        this.cb = cb;
    }

    /** Shows the popup for this pane, or moves an open one to it. */
    void show(String paneId) {
        if (cb.pane(paneId) == null) return;
        if (dialog == null) create();
        load(paneId);
    }

    void dismiss() {
        if (dialog != null) dialog.dismiss();
    }

    /** The list was read again: the pane in view follows it. One that closed moves the popup on, or ends it. */
    void refresh(long now) {
        if (dialog == null) return;
        PaneInfo pane = cb.pane(id);
        if (pane != null) {
            body.update(pane, now);
            drawHead(pane);
            return;
        }
        List<String> walk = cb.walk();
        String to = PaneWalk.neighbour(walk, id, 1);
        if (to == null) to = PaneWalk.neighbour(walk, id, -1);
        if (to != null && cb.pane(to) != null) load(to);
        else dismiss();
    }

    private void create() {
        Dialog d = new Dialog(host, android.R.style.Theme_Material_NoActionBar);
        LinearLayout root = UiKit.column(host);
        root.setBackgroundColor(p.bg);
        head = UiKit.column(host);
        int pad = UiKit.dp(host, 12);
        head.setPadding(pad, pad, pad, pad / 2);
        root.addView(head);
        tools = UiKit.row(host);
        tools.setPadding(pad, 0, pad, pad / 2);
        root.addView(tools);
        PaneListSwipe swipe = new PaneListSwipe(host, this::step);
        scroll = new ScrollView(host);
        scroll.setFillViewport(false);
        slot = UiKit.column(host);
        slot.setPadding(pad, pad / 2, pad, pad);
        scroll.addView(slot, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        swipe.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(swipe, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        d.setContentView(root);
        d.setOnDismissListener(x -> {
            if (body != null) body.release();
            body = null;
            dialog = null;
        });
        Window w = d.getWindow();
        if (w != null) {
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            w.setBackgroundDrawable(new ColorDrawable(p.bg));
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
            if (Build.VERSION.SDK_INT >= 30) {
                w.setDecorFitsSystemWindows(false);
                WindowInsetsController c = w.getInsetsController();
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                if (c != null) c.setSystemBarsAppearance(p.dark ? 0 : light, light);
            }
        }
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        dialog = d;
        d.show();
    }

    private void load(String paneId) {
        if (body != null) body.release();
        id = paneId;
        slot.removeAllViews();
        body = new AttentionBody(host, p, new AttentionBody.Out() {
            @Override
            public void done() {
                finished();
            }

            @Override
            public void statusChanged() {
                PaneInfo pane = cb.pane(id);
                if (pane != null) drawHead(pane);
            }
        });
        slot.addView(body.view);
        PaneInfo pane = cb.pane(paneId);
        body.update(pane, System.currentTimeMillis());
        drawHead(pane);
        scroll.scrollTo(0, 0);
    }

    /** An answer or message went through: on to the next pane when the person chose that, else back to the list. */
    private void finished() {
        cb.changed();
        String to = PaneListPrefs.flag(host, PaneListPrefs.NEXT_AFTER_SEND, false) ? PaneWalk.neighbour(cb.walk(), id, 1) : null;
        if (to != null && cb.pane(to) != null) load(to);
        else dismiss();
    }

    private void step(int by) {
        String to = PaneWalk.neighbour(cb.walk(), id, by);
        if (to != null && cb.pane(to) != null) load(to);
    }

    private void drawHead(PaneInfo pane) {
        head.removeAllViews();
        LinearLayout top = UiKit.row(host);
        top.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout names = UiKit.column(host);
        TextView title = UiKit.text(host, pane.title(), 18, p.text, true);
        title.setSingleLine();
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        names.addView(title);
        if (pane.target != null && !pane.target.isEmpty()) {
            TextView target = UiKit.text(host, pane.target, 13, p.muted, false);
            target.setSingleLine();
            target.setEllipsize(android.text.TextUtils.TruncateAt.END);
            names.addView(target);
        }
        top.addView(names, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        int gap = UiKit.dp(host, 6);
        if (pane.agent != null) top.addView(UiKit.chip(host, p, pane.agent, p.agent(pane.agent), false), UiKit.lp(-2, -2, gap, 0, 0, 0));
        top.addView(UiKit.chip(host, p, PaneOrder.statusLabel(pane, body.approvalOpen()), p.state(pane.status), pane.needsYou()), UiKit.lp(-2, -2, gap, 0, 0, 0));
        Button close = UiKit.button(host, p, "\u00d7", UiKit.PLAIN, v -> dismiss());
        close.setMinWidth(UiKit.dp(host, 44));
        close.setContentDescription("Close popup");
        top.addView(close, UiKit.lp(-2, -2, gap, 0, 0, 0));
        head.addView(top);
        drawTools();
    }

    private void drawTools() {
        tools.removeAllViews();
        List<String> walk = cb.walk();
        String before = PaneWalk.neighbour(walk, id, -1);
        String after = PaneWalk.neighbour(walk, id, 1);
        if (before != null) tools.addView(tool("\u2039 Previous", "Previous pane", v -> step(-1)));
        if (after != null) tools.addView(tool("Next \u203a", "Next pane", v -> step(1)));
        tools.addView(tool("Open", "Open the pane in the dashboard", v -> {
            String open = id;
            dismiss();
            cb.open(open);
        }));
        if (walk.size() > 1) {
            boolean on = PaneListPrefs.flag(host, PaneListPrefs.NEXT_AFTER_SEND, false);
            Button next = UiKit.button(host, p, "Next after send", on ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
                PaneListPrefs.setFlag(host, PaneListPrefs.NEXT_AFTER_SEND, !PaneListPrefs.flag(host, PaneListPrefs.NEXT_AFTER_SEND, false));
                drawTools();
            });
            next.setContentDescription("After a message is sent or a prompt answered, open the next pane of the list");
            tools.addView(next, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        }
    }

    private Button tool(String label, String description, View.OnClickListener onClick) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, onClick);
        b.setContentDescription(description);
        b.setLayoutParams(UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 6), 0));
        return b;
    }
}
