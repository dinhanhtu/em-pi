package us.ninosh.empi;

import android.app.Activity;
import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

/**
 * The message box of a pane card (web Composer): the box with ghost text from recent messages, @project
 * chips, a reply-mode button, attachments (a file, or the camera and recent pictures behind "+"), the wording wand (nine tones and Check),
 * a Later clock, dictation and Send. A
 * refused send keeps the text and shows the server's words. The draft is kept per pane on this phone. On the pane page the box is
 * made with a {@link PaneKeysMods}: it then has a Keys button that opens the quick keys under it ({@link PaneKeysDock}), and a letter
 * typed with Ctrl or Alt armed is sent as that chord instead of landing in the box. {@link #onSent} tells the page a message went out.
 */
final class ComposeBox implements PaneSection, ComposeMic.Out, ComposeSnippets.Use {
    /** What the card gives the box. */
    interface Host {
        /** The id of the permission dialog being shown for this pane, or null. */
        String approvalId();

        /** A write went through: the card should read the pane again. */
        void changed();
    }

    private final Activity host;
    private final Palette p;
    private final Host card;
    /** Put before the pane id in the stored draft's name, so a second box for the same pane (the attention popup) keeps its own text. */
    private final String draftPrefix;
    private final ComposeStore store;
    private final LinearLayout root;
    private final ComposeModeButton modeBtn;
    private final ComposeField field;
    private final Button sendBtn;
    private final TextView hit;
    private final TextView note;
    private final TextView error;
    private final Button later;
    private final Button saved;
    private final Button wand;
    /** Holds the keys toggle and the microphone; hidden when neither is there. */
    private final HorizontalScrollView toolsRow;
    private final ComposeAttach attach;
    private final ComposeTray tray;
    private final StewardAtProjects at;
    private final ComposeSnippets snippets;
    private final ComposeMic mic;
    private final ComposeCheckView check;
    /** Null on a pane card: only the pane page has the key row. */
    private final PaneKeysDock keys;
    private PaneInfo pane;
    private String restoredFor;
    private String before = "";
    /** Set while the box is changed by the code, not by typing: such a change is never a chord. */
    private boolean quiet;
    private Runnable sentListener;
    private String suggested;
    private boolean busy;
    private boolean rewording;

    /** The pane page's compact message box (see {@link PaneMini}). */
    void compact() {
        field.compact();
    }

    ComposeBox(Activity host, Palette p, Host card) {
        this(host, p, card, "");
    }

    ComposeBox(Activity host, Palette p, Host card, String draftPrefix) {
        this(host, p, card, draftPrefix, null, null);
    }

    /** The pane page's box: `mods` is shared with the page, `keySent` runs after a key of the row went through. */
    ComposeBox(Activity host, Palette p, Host card, String draftPrefix, PaneKeysMods mods, Runnable keySent) {
        this.host = host;
        this.p = p;
        this.card = card;
        this.draftPrefix = draftPrefix;
        store = new ComposeStore(host);
        root = UiKit.column(host);
        modeBtn = new ComposeModeButton(host, p, this::pickMode);
        field = new ComposeField(host, p, "");
        field.recent(store.recent());
        field.changed(this::typed);
        sendBtn = UiKit.button(host, p, "Send", UiKit.PRIMARY, v -> tapSend());
        hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setOnClickListener(v -> field.accept());
        field.onHit(() -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        });
        note = UiKit.text(host, "", 12, p.muted, false);
        error = UiKit.text(host, "", 13, p.bad, false);
        attach = new ComposeAttach(host, p, this::buttons);
        tray = new ComposeTray(host, p, attach);
        at = new StewardAtProjects(host, p, next -> {
            field.setText(next);
            field.setSelection(next.length());
            field.requestFocus(); // a tap on a chip must not take the keyboard away
        });
        later = iconButton(R.drawable.ic_clock, "Save for later", v -> defer());
        ComposeWordingMenu menu = new ComposeWordingMenu(host, p, new ComposeWordingMenu.Pick() {
            @Override
            public void reword(String tone) {
                ComposeBox.this.reword(tone, null);
            }

            @Override
            public void check() {
                ComposeBox.this.check.run();
            }

            @Override
            public void toEnglish() {
                ComposeBox.this.reword("neutral", "English");
            }
        });
        wand = iconButton(R.drawable.ic_wand, "Wording: reword or check this message", v -> menu.show(v));
        mic = new ComposeMic(host, p, store, this);
        snippets = new ComposeSnippets(host, p, store, this);
        saved = iconButton(R.drawable.ic_bookmark, "Saved messages", v -> snippets.tap());
        check = new ComposeCheckView(host, p, () -> field.getText().toString(), this::fix);
        field.onCheck(check::run);
        LinearLayout tools = UiKit.row(host);
        Button clip = iconButton(R.drawable.ic_attach, "Attach a picture or file", v -> attach.pick());
        tray.plus().setBackground(null);
        // one dark inset box: the text above, the reply mode at its left and the attach buttons at its right; Send stays outside it
        field.setBackground(null);
        LinearLayout under = UiKit.row(host);
        under.setGravity(Gravity.CENTER_VERTICAL);
        under.setPadding(UiKit.dp(host, 8), 0, UiKit.dp(host, 4), UiKit.dp(host, 6));
        under.addView(modeBtn.view());
        under.addView(new View(host), new LinearLayout.LayoutParams(0, 1, 1f));
        under.addView(saved);
        under.addView(wand);
        under.addView(later);
        under.addView(clip);
        under.addView(tray.plus());
        LinearLayout inputBox = UiKit.column(host);
        inputBox.setBackground(UiKit.shape(host, p.dark ? Palette.mix(0xFF000000, p.surface, 0.4f) : p.sheet, p.border, 1, 22));
        inputBox.addView(field, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        inputBox.addView(under, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        LinearLayout line = UiKit.row(host);
        line.setGravity(Gravity.BOTTOM);
        line.addView(inputBox, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        line.addView(sendBtn, gap());
        keys = mods == null ? null : new PaneKeysDock(host, p, mods, false, keySent);
        // the Keys button sits in the "+" tray, in front of the camera
        if (keys != null) tray.first(keys.toggle());
        tools.addView(mic.view(), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(line, UiKit.wide(host, 6));
        root.addView(hit, UiKit.wide(host, 4));
        root.addView(at.view, UiKit.wide(host, 6));
        root.addView(attach.view());
        root.addView(note, UiKit.wide(host, 4));
        root.addView(error, UiKit.wide(host, 4));
        root.addView(check.list(), UiKit.wide(host, 4));
        toolsRow = new HorizontalScrollView(host);
        toolsRow.setHorizontalScrollBarEnabled(false);
        toolsRow.setOverScrollMode(View.OVER_SCROLL_NEVER);
        toolsRow.addView(tools);
        root.addView(toolsRow, UiKit.wide(host, 6));
        if (keys != null) root.addView(keys.view(), UiKit.wide(host, 6));
        root.addView(tray.view(), UiKit.wide(host, 6));
        root.addView(snippets.list(), UiKit.wide(host, 6));
        hit.setVisibility(View.GONE);
        note.setVisibility(View.GONE);
        error.setVisibility(View.GONE);
    }

    /** The card is gone: stop the microphone if it is listening. */
    void release() {
        mic.release();
        if (keys != null) keys.release();
    }

    /** `r` runs after a message went out (not one kept for later): the page's Back or Next after send. */
    void onSent(Runnable r) {
        sentListener = r;
    }

    private void pickMode(String mode) {
        if (pane != null) store.setMode(pane.id, mode);
        modeBtn.show(mode);
    }

    /** A flat icon-only button of the box's bottom row (the clip, the wand, the clock); `description` is what a screen reader says. */
    private Button iconButton(int drawable, String description, View.OnClickListener onClick) {
        Button b = UiKit.button(host, p, "AA", UiKit.PLAIN, onClick);
        b.setText(UiKit.picture(host, drawable, p.text));
        b.setMinWidth(UiKit.dp(host, 44));
        b.setContentDescription(description);
        b.setBackground(null);
        return b;
    }

    /** The draft in `tone` through the wording helper; it replaces the box's text only if the person has not typed meanwhile. */
    private void reword(String tone, String language) {
        String text = field.getText().toString();
        if (rewording) return;
        if (text.trim().isEmpty()) {
            fail("Type a message to reword first.");
            return;
        }
        rewording = true;
        fail(null);
        say(language != null ? "Translating\u2026" : "Rewording\u2026");
        buttons();
        Bg.run(host, () -> {
            JSONObject body = new JSONObject().put("text", text).put("tone", tone);
            if (language != null) body.put("language", language);
            String reply = new JSONObject(NativeApi.post(host, "/api/wording", body.toString())).optString("text", "");
            if (reply.isEmpty()) throw new NativeApi.Refusal("The wording helper returned nothing.", 0);
            return reply;
        }, (reply, e) -> {
            rewording = false;
            say(null);
            if (reply == null) fail(ComposeSend.error(e));
            else if (!field.getText().toString().equals(text)) fail("The message changed meanwhile, so it was not replaced.");
            else fix(reply);
            buttons();
        });
    }

    private LinearLayout.LayoutParams gap() {
        return UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 6), 0, 0, 0);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public String project() {
        return pane == null ? "" : pane.project();
    }

    @Override
    public List<String> recent() {
        return store.recent();
    }

    @Override
    public void fill(String text) {
        add(text);
    }

    @Override
    public void send(String text) {
        submit(text, Collections.emptyList(), false);
    }

    @Override
    public void text(String words) {
        add(words);
    }

    @Override
    public void error(String message) {
        fail(message);
    }

    @Override
    public void update(PaneInfo next, long now) {
        pane = next;
        root.setVisibility(next.agent == null ? View.GONE : View.VISIBLE);
        if (keys != null) keys.pane(next.id);
        if (!next.id.equals(restoredFor)) {
            restoredFor = next.id;
            quietly(() -> field.setText(store.draft(draftPrefix + next.id, now)));
            check.reset();
            modeBtn.show(store.mode(next.id));
        }
        field.setHint(next.needsYou() ? "Reply to " + next.title() : "Message " + next.title());
        field.recent(store.recent());
        mic.refresh();
        snippets.refresh();
        buttons();
    }

    /** Puts a suggestion from the agent in the box (the ghost row's Edit), if nothing is being written there. */
    void suggest(String text) {
        if (!field.getText().toString().trim().isEmpty() || text == null) return;
        suggested = text;
        quietly(() -> field.setText(text));
        field.setSelection(text.length());
        field.requestFocus();
        buttons();
    }

    boolean empty() {
        return field.getText().toString().trim().isEmpty() && attach.empty();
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
        if (keys != null && !quiet && keys.typed(was, text)) {
            // The letter went to the pane as a chord: the box keeps what it had.
            quietly(() -> field.setText(was));
            field.setSelection(was.length());
            return;
        }
        if (pane != null && pane.id.equals(restoredFor)) store.saveDraft(draftPrefix + pane.id, text, System.currentTimeMillis());
        at.update(text);
        check.typed(text);
        buttons();
    }

    /** A fix from the grammar check: the box now holds `text`, with the caret after it. */
    private boolean fix(String text) {
        quietly(() -> field.setText(text));
        field.setSelection(text.length());
        field.requestFocus();
        return true;
    }

    private void buttons() {
        tray.taken(attach.paths());
        boolean blank = empty();
        sendBtn.setText(pane != null && pane.needsYou() ? "Reply" : "Send");
        sendBtn.setEnabled(!busy && !attach.busy() && !blank);
        later.setVisibility(blank ? View.GONE : View.VISIBLE);
        later.setEnabled(!busy && !attach.busy());
        wand.setVisibility(field.getText().toString().trim().isEmpty() ? View.GONE : View.VISIBLE);
        wand.setEnabled(!rewording);
        toolsRow.setVisibility(mic.view().getVisibility() == View.VISIBLE ? View.VISIBLE : View.GONE);
        boolean same = suggested != null && suggested.equals(field.getText().toString());
        if (same) say("The agent suggests this: send it as it is, or edit it.");
        else if (note.getText().toString().startsWith("The agent suggests")) say(null);
    }

    private void say(String text) {
        note.setText(text == null ? "" : text);
        note.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private void fail(String message) {
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null || message.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void add(String words) {
        String old = field.getText().toString();
        quietly(() -> field.setText(old.trim().isEmpty() ? words : old.replaceAll("\\s+$", "") + " " + words));
        field.setSelection(field.getText().length());
        field.requestFocus();
    }

    private void tapSend() {
        if (pane == null || busy) return;
        submit(field.getText().toString().trim(), attach.paths(), true);
    }

    /** `fromBox`: the words came from the box, so a send that goes through empties it with its files and draft. */
    private void submit(String value, List<String> paths, boolean fromBox) {
        if (pane == null || busy || attach.busy() || (value.isEmpty() && paths.isEmpty())) return;
        String id = pane.id;
        // Only text that opens like a command costs a request to the server.
        if (paths.isEmpty() && StewardTellLogic.opensLikeTell(value)) {
            busy = true;
            fail(null);
            buttons();
            ComposeForward.run(host, id, value, new ComposeForward.Out() {
                @Override
                public void none() {
                    busy = false;
                    deliver(id, value, paths, fromBox);
                }

                @Override
                public void sent(String notice) {
                    busy = false;
                    if (fromBox) clearBox(id);
                    say(notice);
                    card.changed();
                    buttons();
                }

                @Override
                public void declined(String message) {
                    busy = false;
                    fail(message);
                    buttons();
                }
            });
            return;
        }
        deliver(id, value, paths, fromBox);
    }

    private void deliver(String id, String value, List<String> paths, boolean fromBox) {
        String text = ComposeSend.text(paths, value, store.mode(id));
        busy = true;
        fail(null);
        buttons();
        ComposeSender.send(host, pane, card.approvalId(), text, (v, e) -> {
            busy = false;
            if (e != null) {
                fail(ComposeSend.error(e));
                // A pane that is gone or answered meanwhile: the card should read it again.
                if (e instanceof NativeApi.Refusal && ((NativeApi.Refusal) e).status == 404) card.changed();
                buttons();
                return;
            }
            if (suggested != null) ComposeGhost.markSent(id, value, System.currentTimeMillis());
            if (!value.isEmpty()) store.remember(value);
            if (fromBox) clearBox(id);
            say(null);
            card.changed();
            buttons();
            if (sentListener != null) sentListener.run();
        });
    }

    private void clearBox(String id) {
        suggested = null;
        attach.clear();
        field.setText("");
        store.saveDraft(draftPrefix + id, "", System.currentTimeMillis());
        // The keyboard would hide the transcript where the reply lands; a refused message keeps it open.
        InputMethodManager imm = (InputMethodManager) host.getSystemService(Context.INPUT_METHOD_SERVICE);
        imm.hideSoftInputFromWindow(field.getWindowToken(), 0);
    }

    private void defer() {
        if (pane == null || busy || attach.busy() || empty()) return;
        String text = ComposeMode.with(field.getText().toString().trim(), store.mode(pane.id));
        List<String> paths = attach.paths();
        busy = true;
        fail(null);
        buttons();
        ComposeSender.defer(host, pane.id, text, paths, (v, e) -> {
            busy = false;
            if (e == null) {
                attach.clear();
                field.setText("");
                say("Saved for later.");
            } else fail(ComposeSend.error(e));
            buttons();
        });
    }
}
