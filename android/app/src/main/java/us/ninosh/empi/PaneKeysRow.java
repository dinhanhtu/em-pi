package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;

/**
 * The quick keys of the pane page (web QuickKeys, and TermKeys with `shellExtras`): one row that scrolls sideways with the drag key,
 * Pad, Esc, Tab, sticky Ctrl and Alt and a more key that opens the rest; a shell adds punctuation, Ctrl letters and F-keys. Ctrl and
 * Alt are armed by a tap and apply to the next key, or to a letter typed in the message box ({@link #chord}). Keys go to
 * /api/panes/&lt;id&gt;/key for an agent and to /termkey for a shell. A tap never takes focus, so the phone keyboard stays open.
 */
final class PaneKeysRow {
    static final String PAD_FLAG = "pane-key-pad";
    static final String MORE_FLAG = "pane-more-keys";

    private final Activity host;
    private final String paneId;
    private final boolean shell;
    private final PaneKeysMods mods;
    private final Runnable onSent;
    private final Runnable modsChanged = this::paint;
    private final LinearLayout root;
    private final TextView error;
    private final LinearLayout padHolder;
    private final HorizontalScrollView scroll;
    private final LinearLayout strip;
    private final LinearLayout tail;
    private Palette p;
    private Button ctrl;
    private Button alt;

    /** Own Ctrl and Alt. `onSent` runs after the pane took a key, so the screen above can follow what it did. */
    PaneKeysRow(Activity host, Palette p, String paneId, boolean shellExtras, Runnable onSent) {
        this(host, p, paneId, shellExtras, new PaneKeysMods(), onSent);
    }

    /** Ctrl and Alt shared with `mods` (the message box beside the row). */
    PaneKeysRow(Activity host, Palette p, String paneId, boolean shellExtras, PaneKeysMods mods, Runnable onSent) {
        this.host = host;
        this.p = p;
        this.paneId = paneId;
        this.shell = shellExtras;
        this.mods = mods;
        this.onSent = onSent;
        root = UiKit.column(host);
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        error.setContentDescription("Key error");
        padHolder = UiKit.column(host);
        scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        strip = UiKit.row(host);
        scroll.addView(strip);
        tail = UiKit.row(host);
        root.addView(error, UiKit.wide(host, 4));
        root.addView(padHolder, UiKit.wide(host, 4));
        root.addView(scroll, UiKit.wide(host, 4));
        mods.listen(modsChanged);
        build();
    }

    View view() {
        return root;
    }

    PaneKeysMods mods() {
        return mods;
    }

    /** Chips that ride at the end of the row, after the keys (the shell's recent commands). */
    LinearLayout tail() {
        return tail;
    }

    /** Scrolls the row so `v`, a direct child of it, is the first thing in view. */
    void reveal(View v) {
        scroll.post(() -> scroll.smoothScrollTo(Math.max(0, v.getLeft() - UiKit.dp(host, 8)), 0));
    }

    /** The row is gone: stop listening to the shared Ctrl and Alt. */
    void release() {
        mods.unlisten(modsChanged);
    }

    void relook(Palette next) {
        p = next;
        error.setTextColor(next.bad);
        build();
    }

    /** A letter typed with Ctrl or Alt armed: sent as that chord when one fits it (true), else left to the box (false). */
    boolean chord(String typed) {
        String combo = mods.apply(typed);
        if (combo.equals(typed)) return false;
        send(combo);
        return true;
    }

    private void send(String key) {
        post(PaneKeysLogic.keyBody(key));
    }

    private void post(String body) {
        mods.clear();
        fail(null);
        String path = PaneKeysLogic.path(paneId, shell);
        Bg.run(host, () -> NativeApi.post(host, path, body), (v, e) -> {
            if (e != null) fail(ComposeSend.error(e));
            else onSent.run();
        });
    }

    private void fail(String message) {
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null || message.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private Button key(String label, String description, String key) {
        Button b = PaneKeysButtons.key(host, p, label, description);
        PaneKeysButtons.press(b, key, mods::apply, this::send);
        return b;
    }

    private Button arm(String label, Runnable toggle) {
        Button b = PaneKeysButtons.key(host, p, label, null);
        b.setOnClickListener(v -> toggle.run());
        return b;
    }

    private void build() {
        strip.removeAllViews();
        padHolder.removeAllViews();
        boolean pad = PaneListPrefs.flag(host, PAD_FLAG, false);
        boolean more = PaneListPrefs.flag(host, MORE_FLAG, false);
        if (pad) padHolder.addView(PaneKeysPad.create(host, p, mods::apply, this::send));
        padHolder.setVisibility(pad ? View.VISIBLE : View.GONE);
        strip.addView(PaneKeysArrow.create(host, p, this::send), PaneKeysButtons.gap(host));
        Button padKey = PaneKeysButtons.key(host, p, "Pad", "Key pad");
        PaneKeysButtons.style(host, p, padKey, pad);
        padKey.setOnClickListener(v -> {
            PaneListPrefs.setFlag(host, PAD_FLAG, !pad);
            build();
        });
        strip.addView(padKey, PaneKeysButtons.gap(host));
        for (PaneKeysLogic.Key k : PaneKeysLogic.KEYS) strip.addView(key(k.label, k.name, k.key), PaneKeysButtons.gap(host));
        ctrl = arm("Ctrl", () -> mods.set(!mods.ctrl(), mods.alt()));
        alt = arm("Alt", () -> mods.set(mods.ctrl(), !mods.alt()));
        strip.addView(ctrl, PaneKeysButtons.gap(host));
        strip.addView(alt, PaneKeysButtons.gap(host));
        Button dots = PaneKeysButtons.key(host, p, "\u22ef", "More keys");
        PaneKeysButtons.style(host, p, dots, more);
        dots.setOnClickListener(v -> {
            PaneListPrefs.setFlag(host, MORE_FLAG, !more);
            build();
            if (!more) reveal(dots);
        });
        strip.addView(dots, PaneKeysButtons.gap(host));
        if (more) {
            for (PaneKeysLogic.Key k : PaneKeysLogic.AFTER_MODS) strip.addView(key(k.label, k.name, k.key), PaneKeysButtons.gap(host));
            for (PaneKeysLogic.Key k : PaneKeysLogic.MORE) strip.addView(key(k.label, k.name, k.key), PaneKeysButtons.gap(host));
            if (shell) addShellExtras();
        }
        strip.addView(tail);
        paint();
    }

    /** What a shell needs and a phone keyboard lacks: punctuation that hides behind the symbols page, Ctrl letters and F-keys. */
    private void addShellExtras() {
        for (char c : PaneKeysLogic.SYMBOLS.toCharArray()) {
            String s = String.valueOf(c);
            Button b = PaneKeysButtons.key(host, p, s, "Type " + s);
            b.setOnClickListener(v -> post(PaneKeysLogic.textBody(s)));
            strip.addView(b, PaneKeysButtons.gap(host));
        }
        for (String k : PaneKeysLogic.CTRL) {
            Button b = PaneKeysButtons.key(host, p, "^" + k.substring(2).toUpperCase(Locale.ROOT), PaneKeysLogic.ctrlName(k));
            b.setOnClickListener(v -> post(PaneKeysLogic.keyBody(k)));
            strip.addView(b, PaneKeysButtons.gap(host));
        }
        for (int i = 1; i <= PaneKeysLogic.F_KEYS; i++) {
            String k = "F" + i;
            Button b = PaneKeysButtons.key(host, p, k, null);
            b.setOnClickListener(v -> post(PaneKeysLogic.keyBody(k)));
            strip.addView(b, PaneKeysButtons.gap(host));
        }
    }

    /** Ctrl and Alt show what is armed. */
    private void paint() {
        PaneKeysButtons.style(host, p, ctrl, mods.ctrl());
        ctrl.setContentDescription(mods.ctrl() ? "Ctrl for the next key, armed" : "Ctrl for the next key");
        PaneKeysButtons.style(host, p, alt, mods.alt());
        alt.setContentDescription(mods.alt() ? "Alt for the next key, armed" : "Alt for the next key");
    }
}
