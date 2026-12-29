package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.InputFilter;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextWatcher;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Objects;

/** The swipe-card deck of an omp question, one card at a time with Yes / Skip / No (AskDeckPanel in ui/AskPanel.tsx). */
final class AskDeckView {
    interface Act {
        /** `note` is null unless the person edited it and the action takes one (yes, no, skip). */
        void act(String action, int index, String note);
    }

    private static final int NOTE_MAX = 300;

    private final Activity host;
    private final Palette p;
    private final Act act;
    private final LinearLayout root;
    private AskInfo ask;
    private String shown = "";
    private String note = "";
    private boolean noteDirty;
    private String sending;
    private String error;

    AskDeckView(Activity host, Palette p, Act act) {
        this.host = host;
        this.p = p;
        this.act = act;
        root = UiKit.column(host);
    }

    View view() {
        return root;
    }

    /**
     * The deck as the poll sees it now. The page is rebuilt only when the deck moved: a poll that changed nothing must not
     * pull the note field away from someone typing in it.
     */
    void show(AskInfo next) {
        AskInfo.DeckState s = next.deckState;
        String key = s == null ? "none" : s.index + "|" + s.total + "|" + s.done + "|" + s.tally + "|" + s.previous + "|" + s.note;
        boolean moved = s == null || ask == null || ask.deckState == null || s.index != ask.deckState.index || !Objects.equals(s.note, ask.deckState.note);
        ask = next;
        if (moved) {
            note = s == null || s.note == null ? "" : s.note;
            noteDirty = false;
        }
        if (key.equals(shown)) return;
        shown = key;
        build();
    }

    /** An answer went through and the reply carried the deck's next state: show it with an empty note. */
    void replace(AskInfo next) {
        ask = null;
        shown = "";
        sending = null;
        error = null;
        show(next);
    }

    /** The action on its way, so its button can say so and all of them wait; any earlier error goes. */
    void setSending(String action) {
        sending = action;
        error = null;
        build();
    }

    /** The action was refused: buttons work again and `message` (null for none) says why. */
    void setFailed(String message) {
        sending = null;
        error = message;
        build();
    }

    private void build() {
        root.removeAllViews();
        AskInfo.DeckState s = ask.deckState;
        if (s == null) {
            root.addView(UiKit.text(host, "A swipe deck (" + ask.cards.size() + " cards) is open, but not visible in the terminal right now.", 13, p.muted, false));
            return;
        }
        root.addView(UiKit.text(host, s.done ? "All " + s.total + " cards answered" : "Card " + (s.index + 1) + " of " + s.total, 15, p.text, true));
        root.addView(pips(s), UiKit.wide(host, 2));
        if (!ask.intro.isEmpty()) root.addView(UiKit.text(host, ask.intro, 13, p.muted, false), UiKit.wide(host, 6));
        if (s.previous != null && !s.previous.isEmpty()) root.addView(UiKit.text(host, s.previous, 12, p.muted, false), UiKit.wide(host, 6));
        AskInfo.Card card = s.done || s.index < 0 || s.index >= ask.cards.size() ? null : ask.cards.get(s.index);
        if (s.done) {
            root.addView(panel(s.tally == null ? "That\u2019s every card" : "That\u2019s every card\n" + s.tally), UiKit.wide(host, 8));
        } else if (card != null) {
            root.addView(panel(card.body), UiKit.wide(host, 8));
            root.addView(UiKit.text(host, "Note (optional)", 12, p.muted, false), UiKit.wide(host, 8));
            root.addView(noteField(s), UiKit.wide(host, 2));
        }
        if (error != null) root.addView(UiKit.text(host, error, 13, p.bad, false), UiKit.wide(host, 8));
        LinearLayout actions = UiKit.row(host);
        if (s.done) {
            if (s.total > 0) actions.addView(button("back", "\u2190 Back", "Going back\u2026", UiKit.PLAIN, s, false), weighted(0));
            actions.addView(button("submit", "Send answers", "Sending\u2026", UiKit.PRIMARY, s, false), weighted(s.total > 0 ? 8 : 0));
        } else if (card != null) {
            actions.addView(button("no", "\u2190 " + card.no, "\u2026", UiKit.DANGER, s, true), weighted(0));
            actions.addView(button("skip", "Skip", "\u2026", UiKit.PLAIN, s, true), weighted(8));
            actions.addView(button("yes", card.yes + " \u2192", "\u2026", UiKit.PRIMARY, s, true), weighted(8));
        }
        root.addView(actions, UiKit.wide(host, 10));
        if (!s.done && card != null && s.index > 0) {
            root.addView(button("back", "\u2193 Back to previous card", "Going back\u2026", UiKit.PLAIN, s, false), UiKit.wide(host, 8));
        }
    }

    private Button button(String action, String label, String busy, int style, AskInfo.DeckState s, boolean withNote) {
        Button b = UiKit.button(host, p, action.equals(sending) ? busy : label, style, v -> act.act(action, s.index, withNote && noteDirty ? note : null));
        b.setEnabled(sending == null);
        return b;
    }

    private LinearLayout.LayoutParams weighted(int leftDp) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        l.leftMargin = UiKit.dp(host, leftDp);
        return l;
    }

    private TextView panel(String text) {
        TextView t = UiKit.text(host, text, 14, p.text, false);
        int pad = UiKit.dp(host, 12);
        t.setPadding(pad, pad, pad, pad);
        t.setBackground(UiKit.shape(host, Palette.mix(p.bg, p.surface, p.dark ? 0.55f : 0f), p.border, 1, 10));
        return t;
    }

    private View noteField(AskInfo.DeckState s) {
        GhostBox ghost = new GhostBox(host, p, "Optional note for this card", false).checked();
        EditText e = ghost.field();
        e.setFilters(new InputFilter[] {new InputFilter.LengthFilter(NOTE_MAX)});
        // what the terminal already holds as the card's note shows until the person edits it
        e.setText(noteDirty ? note : s.note != null ? s.note : note);
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence t, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence t, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable t) {
                note = t.toString();
                noteDirty = true;
            }
        });
        return ghost.view();
    }

    private TextView pips(AskInfo.DeckState s) {
        SpannableStringBuilder b = new SpannableStringBuilder();
        for (int i = 0; i < ask.cards.size(); i++) {
            boolean seen = s.done || i < s.index;
            boolean current = !s.done && i == s.index;
            int at = b.length();
            b.append("\u25CF ");
            b.setSpan(new ForegroundColorSpan(current ? p.warn : seen ? p.ok : p.border), at, at + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (current) b.setSpan(new RelativeSizeSpan(1.3f), at, at + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return UiKit.text(host, b, 10, p.muted, false);
    }
}
