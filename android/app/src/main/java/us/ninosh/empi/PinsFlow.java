package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

/** The all-sessions pin list and, over it, the session of a tapped pin read at that message with a way back to the list. */
final class PinsFlow {
    private final Activity host;
    private final PinsScreen list;
    private final FrameLayout view;
    private Palette p;
    private LinearLayout reader;
    private PaneTxView tx;
    private boolean shown;

    PinsFlow(Activity host, Palette p, Runnable exit) {
        this.host = host;
        this.p = p;
        list = new PinsScreen(host, p, exit, this::read);
        view = new FrameLayout(host);
        view.addView(list.view());
    }

    View view() {
        return view;
    }

    void show() {
        shown = true;
        if (tx != null) tx.show();
        else list.show();
    }

    void hide() {
        shown = false;
        list.hide();
        if (tx != null) tx.hide();
    }

    /** Undoes one step: the reader's own panels and links first, then the reader itself; false when the list is all that is left. */
    boolean back() {
        if (tx != null && tx.back()) return true;
        if (tx == null) return false;
        closeReader();
        return true;
    }

    void relook(Palette next) {
        p = next;
        list.relook(next);
        if (tx == null) return;
        tx.relook(next);
        reader.removeViewAt(0);
        reader.addView(bar(), 0);
    }

    void release() {
        closeReader();
    }

    private void read(String id, String hit, long at) {
        list.hide();
        // A glass page is clear, so a list left in place shows through the reader's bubbles.
        list.view().setVisibility(View.GONE);
        tx = new PaneTxView(host, p, null, null);
        reader = UiKit.column(host);
        reader.setBackgroundColor(p.page);
        reader.addView(bar());
        reader.addView(tx.view(), new LinearLayout.LayoutParams(-1, 0, 1));
        view.addView(reader, new FrameLayout.LayoutParams(-1, -1));
        tx.openAt(id, hit, at);
        if (shown) tx.show();
    }

    private View bar() {
        LinearLayout bar = UiKit.row(host);
        int pad = UiKit.dp(host, 8);
        bar.setPadding(pad, pad, pad, pad / 2);
        Button back = UiKit.button(host, p, "\u2039 Pinned", UiKit.PLAIN, v -> closeReader());
        back.setContentDescription("Back to the pinned list");
        bar.addView(back);
        return bar;
    }

    private void closeReader() {
        if (tx == null) return;
        tx.release();
        view.removeView(reader);
        tx = null;
        reader = null;
        list.view().setVisibility(View.VISIBLE);
        if (shown) list.show();
    }
}
