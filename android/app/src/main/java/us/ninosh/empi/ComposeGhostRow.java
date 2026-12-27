package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;

/**
 * What the agent suggests you say next (web PaneList's ghost row and SendUndo): one tap sends it after a four second window to
 * take it back; Edit puts it in the card's box instead. Only a suggestion not already sent, and only while the agent is idle.
 */
final class ComposeGhostRow implements PaneSection {
    private final Activity host;
    private final Palette p;
    private final ComposeBox box;
    private final Runnable changed;
    private final LinearLayout root;
    private final Runnable redraw = this::render;
    private PaneInfo pane;
    private String ghost;

    /** `changed`: a send went through, so the card should read the pane again (called on the main thread). */
    ComposeGhostRow(Activity host, Palette p, ComposeBox box, Runnable changed) {
        this.host = host;
        this.p = p;
        this.box = box;
        this.changed = changed;
        root = UiKit.column(host);
        ComposeUndo.shared().listen(redraw);
    }

    /** The card is gone: stop listening to the shared undo list. */
    void release() {
        ComposeUndo.shared().unlisten(redraw);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo next, long now) {
        pane = next;
        String g = next.raw.optString("ghost", "");
        boolean idle = next.raw.has("busy") ? !next.raw.optBoolean("busy") : !"working".equals(next.status);
        ghost = !g.isEmpty() && !next.raw.isNull("ghost") && idle && !ComposeGhost.wasSent(next.id, g, now) ? g : null;
        render();
    }

    private void render() {
        root.removeAllViews();
        if (pane == null) return;
        boolean waiting = false;
        for (ComposeUndo.Send s : ComposeUndo.shared().of(pane.id)) {
            root.addView(strip(s), UiKit.wide(host, 6));
            waiting |= !s.failed;
        }
        if (ghost == null || waiting) return;
        LinearLayout row = UiKit.row(host);
        Button send = UiKit.button(host, p, "\u21b5 " + ghost, UiKit.PRIMARY, v -> sendGhost());
        send.setContentDescription("Send the suggested message: " + ghost);
        send.setAllCaps(false);
        Button edit = UiKit.button(host, p, "Edit", UiKit.PLAIN, v -> box.suggest(ComposeGhost.suggestion(ghost)));
        edit.setContentDescription("Edit the suggested message before sending it");
        row.addView(send, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        row.addView(edit, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        root.addView(row, UiKit.wide(host, 6));
    }

    private void sendGhost() {
        String id = pane.id;
        String text = ghost;
        ComposeUndo.shared().queue(id, pane.title(), text, () -> {
            try {
                NativeApi.post(host, ComposeSend.path(id, "send"), ComposeSend.sendBody(text));
            } catch (IOException e) {
                // The strip shows this text, so it has to be the readable one.
                throw new IOException(ComposeSend.error(e), e);
            }
            ComposeGhost.markSent(id, text, System.currentTimeMillis());
            host.runOnUiThread(changed);
        }, ComposeUndo.UNDO_MS);
    }

    private View strip(ComposeUndo.Send s) {
        LinearLayout row = UiKit.row(host);
        TextView t = UiKit.text(host, s.failed ? "Could not send to " + s.name + ": " + s.error : "Sending to " + s.name + ": " + s.text, 13, s.failed ? p.bad : p.text, false);
        row.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        if (!s.failed) row.addView(UiKit.button(host, p, "Now", UiKit.PLAIN, v -> ComposeUndo.shared().now(s.id)));
        row.addView(UiKit.button(host, p, s.failed ? "Dismiss" : "Undo", UiKit.PLAIN, v -> ComposeUndo.shared().drop(s.id)));
        return row;
    }
}
