package us.ninosh.empi;

import android.app.Activity;
import android.content.Context;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The composer of a pane with no agent (web Composer with `shell`, over TermKeys): one command box, whose line goes to /termkey
 * and is run by the shell, with the key row (symbols, Ctrl letters, F-keys) and the commands run lately under it. The box keeps a
 * draft per pane and ghosts the commands run before. `onFollow` runs after the pane took a key or a command, so the screen above
 * can scroll to and reload what it did.
 */
final class PaneKeysShell {
    private final Activity host;
    private final Runnable onFollow;
    private final ComposeStore store;
    private final PaneKeysMods mods = new PaneKeysMods();
    private final PaneKeysDock dock;
    private final LinearLayout root;
    private Palette p;
    private TextView error;
    private TextView hit;
    private ComposeField field;
    private Button run;
    private PaneKeysHistory history;
    private PaneKeysRecent recent;
    private String paneId;
    private String before = "";
    private String notice;
    private boolean quiet;
    private boolean busy;

    PaneKeysShell(Activity host, Palette p, Runnable onFollow) {
        this.host = host;
        this.p = p;
        this.onFollow = onFollow;
        store = new ComposeStore(host);
        dock = new PaneKeysDock(host, p, mods, true, onFollow);
        root = UiKit.column(host);
        build("");
    }

    View view() {
        return root;
    }

    /** The pane this composer writes to; its draft comes back when the pane changes. */
    void update(PaneInfo pane, long now) {
        if (pane.id.equals(paneId)) return;
        paneId = pane.id;
        PaneKeysRow old = dock.row();
        dock.pane(pane.id);
        if (dock.row() != old) bindRecent();
        quietly(() -> field.setText(store.draft("cmd:" + pane.id, now)));
        field.setSelection(field.getText().length());
    }

    void relook(Palette next) {
        p = next;
        dock.relook(next);
        if (recent != null) recent.relook(next);
        build(field.getText().toString());
    }

    void release() {
        dock.release();
    }

    /** Builds the box, which holds its colours from construction, so a new look builds it again with the text it had. */
    private void build(String text) {
        root.removeAllViews();
        error = UiKit.text(host, notice == null ? "" : notice, 13, p.bad, false);
        error.setVisibility(notice == null ? View.GONE : View.VISIBLE);
        hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setVisibility(View.GONE);
        field = new ComposeField(host, p, "Run a command");
        if (PaneMini.on(host)) field.compact();
        field.setContentDescription("Command to run");
        history = new PaneKeysHistory(host, field, "/api/console/history", "commands");
        run = UiKit.button(host, p, "Send", UiKit.PRIMARY, v -> send());
        run.setEnabled(!busy);
        field.onHit(() -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        });
        hit.setOnClickListener(v -> field.accept());
        field.changed(this::typed);
        LinearLayout line = UiKit.row(host);
        line.addView(field, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        line.addView(run, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 6), 0, 0, 0));
        LinearLayout tools = UiKit.row(host);
        tools.addView(dock.toggle());
        root.addView(error, UiKit.wide(host, 4));
        root.addView(hit, UiKit.wide(host, 4));
        root.addView(line, UiKit.wide(host, 6));
        root.addView(tools, UiKit.wide(host, 6));
        root.addView(dock.view(), UiKit.wide(host, 6));
        quietly(() -> field.setText(text));
        field.setSelection(text.length());
        if (recent != null) history.local(recent.commands());
    }

    private void bindRecent() {
        recent = new PaneKeysRecent(host, p, dock.row(), this::fill);
        history.local(recent.commands());
    }

    /** A recent command picked: into the box to edit, and the cursor there. */
    private void fill(String command) {
        quietly(() -> field.setText(command));
        field.setSelection(command.length());
        field.requestFocus();
    }

    private void quietly(Runnable change) {
        quiet = true;
        change.run();
        quiet = false;
    }

    private void typed() {
        String text = field.getText().toString();
        String was = before;
        before = text;
        if (!quiet && dock.typed(was, text)) {
            // The letter went to the shell as a chord: the box keeps what it had.
            quietly(() -> field.setText(was));
            field.setSelection(was.length());
            return;
        }
        if (paneId != null) store.saveDraft("cmd:" + paneId, text, System.currentTimeMillis());
        history.typed(text);
    }

    private void say(String message) {
        notice = message;
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null ? View.GONE : View.VISIBLE);
    }

    private void send() {
        String line = field.getText().toString().trim();
        if (busy || paneId == null || line.isEmpty()) return;
        String id = paneId;
        busy = true;
        run.setEnabled(false);
        say(null);
        Bg.run(host, () -> NativeApi.post(host, ComposeSend.path(id, "termkey"), PaneKeysLogic.lineBody(line)), (v, e) -> {
            busy = false;
            run.setEnabled(true);
            if (e != null) {
                say(ComposeSend.error(e));
                return;
            }
            recent.remember(line);
            history.local(recent.commands());
            // The command is out: a phone's keyboard would only hide the output it made.
            if (id.equals(paneId)) field.setText("");
            InputMethodManager imm = (InputMethodManager) host.getSystemService(Context.INPUT_METHOD_SERVICE);
            imm.hideSoftInputFromWindow(field.getWindowToken(), 0);
            onFollow.run();
        });
    }
}
