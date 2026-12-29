package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * "Later" under a pane card: the messages kept for this pane to be typed in once their time has come and the agent has been
 * idle a few seconds (never over a question), with a form to add one at a chosen time. The server keeps them, so they go out
 * with the phone switched off. The list is read for all cards by {@link PaneQueueFeed}. A card shows the button only while
 * something is kept (the message box's clock keeps one); the pane page has its own toggle.
 */
final class PaneQueuePanel implements PaneSection {
    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private final Button toggle;
    private final LinearLayout body;
    private final LinearLayout list;
    private final TextView error;
    private final PaneQueueForm form;
    private final Runnable redraw = this::render;
    private PaneInfo pane;
    private boolean open;
    private boolean outsideToggle;

    PaneQueuePanel(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        toggle = UiKit.button(host, p, "Later \u25be", UiKit.PLAIN, v -> {
            open = !open;
            if (open) PaneQueueFeed.refresh(host, System.currentTimeMillis(), true, true);
            render();
        });
        form = new PaneQueueForm(host, p, () -> PaneQueueFeed.refresh(host, System.currentTimeMillis(), true, true));
        list = UiKit.column(host);
        error = UiKit.text(host, "", 13, p.bad, false);
        body = UiKit.column(host);
        body.addView(form.view());
        body.addView(error, UiKit.wide(host, 4));
        body.addView(list, UiKit.wide(host, 6));
        root.addView(toggle);
        root.addView(body);
        PaneQueueFeed.listen(redraw);
    }

    /** The pane page opens and shuts the panel from its Settings chip, so the panel's own button goes. */
    void useOutsideToggle() {
        outsideToggle = true;
        toggle.setVisibility(View.GONE);
    }

    boolean isOpen() {
        return open;
    }

    void setOpen(boolean on) {
        open = on;
        if (open) PaneQueueFeed.refresh(host, System.currentTimeMillis(), true, true);
        render();
    }

    /** The card is gone: stop listening to the shared feed. */
    void release() {
        PaneQueueFeed.unlisten(redraw);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo next, long now) {
        pane = next;
        root.setVisibility(next.agent == null ? View.GONE : View.VISIBLE);
        PaneQueueFeed.refresh(host, now, open, false);
        render();
    }

    private void render() {
        if (pane == null) return;
        List<PaneQueueFeed.Item> items = PaneQueueFeed.of(pane.id);
        toggle.setText((open ? "Later \u25b4" : "Later \u25be") + (items.isEmpty() ? "" : " (" + items.size() + ")"));
        if (!outsideToggle) toggle.setVisibility(items.isEmpty() && !open ? View.GONE : View.VISIBLE);
        body.setVisibility(open ? View.VISIBLE : View.GONE);
        if (!open) return;
        form.update(pane.id, System.currentTimeMillis());
        String why = PaneQueueFeed.error();
        error.setText(why == null ? "" : why);
        error.setVisibility(why == null ? View.GONE : View.VISIBLE);
        list.removeAllViews();
        long now = System.currentTimeMillis();
        for (PaneQueueFeed.Item q : items) {
            LinearLayout row = UiKit.row(host);
            LinearLayout words = UiKit.column(host);
            words.addView(UiKit.text(host, (q.pictures > 0 ? "\uD83D\uDCCE" + q.pictures + " " : "") + q.text, 14, p.text, false));
            words.addView(UiKit.text(host, PaneQueueTime.dueLabel(q.notBefore, q.createdAt, now, Locale.getDefault(), TimeZone.getDefault()), 12, p.muted, false));
            row.addView(words, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(UiKit.button(host, p, "Edit", UiKit.PLAIN, v -> edit(q)));
            row.addView(UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> cancel(q, null)));
            list.addView(row, UiKit.wide(host, 4));
        }
    }

    private void cancel(PaneQueueFeed.Item q, Runnable then) {
        error.setVisibility(View.GONE);
        Bg.run(host, () -> NativeApi.post(host, "/api/queued/" + q.id + "/cancel", "{}"), (v, e) -> {
            if (e != null) {
                error.setText(ComposeSend.error(e));
                error.setVisibility(View.VISIBLE);
            } else if (then != null) then.run();
            PaneQueueFeed.refresh(host, System.currentTimeMillis(), true, true);
        });
    }

    /** Takes the message back out and puts its words and time in the form, after asking if that would lose a draft or its pictures. */
    private void edit(PaneQueueFeed.Item q) {
        long now = System.currentTimeMillis();
        Runnable go = () -> cancel(q, () -> form.fill(q.text, PaneQueueTime.queuedClock(q.notBefore, q.createdAt, now, TimeZone.getDefault())));
        String prompt = PaneQueueTime.editPrompt(form.draft(), q.pictures);
        if (prompt == null) {
            go.run();
            return;
        }
        new AlertDialog.Builder(host).setMessage(prompt)
                .setPositiveButton("Continue", (d, w) -> go.run())
                .setNegativeButton("Keep editing", null).show();
    }
}
