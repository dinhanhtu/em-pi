package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * The notes Chat Gemini finds through the connector, laid out like the Sonus remote: a pill pair to pick what to look at,
 * a tracked caps heading, and one big glass card of inset rows, each with an accent bar and a status dot. Looking here
 * never marks a note read; only Gemini does that. What is done here is only to a note the user picked: bring a read one
 * back to waiting, or delete a note (or every note on the tab) after a second tap. A delete can be undone for a few
 * seconds from the bar that appears above the notes; the server keeps the deleted notes a minute and Gemini does not see them.
 * A note slides away with a swipe to the left, which deletes it the same way.
 * A waiting note from an agent's pane opens that pane; a read note unfolds.
 */
final class GeminiNotesScreen extends PollingScreen {
    private static final long PERIOD_MS = 15000;
    private static final long UNDO_MS = 8000;
    private static final int UNSET = -1;
    private static final int WAITING = 0;
    private static final int READ = 1;
    /** Stands in for a note id in `confirming` while the Delete all button waits for its second tap. */
    private static final String ALL = "*";

    interface Hooks {
        void back();

        void openPane(String id);
    }

    private final Hooks hooks;
    private List<GeminiNotesLogic.Note> notes;
    private String raw = "";
    private String drawn = "";
    /** The read notes shown in full: a tap on a read note opens it here, a tap on a waiting one opens its pane. */
    private final Set<String> unfolded = new HashSet<>();
    /** Why the last Mark unread or Delete did not work, shown above the notes until something else changes. */
    private String problem;
    /** The read note whose Delete button was tapped once: it asks again before the note goes for good. */
    private String confirming;
    /** The server's id for the last delete while its Undo bar shows, else null. */
    private String undo;
    private String undoText = "";
    private final Runnable expire = () -> {
        undo = null;
        render();
    };
    private int tab = UNSET;
    private LinearLayout pills;
    private LinearLayout results;

    GeminiNotesScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        LinearLayout.LayoutParams title = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        title.weight = 1;
        bar.addView(UiKit.text(host, "Gemini inbox", 18, p.text, true), title);
        column.addView(bar, UiKit.wide(host, 0));
        pills = UiKit.row(host);
        column.addView(pills, UiKit.wide(host, 12));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 0));
        drawn = "";
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/gemini-notes"), (body, e) -> {
            if (body != null && !body.equals(raw)) {
                try {
                    notes = GeminiNotesLogic.parse(body);
                    raw = body;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        long now = System.currentTimeMillis();
        String key = raw + "|" + tab + "|" + now / 60000 + "|" + unfolded + "|" + problem + "|" + confirming + "|" + undo;
        if (key.equals(drawn)) return;
        drawn = key;
        results.removeAllViews();
        pills.removeAllViews();
        if (problem != null) results.addView(PaneTxFoot.note(host, problem, p.warn));
        if (undo != null) results.addView(undoBar(), UiKit.wide(host, 8));
        if (notes == null) {
            results.addView(PaneTxFoot.note(host, "Loading notes\u2026", p.muted));
            return;
        }
        List<GeminiNotesLogic.Note> waiting = GeminiNotesLogic.side(notes, false);
        List<GeminiNotesLogic.Note> seen = GeminiNotesLogic.side(notes, true);
        if (tab == UNSET) tab = waiting.isEmpty() && !seen.isEmpty() ? READ : WAITING;
        pill("Waiting \u00b7 " + waiting.size(), WAITING);
        pill("Read \u00b7 " + seen.size(), READ);
        List<GeminiNotesLogic.Note> shown = tab == READ ? seen : waiting;
        results.addView(heading(tab == READ ? "Gemini has read" : "Waiting for Gemini"));
        if (shown.isEmpty()) {
            results.addView(PaneTxFoot.note(host, tab == READ ? "Nothing read in the last week." : "Nothing waiting. Agents leave a note here when they finish something; the connector adds its own when an agent needs you.", p.muted));
            return;
        }
        boolean sure = ALL.equals(confirming);
        String count = shown.size() == 1 ? "1 note" : shown.size() + " notes";
        String which = tab == READ ? "read" : "waiting";
        Button all = UiKit.button(host, p, sure ? "Tap again to delete " + count : "Delete all " + which, sure ? UiKit.PRIMARY : UiKit.PLAIN, v -> deleteAll(shown));
        all.setContentDescription(sure ? "Delete " + count : "Delete all " + count + " that are " + which);
        results.addView(all, UiKit.wide(host, 0));
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 24));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad, pad, pad);
        for (GeminiNotesLogic.Note n : shown) card.addView(row(n, now), UiKit.wide(host, card.getChildCount() == 0 ? 0 : 8));
        results.addView(card, UiKit.wide(host, 0));
    }

    /** What this screen changes, and only for a note the user picked: a read one goes back among the waiting ones, or a note goes away for good. */
    private void change(GeminiNotesLogic.Note n, String path, boolean backToWaiting) {
        confirming = null;
        Bg.run(host, () -> NativeApi.post(host, path, GeminiNotesLogic.idBody(n.id)), (answer, e) -> {
            if (e != null) {
                problem = GitLogic.words(e);
                render();
                return;
            }
            problem = null;
            unfolded.remove(n.id);
            if (backToWaiting) tab = WAITING;
            offerUndo(answer);
            raw = "";
            refresh();
        });
    }

    /** Shows "Deleted N notes" with an Undo button for a few seconds; an answer with no undo id (Mark unread) changes nothing. */
    private void offerUndo(String answer) {
        String id = GeminiNotesLogic.undoId(answer);
        if (id == null) return;
        undo = id;
        undoText = GeminiNotesLogic.deletedLabel(GeminiNotesLogic.removed(answer));
        column.removeCallbacks(expire);
        column.postDelayed(expire, UNDO_MS);
    }

    private View undoBar() {
        LinearLayout bar = UiKit.row(host);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int pad = UiKit.dp(host, 10);
        bar.setPadding(pad, pad / 2, pad / 2, pad / 2);
        bar.setBackground(UiKit.shape(host, p.wash(p.accent, 0.2f), p.accent, 1, 12));
        bar.addView(UiKit.text(host, undoText, 14, p.text, false), new LinearLayout.LayoutParams(0, -2, 1f));
        Button b = UiKit.button(host, p, "Undo", UiKit.PRIMARY, v -> undoDelete());
        b.setContentDescription("Undo: bring back the notes just deleted");
        bar.addView(b);
        return bar;
    }

    private void undoDelete() {
        String id = undo;
        if (id == null) return;
        undo = null;
        column.removeCallbacks(expire);
        Bg.run(host, () -> NativeApi.post(host, "/api/gemini-notes/undo", GeminiNotesLogic.undoBody(id)), (answer, e) -> {
            problem = e == null ? null : GitLogic.words(e);
            if (e != null) {
                render();
                return;
            }
            raw = "";
            refresh();
        });
    }

    /** Delete all on this tab: the first tap only asks, the second removes the notes on screen and no others. */
    private void deleteAll(List<GeminiNotesLogic.Note> shown) {
        if (!ALL.equals(confirming)) {
            confirming = ALL;
            render();
            return;
        }
        confirming = null;
        Bg.run(host, () -> NativeApi.post(host, "/api/gemini-notes/delete-many", GeminiNotesLogic.idsBody(shown)), (answer, e) -> {
            if (e != null) {
                problem = GitLogic.words(e);
                render();
                return;
            }
            problem = null;
            unfolded.clear();
            offerUndo(answer);
            raw = "";
            refresh();
        });
    }

    /** The first tap on Delete only asks; the second, on the same note, deletes it. */
    private void delete(GeminiNotesLogic.Note n) {
        if (!n.id.equals(confirming)) {
            confirming = n.id;
            render();
            return;
        }
        change(n, "/api/gemini-notes/delete", false);
    }

    private void pill(String label, int which) {
        Button b = UiKit.button(host, p, label, tab == which ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
            tab = which;
            problem = null;
            confirming = null;
            render();
        });
        b.setMinHeight(UiKit.dp(host, 48));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1f);
        if (which == READ) lp.leftMargin = UiKit.dp(host, 8);
        pills.addView(b, lp);
    }

    /** A small tracked caps label above a group, as the Sonus remote draws them. */
    private TextView heading(String s) {
        TextView t = UiKit.text(host, s.toUpperCase(Locale.ROOT), 12, p.muted, true);
        t.setLetterSpacing(0.12f);
        t.setPadding(UiKit.dp(host, 6), UiKit.dp(host, 20), 0, UiKit.dp(host, 8));
        return t;
    }

    private View row(GeminiNotesLogic.Note n, long now) {
        LinearLayout row = UiKit.row(host);
        row.setBackground(UiKit.shape(host, p.wash(n.read ? p.muted : p.accent, 0.12f), p.border, 1, 16));
        int pad = UiKit.dp(host, 12);
        row.setPadding(pad, UiKit.dp(host, 10), pad, UiKit.dp(host, 10));
        row.setMinimumHeight(UiKit.dp(host, 48));
        View mark = new View(host);
        mark.setBackground(UiKit.shape(host, n.read ? p.muted : p.accent, 0, 0, 2));
        row.addView(mark, UiKit.lp(UiKit.dp(host, 4), UiKit.dp(host, 32), 0, 0, UiKit.dp(host, 12), 0));
        LinearLayout text = UiKit.column(host);
        boolean full = n.read && unfolded.contains(n.id);
        TextView title = UiKit.text(host, n.title, 15, p.text, true);
        if (!full) {
            title.setMaxLines(3);
            title.setEllipsize(TextUtils.TruncateAt.END);
        }
        text.addView(title);
        text.addView(UiKit.text(host, GeminiNotesLogic.sub(n, now), 12, p.muted, false), UiKit.wide(host, 2));
        if (!n.body.isEmpty()) {
            TextView body = UiKit.text(host, n.body, 13, full ? p.text : p.muted, false);
            if (!full) {
                body.setMaxLines(4);
                body.setEllipsize(TextUtils.TruncateAt.END);
            }
            text.addView(body, UiKit.wide(host, 4));
        }
        if (full) {
            LinearLayout actions = UiKit.row(host);
            actions.addView(UiKit.button(host, p, "Mark unread", UiKit.PLAIN, v -> change(n, "/api/gemini-notes/unread", true)));
            if (n.paneId != null) {
                Button open = UiKit.button(host, p, "Open pane", UiKit.PLAIN, v -> hooks.openPane(n.paneId));
                actions.addView(open, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
            }
            text.addView(actions, UiKit.wide(host, 8));
        }
        if (full || !n.read) {
            boolean sure = n.id.equals(confirming);
            Button del = UiKit.button(host, p, sure ? "Tap again to delete" : "Delete", sure ? UiKit.PRIMARY : UiKit.PLAIN, v -> delete(n));
            del.setContentDescription(sure ? "Delete this note for good" : "Delete: " + n.title);
            text.addView(del, UiKit.wide(host, full ? 4 : 8)); // its own line: three buttons side by side do not fit a phone-width row
        }
        row.addView(text, new LinearLayout.LayoutParams(0, -2, 1f));
        String label = n.automatic ? "automatic" : "agent";
        SpannableString status = new SpannableString("\u25CF " + label);
        status.setSpan(new ForegroundColorSpan(n.automatic ? p.warn : p.accent), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        TextView right = UiKit.text(host, status, 12, p.muted, false);
        right.setTypeface(Typeface.DEFAULT);
        right.setGravity(Gravity.CENTER_VERTICAL);
        row.addView(right, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        if (n.read) {
            row.setClickable(true);
            row.setContentDescription((full ? "Fold " : "Show the full note: ") + n.title);
            row.setOnClickListener(v -> {
                if (!unfolded.remove(n.id)) unfolded.add(n.id);
                render();
            });
        } else if (n.paneId != null) {
            row.setClickable(true);
            row.setContentDescription("Open the pane of " + n.title);
            row.setOnClickListener(v -> hooks.openPane(n.paneId));
        }
        return swipeable(n, row);
    }

    /** A swipe left deletes the note with no second tap: the Undo bar is the safety net. The Delete buttons stay for those who cannot swipe. */
    private View swipeable(GeminiNotesLogic.Note n, View row) {
        TextView back = UiKit.text(host, "Delete", 14, p.text, true);
        back.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        back.setPadding(0, 0, UiKit.dp(host, 20), 0);
        back.setBackground(UiKit.shape(host, p.wash(p.bad, 0.5f), p.bad, 1, 16));
        return new SwipeRow(host, row, back, () -> change(n, "/api/gemini-notes/delete", false));
    }
}
