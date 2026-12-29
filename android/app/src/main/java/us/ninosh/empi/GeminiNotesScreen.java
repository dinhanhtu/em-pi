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

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;

/**
 * The notes Chat Gemini finds through the connector, laid out like the Sonus remote: a pill pair to pick what to look at,
 * a tracked caps heading, and one big glass card of inset rows, each with an accent bar and a status dot. Looking here
 * never marks a note read; Gemini does that, or a swipe to the right on a waiting note. What is done here is only to a
 * note the user picked: bring a read one back to waiting, mark a waiting one read, or delete a note with a swipe to the
 * left, or every note on the tab with a second tap. A delete can
 * be undone for a few seconds from the bar that appears above the notes; the server keeps the deleted notes a minute and
 * Gemini does not see them.
 * A waiting note from an agent's pane opens that pane; a read note unfolds.
 */
final class GeminiNotesScreen extends PollingScreen {
    private static final long PERIOD_MS = 15000;
    private static final long UNDO_MS = 8000;
    private static final long FLASH_MS = 1500;
    /** The Read tab's sort choice, kept on the phone (true: newest read first). */
    private static final String SORT_KEY = "gemini_notes_by_read";
    /** The Waiting tab's sort choice, kept on the phone (true: longest waiting first). */
    private static final String WAIT_SORT_KEY = "gemini_notes_longest_waiting";
    private static final int UNSET = -1;
    private static final int WAITING = 0;
    private static final int READ = 1;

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
    /** True once Delete all was tapped: it asks again before the notes go. */
    private boolean confirming;
    /** True while the More chip shows Delete all. */
    private boolean moreOpen;
    /** True when the Read tab lists the notes by when Gemini read them instead of when they were written; restored from the phone's prefs. */
    private boolean byRead;
    /** True when the Waiting tab lists the notes longest waiting first instead of newest first; restored from the phone's prefs. */
    private boolean longestFirst;
    /** The server's id for the last delete while its Undo bar shows, else null. */
    private String undo;
    private String undoText = "";
    /** The note a tap on "oldest" or "newest" just scrolled to, outlined for a moment, else null. */
    private String flash;
    /** The rows drawn by the last render, by note id, for a jump. */
    private final Map<String, View> rows = new HashMap<>();
    private final Runnable unflash = () -> {
        flash = null;
        render();
    };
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
        byRead = Session.prefs(host).getBoolean(SORT_KEY, false);
        longestFirst = Session.prefs(host).getBoolean(WAIT_SORT_KEY, false);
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
        String key = raw + "|" + tab + "|" + now / 60000 + "|" + unfolded + "|" + problem + "|" + confirming + "|" + moreOpen + "|" + undo + "|" + byRead + "|" + longestFirst + "|" + flash;
        if (key.equals(drawn)) return;
        drawn = key;
        results.removeAllViews();
        pills.removeAllViews();
        rows.clear();
        if (problem != null) results.addView(PaneTxFoot.note(host, problem, p.warn));
        if (undo != null) results.addView(undoBar(), UiKit.wide(host, 8));
        if (notes == null) {
            results.addView(PaneTxFoot.note(host, "Loading notes\u2026", p.muted));
            return;
        }
        List<GeminiNotesLogic.Note> waiting = GeminiNotesLogic.side(notes, false);
        List<GeminiNotesLogic.Note> seen = GeminiNotesLogic.side(notes, true);
        if (tab == UNSET) tab = waiting.isEmpty() && !seen.isEmpty() ? READ : WAITING;
        pill(GeminiNotesLogic.pillLabel("Waiting", waiting, false, now), WAITING, GeminiNotesLogic.waitingTotal(waiting, now).oldest);
        pill(GeminiNotesLogic.pillLabel("Read", seen, true, now), READ, GeminiNotesLogic.readTotal(seen, now).oldest);
        List<GeminiNotesLogic.Note> shown = tab == READ ? (byRead ? GeminiNotesLogic.byReadTime(seen) : seen) : (longestFirst ? GeminiNotesLogic.longestWaitingFirst(waiting) : waiting);
        results.addView(heading(tab == READ ? "Gemini has read" : "Waiting for Gemini"));
        if (shown.isEmpty()) {
            results.addView(PaneTxFoot.note(host, tab == READ ? "Nothing read in the last week." : "Nothing waiting. Agents leave a note here when they finish something; the connector adds its own when an agent needs you.", p.muted));
            return;
        }
        String count = shown.size() == 1 ? "1 note" : shown.size() + " notes";
        String newestAge = GeminiNotesLogic.newestAge(shown, tab == READ && byRead, now);
        String newestSuffix = newestAge == null ? "" : " \u00b7 " + newestAge;
        String newestSpoken = newestAge == null ? "" : ". The newest note: " + newestAge;
        Button sort;
        if (tab == READ) {
            sort = UiKit.button(host, p, (byRead ? "Newest read first" : "Newest written first") + newestSuffix, UiKit.PLAIN, v -> {
                byRead = !byRead;
                Session.prefs(host).edit().putBoolean(SORT_KEY, byRead).apply();
                confirming = false;
                render();
            });
            sort.setContentDescription((byRead ? "Sorted by when Gemini read them, newest first. Tap to sort by when they were written" : "Sorted by when they were written, newest first. Tap to sort by when Gemini read them") + newestSpoken);
        } else {
            sort = UiKit.button(host, p, (longestFirst ? "Longest waiting first" : "Newest first") + newestSuffix, UiKit.PLAIN, v -> {
                longestFirst = !longestFirst;
                Session.prefs(host).edit().putBoolean(WAIT_SORT_KEY, longestFirst).apply();
                confirming = false;
                render();
            });
            sort.setContentDescription((longestFirst ? "Sorted by how long they have waited, longest first. Tap to sort newest first" : "Sorted newest first. Tap to sort by how long they have waited, longest first") + newestSpoken);
        }
        LinearLayout sortRow = UiKit.row(host);
        sortRow.addView(sort, new LinearLayout.LayoutParams(0, -2, 1f));
        GeminiNotesLogic.Total total = tab == READ ? GeminiNotesLogic.readTotal(shown, now) : GeminiNotesLogic.waitingTotal(shown, now);
        LinearLayout totals = UiKit.row(host);
        TextView counted = UiKit.text(host, total.count, 13, p.muted, false);
        counted.setTypeface(Typeface.DEFAULT);
        totals.addView(counted);
        if (total.oldest != null) jumpChip(totals, total.oldestLabel, total.oldest, tab == READ ? "Jump to the note Gemini read longest ago" : "Jump to the note that has waited longest");
        if (total.newest != null) jumpChip(totals, total.newestLabel, total.newest, tab == READ ? "Jump to the note Gemini read last" : "Jump to the note that arrived last");
        sortRow.addView(totals, UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, UiKit.dp(host, 4), 0));
        results.addView(sortRow, UiKit.wide(host, 0));
        boolean sure = confirming;
        String which = tab == READ ? "read" : "waiting";
        // Delete all folds behind one chip, as on the Panes list; it stays shown while it waits for its second tap
        boolean extra = moreOpen || sure;
        Button moreBtn = UiKit.button(host, p, extra ? "More \u25b4" : "More \u25be", UiKit.PLAIN, v -> {
            moreOpen = !extra;
            confirming = false;
            render();
        });
        results.addView(moreBtn, UiKit.wide(host, 0));
        if (extra) {
            Button all = UiKit.button(host, p, sure ? "Tap again to delete " + count : "Delete all " + which, sure ? UiKit.PRIMARY : UiKit.PLAIN, v -> deleteAll(shown));
            all.setContentDescription(sure ? "Delete " + count : "Delete all " + count + " that are " + which);
            results.addView(all, UiKit.wide(host, 6));
        }
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 24));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad, pad, pad);
        for (GeminiNotesLogic.Note n : shown) {
            View r = row(n, now);
            rows.put(n.id, r);
            card.addView(r, UiKit.wide(host, card.getChildCount() == 0 ? 0 : 8));
        }
        results.addView(card, UiKit.wide(host, 0));
    }

    /** " \u00b7 oldest 2h": an underlined label that scrolls to that note and outlines it for a moment. */
    private void jumpChip(LinearLayout into, String label, GeminiNotesLogic.Note target, String describe) {
        TextView dot = UiKit.text(host, " \u00b7", 13, p.muted, false);
        dot.setTypeface(Typeface.DEFAULT);
        into.addView(dot);
        TextView chip = UiKit.text(host, label, 13, p.accent, false);
        chip.setTypeface(Typeface.DEFAULT);
        chip.setPaintFlags(chip.getPaintFlags() | android.graphics.Paint.UNDERLINE_TEXT_FLAG);
        int side = UiKit.dp(host, 4);
        chip.setPadding(side, UiKit.dp(host, 12), side, UiKit.dp(host, 12));
        chip.setGravity(Gravity.CENTER_VERTICAL);
        chip.setClickable(true);
        chip.setContentDescription(describe + ": " + label);
        chip.setOnClickListener(v -> jumpTo(target));
        into.addView(chip);
    }

    /** Scrolls to a row built a moment ago: after its first layout, since a new row has no position until then. */
    private void scrollWhenLaidOut(View at) {
        if (at.isLaidOut() && !at.isLayoutRequested()) {
            scrollTo(at);
            return;
        }
        at.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override
            public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                v.removeOnLayoutChangeListener(this);
                v.post(() -> scrollTo(v));
            }
        });
    }

    private void jumpTo(GeminiNotesLogic.Note target) {
        View at = rows.get(target.id);
        if (at != null) scrollTo(at);
        flash = target.id;
        column.removeCallbacks(unflash);
        column.postDelayed(unflash, FLASH_MS);
        render();
    }

    /** What this screen changes, and only for a note the user picked: a read one goes back among the waiting ones, or a note goes away for good. */
    private void change(GeminiNotesLogic.Note n, String path, boolean backToWaiting) {
        confirming = false;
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
        if (!confirming) {
            confirming = true;
            render();
            return;
        }
        confirming = false;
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

    /** A tab pill: a tap shows that tab, scrolls to its oldest note (the first age in the label) and outlines it for a moment. */
    private void pill(String label, int which, GeminiNotesLogic.Note oldest) {
        Button b = UiKit.button(host, p, label, tab == which ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
            tab = which;
            problem = null;
            confirming = false;
            if (oldest != null) {
                flash = oldest.id;
                column.removeCallbacks(unflash);
                column.postDelayed(unflash, FLASH_MS);
            }
            render();
            View at = oldest == null ? null : rows.get(oldest.id);
            if (at != null) scrollWhenLaidOut(at);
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
        boolean flashing = n.id.equals(flash);
        row.setBackground(flashing ? UiKit.shape(host, p.wash(p.accent, 0.3f), p.accent, 2, 16) : UiKit.shape(host, p.wash(n.read ? p.muted : p.accent, 0.12f), p.border, 1, 16));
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
        row.addView(text, new LinearLayout.LayoutParams(0, -2, 1f));
        String label = n.automatic ? "automatic" : "agent";
        SpannableString status = new SpannableString("\u25CF " + label);
        status.setSpan(new ForegroundColorSpan(n.automatic ? p.warn : p.accent), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        TextView right = UiKit.text(host, status, 12, p.muted, false);
        right.setTypeface(Typeface.DEFAULT);
        right.setGravity(Gravity.CENTER_VERTICAL);
        String stamp = GeminiNotesLogic.readStamp(n, now, TimeZone.getDefault(), Locale.getDefault());
        if (stamp == null) {
            row.addView(right, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        } else {
            LinearLayout side = UiKit.column(host);
            side.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
            side.addView(right);
            TextView when = UiKit.text(host, stamp, 11, p.muted, false);
            when.setTypeface(Typeface.DEFAULT);
            when.setGravity(Gravity.END);
            side.addView(when, UiKit.wide(host, 2));
            row.addView(side, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        }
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

    /**
     * A swipe left deletes the note with no second tap: the Undo bar is the safety net. On a waiting note a swipe right
     * marks it read; Mark unread on the Read tab brings it back.
     */
    private View swipeable(GeminiNotesLogic.Note n, View row) {
        TextView back = UiKit.text(host, "Delete", 14, p.text, true);
        back.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        back.setPadding(0, 0, UiKit.dp(host, 20), 0);
        back.setBackground(UiKit.shape(host, p.wash(p.bad, 0.5f), p.bad, 1, 16));
        TextView read = null;
        Runnable onRead = null;
        if (!n.read) {
            read = UiKit.text(host, "Mark read", 14, p.text, true);
            read.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
            read.setPadding(UiKit.dp(host, 20), 0, 0, 0);
            read.setBackground(UiKit.shape(host, p.wash(p.ok, 0.5f), p.ok, 1, 16));
            onRead = () -> change(n, "/api/gemini-notes/read", false);
        }
        return new SwipeRow(host, row, back, () -> change(n, "/api/gemini-notes/delete", false), read, onRead);
    }
}
