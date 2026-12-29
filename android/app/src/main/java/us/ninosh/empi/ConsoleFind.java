package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Find in the Console's outputs (web ConsoleView's Find bar): one search over every run that is not folded, newest run first, the
 * bar's "n/N" counted over all of them, the match in view marked in the accent and the others dimmer, and "Only" cutting each output
 * to the lines that match.
 */
final class ConsoleFind implements PaneTermFindBar.Listener {
    /** What one run's card needs to draw the search over its output. */
    static final class Look {
        static final Look NONE = new Look("", false, -1, false);

        final String query;
        final boolean only;
        /** The match to mark as the current one, counted inside this run's output; -1 when it is in another run. */
        final int current;
        /** Whether the card is to bring that match into view: only after the reader typed or stepped, not on a poll. */
        final boolean scroll;

        Look(String query, boolean only, int current, boolean scroll) {
            this.query = query;
            this.only = only;
            this.current = current;
            this.scroll = scroll;
        }

        boolean searching() {
            return !query.isEmpty();
        }
    }

    private final Activity host;
    private final Runnable changed;
    private PaneTermFindBar bar;
    private boolean open;
    private boolean only;
    /** The chosen match over all the runs, or -1 for the last one. */
    private int at = -1;
    private int total;
    private int here;
    /** Goes up with every change the reader makes; a card scrolls only for one it has not yet shown. */
    private int serial;
    private int shown;

    ConsoleFind(Activity host, Runnable changed) {
        this.host = host;
        this.changed = changed;
    }

    /** A new, shut bar: the screen is built again on a look change, which ends a search. */
    View build(Palette p) {
        open = false;
        only = false;
        at = -1;
        FrameLayout tool = new FrameLayout(host);
        paintOnly(p, tool);
        bar = new PaneTermFindBar(host, p, this, "Find in the output", "Find in the output of the runs", tool);
        bar.view().setVisibility(View.GONE);
        return bar.view();
    }

    private void paintOnly(Palette p, FrameLayout tool) {
        tool.removeAllViews();
        TextView chip = PaneListChips.chip(host, p, "Only", only, v -> {
            only = !only;
            serial++;
            paintOnly(p, tool);
            changed.run();
        });
        chip.setContentDescription("Show only the lines that match");
        tool.addView(chip, new FrameLayout.LayoutParams(-2, -2));
    }

    void toggle() {
        open = !open;
        bar.view().setVisibility(open ? View.VISIBLE : View.GONE);
        if (open) bar.focus();
        else bar.blur();
        at = -1;
        serial++;
        changed.run();
    }

    private String query() {
        return open ? bar.query() : "";
    }

    /** What the cards were last drawn from: a change of it means they are made again. */
    String key() {
        return query() + "|" + only + "|" + at + "|" + serial;
    }

    /**
     * One look per run, in the order the runs are listed. `outputs[i]` is the text the card shows, or null when it is folded and so
     * not searched. Tells the bar how many matches there are and which one is current.
     */
    Look[] looks(String[] outputs) {
        Look[] out = new Look[outputs.length];
        String q = query();
        int[] counts = new int[outputs.length];
        total = 0;
        for (int i = 0; i < outputs.length; i++) {
            counts[i] = q.isEmpty() || outputs[i] == null ? 0 : PaneTermFind.starts(ConsoleLogic.plain(outputs[i]), q).length;
            total += counts[i];
        }
        here = PaneTermFind.current(at, total);
        bar.count(total, here);
        boolean scroll = serial != shown;
        shown = serial;
        int[] current = currents(counts, here);
        for (int i = 0; i < out.length; i++) out[i] = q.isEmpty() ? Look.NONE : new Look(q, only, current[i], scroll);
        return out;
    }

    /** Where the `here`-th match over all the runs falls: its number inside its own run, and -1 for every other run. */
    static int[] currents(int[] counts, int here) {
        int[] out = new int[counts.length];
        int before = 0;
        for (int i = 0; i < counts.length; i++) {
            int local = here - before;
            out[i] = local >= 0 && local < counts[i] ? local : -1;
            before += counts[i];
        }
        return out;
    }

    /** The lines of coloured output that contain `query`, still coloured: a span is cut at each line break so a colour carries across lines. */
    static List<PaneTermAnsi.Span> keepLines(List<PaneTermAnsi.Span> spans, String query) {
        List<List<PaneTermAnsi.Span>> lines = new ArrayList<>();
        List<PaneTermAnsi.Span> line = new ArrayList<>();
        lines.add(line);
        for (PaneTermAnsi.Span s : spans) {
            for (int from = 0; from < s.text.length(); ) {
                int nl = s.text.indexOf('\n', from);
                int to = nl < 0 ? s.text.length() : nl + 1;
                line.add(new PaneTermAnsi.Span(s.text.substring(from, to), s.style));
                if (nl >= 0) {
                    line = new ArrayList<>();
                    lines.add(line);
                }
                from = to;
            }
        }
        List<PaneTermAnsi.Span> out = new ArrayList<>();
        for (List<PaneTermAnsi.Span> l : lines) {
            if (PaneTermFind.starts(text(l), query).length > 0) out.addAll(l);
        }
        return out;
    }

    static String text(List<PaneTermAnsi.Span> spans) {
        StringBuilder sb = new StringBuilder();
        for (PaneTermAnsi.Span s : spans) sb.append(s.text);
        return sb.toString();
    }

    @Override
    public void onQuery(String query) {
        at = -1;
        serial++;
        changed.run();
    }

    @Override
    public void onStep(int by) {
        if (total == 0) return;
        at = PaneTermFind.step(here, by, total);
        serial++;
        changed.run();
    }

    @Override
    public void onClose() {
        if (open) toggle();
    }
}
