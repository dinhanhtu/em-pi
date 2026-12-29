package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;

/**
 * The key row of the pane page's message box (web Composer keyRow): a Keys toggle for the box's tools and the row under it, kept per
 * pane. Shut by default and left as the person set it; shutting it disarms Ctrl and Alt, since a typed letter is then only a letter.
 */
final class PaneKeysDock {
    static final String OPEN_FLAG = "pane-keys-open";

    private final Activity host;
    private final boolean shell;
    private final PaneKeysMods mods;
    private final Runnable keySent;
    private final Button toggle;
    private final LinearLayout holder;
    private Palette p;
    private PaneKeysRow row;
    private String paneId;

    /** `shell` gives the row a shell's extra keys and sends them to /termkey, as for a pane with no agent. */
    PaneKeysDock(Activity host, Palette p, PaneKeysMods mods, boolean shell, Runnable keySent) {
        this.host = host;
        this.p = p;
        this.shell = shell;
        this.mods = mods;
        this.keySent = keySent;
        toggle = PaneKeysButtons.key(host, p, "Keys", null);
        toggle.setTypeface(Typeface.DEFAULT_BOLD);
        toggle.setMinHeight(UiKit.dp(host, 40));
        toggle.setMinimumHeight(UiKit.dp(host, 40));
        toggle.setPadding(UiKit.dp(host, 16), 0, UiKit.dp(host, 16), 0);
        toggle.setOnClickListener(v -> {
            boolean on = !open();
            PaneListPrefs.setFlag(host, OPEN_FLAG, on);
            if (!on) mods.clear();
            show();
        });
        holder = UiKit.column(host);
        UsageTouch.keyboard(holder);
        show();
    }

    /** The Keys button, for the box's tools row. */
    View toggle() {
        // A shell box built again for a new look takes the button into its new tools row.
        if (toggle.getParent() instanceof ViewGroup) ((ViewGroup) toggle.getParent()).removeView(toggle);
        return toggle;
    }

    /** The row's place under the box. */
    View view() {
        return holder;
    }

    /** The box now writes to pane `id`: its keys go there. */
    void pane(String id) {
        if (id.equals(paneId)) return;
        paneId = id;
        if (row != null) row.release();
        row = new PaneKeysRow(host, p, id, shell, mods, keySent);
        show();
    }

    /** The row of the pane now shown, or null before the first pane. */
    PaneKeysRow row() {
        return row;
    }

    void relook(Palette next) {
        p = next;
        if (row != null) row.relook(next);
        show();
    }

    /** The box is gone: the shared Ctrl and Alt no longer have a row to light. */
    void release() {
        if (row != null) row.release();
    }

    /**
     * The text of the box went from `before` to `after`: with Ctrl or Alt armed, a lone typed letter is sent as that chord (true), and the
     * caller takes the letter back out of the box.
     */
    boolean typed(String before, String after) {
        if (row == null || !open() || !mods.any()) return false;
        String letter = PaneKeysLogic.typedChar(before, after);
        return !letter.isEmpty() && row.chord(letter);
    }

    private boolean open() {
        return PaneListPrefs.flag(host, OPEN_FLAG, false);
    }

    private void show() {
        boolean on = open();
        PaneKeysButtons.style(host, p, toggle, on, 999);
        toggle.setContentDescription(on ? "Hide the key row" : "Show the key row, saved messages and recent commands");
        holder.removeAllViews();
        if (on && row != null) holder.addView(row.view());
        holder.setVisibility(on && row != null ? View.VISIBLE : View.GONE);
    }
}
