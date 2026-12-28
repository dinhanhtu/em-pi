package us.ninosh.empi;

import android.app.Activity;
import android.text.Layout;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.style.BackgroundColorSpan;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

/**
 * The word a search result was opened for, marked in every message that is drawn, with a bar to step between the marks
 * (web useMatches.ts and MatchBar.tsx). Messages are searched again whenever the list is drawn anew, and when a fold
 * is opened ({@link #opened}), which is when its text first exists.
 */
final class PaneTxMarks {
    /** Tag of a text that is not part of the conversation (a time stamp): never marked. */
    static final String SKIP = "no-marks";

    private static final class Mark extends BackgroundColorSpan {
        Mark(int color) {
            super(color);
        }
    }

    private static final class Ink extends ForegroundColorSpan {
        Ink(int color) {
            super(color);
        }
    }

    private static final class Found {
        final TextView view;
        final int start;
        final int end;

        Found(TextView view, int start, int end) {
            this.view = view;
            this.start = start;
            this.end = end;
        }
    }

    private final LinearLayout items;
    private final ScrollView scroll;
    private final ViewGroup content;
    private final Supplier<View> opened;
    private final PaneTxMarkBar bar;
    private Palette p;
    private String query;
    private List<Found> found = new ArrayList<>();
    private int at;
    private boolean stepped; // the reader moved to another mark, so a redraw keeps their place
    private Runnable cleared;

    /**
     * `opened` is the block of the message a search result opened: the first mark in it is the current one until the reader
     * steps. `none` is what the bar says when the word is nowhere in the text.
     */
    PaneTxMarks(Activity host, Palette p, LinearLayout items, ScrollView scroll, ViewGroup content, Supplier<View> opened, String none) {
        this.p = p;
        this.items = items;
        this.scroll = scroll;
        this.content = content;
        this.opened = opened;
        items.setTag((Runnable) this::rescan);
        bar = new PaneTxMarkBar(host, p, none, this::step, this::clear);
        bar.set(null, 0, 0);
    }

    /** A fold under the transcript was opened: its words are searched now. */
    static void opened(View fold) {
        for (ViewParent up = fold.getParent(); up instanceof View; up = up.getParent()) {
            Object hook = ((View) up).getTag();
            if (hook instanceof Runnable) {
                fold.post((Runnable) hook);
                return;
            }
        }
    }

    View view() {
        return bar.view();
    }

    void relook(Palette next) {
        p = next;
        bar.relook(next);
    }

    /** A new search result: its word is marked, from the first mark in the opened message. A null or blank word clears the marks. */
    void show(String word) {
        String w = word == null ? "" : word.trim();
        stepped = false;
        unpaint();
        found = new ArrayList<>();
        query = w.isEmpty() ? null : w;
        rescan();
    }

    void clear() {
        show(null);
        if (cleared != null) cleared.run();
    }

    /** What to do when the bar's clear button, or {@link #clear}, takes the marks off: a search box that still holds the word empties. */
    void cleared(Runnable then) {
        cleared = then;
    }

    int count() {
        return found.size();
    }

    /** Brings the current mark into view, for a word just typed. */
    void showCurrent() {
        if (at < found.size()) reveal(found.get(at));
    }

    /** Looks for the word again in what is drawn, after the messages were drawn anew. */
    void rescan() {
        unpaint();
        found = new ArrayList<>();
        if (query != null) collect(items);
        at = stepped ? Math.min(at, Math.max(found.size() - 1, 0)) : first();
        paint();
        update();
    }

    private void collect(View v) {
        if (v.getVisibility() != View.VISIBLE || v instanceof Button || SKIP.equals(v.getTag())) return;
        if (v instanceof TextView) {
            for (int[] o : PaneTxMatchLogic.offsets(((TextView) v).getText().toString(), query)) found.add(new Found((TextView) v, o[0], o[1]));
        } else if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) collect(g.getChildAt(i));
        }
    }

    private int first() {
        View block = opened.get();
        for (int i = 0; block != null && i < found.size(); i++) if (within(found.get(i).view, block)) return i;
        return 0;
    }

    private static boolean within(View v, View ancestor) {
        for (View c = v; c != null; ) {
            if (c == ancestor) return true;
            ViewParent up = c.getParent();
            c = up instanceof View ? (View) up : null;
        }
        return false;
    }

    private void step(int by) {
        if (found.isEmpty()) return;
        stepped = true;
        at = PaneTxMatchLogic.step(at, by, found.size());
        paint();
        update();
        reveal(found.get(at));
    }

    private void paint() {
        int all = Palette.mix(p.amber, p.surface, 0.4f);
        for (int i = 0; i < found.size(); i++) {
            Found f = found.get(i);
            Spannable s = spannable(f.view);
            if (i == at) {
                s.setSpan(new Mark(p.amber), f.start, f.end, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
                s.setSpan(new Ink(p.surface), f.start, f.end, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
            } else s.setSpan(new Mark(all), f.start, f.end, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
    }

    private void unpaint() {
        for (Found f : found) {
            if (!(f.view.getText() instanceof Spannable)) continue;
            Spannable s = (Spannable) f.view.getText();
            for (Mark m : s.getSpans(0, s.length(), Mark.class)) s.removeSpan(m);
            for (Ink m : s.getSpans(0, s.length(), Ink.class)) s.removeSpan(m);
            f.view.invalidate();
        }
    }

    private static Spannable spannable(TextView tv) {
        CharSequence t = tv.getText();
        if (t instanceof Spannable) return (Spannable) t;
        tv.setText(new SpannableString(t), TextView.BufferType.SPANNABLE);
        return (Spannable) tv.getText();
    }

    /** Brings the mark to a third of the way down the list's view. */
    private void reveal(Found f) {
        Layout layout = f.view.getLayout();
        if (layout == null) return;
        int y = layout.getLineTop(layout.getLineForOffset(f.start));
        View c = f.view;
        while (c != content) {
            y += c.getTop();
            ViewParent up = c.getParent();
            if (!(up instanceof View)) return;
            c = (View) up;
        }
        scroll.smoothScrollTo(0, Math.max(0, y - scroll.getHeight() / 3));
    }

    private void update() {
        bar.set(query, at, found.size());
    }
}
