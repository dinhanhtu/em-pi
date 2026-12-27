package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import java.util.Arrays;
import java.util.List;

/**
 * Terminal text with ANSI colours (the web's Screen), shown natively selectable. It follows new output only while the
 * reader is at the bottom and never while a search is marking matches. A terminal is wider than a phone and wrapping its
 * lines tears boxes and rules apart, so by default lines stay whole and the text is sized (8 to 16) so the widest fits
 * the width, anything wider scrolling sideways; wrapping sizes at 12 to 16 instead. The reader's bump goes on top.
 */
final class PaneTermScreen implements PaneTermFindBar.Listener, PaneTermPane.Listener {
    private final FrameLayout root;
    private final PaneTermFindBar bar;
    private final PaneTermPane pane;
    private Palette p;

    private String raw = "";
    private boolean wrap;
    private int bump;
    private boolean pinned = true;
    private boolean pendingFocus;
    private boolean selectingHold; // text changed while the reader holds a selection: it is shown once released
    private boolean finding;
    private int at = -1; // the chosen match; -1 is the last, where the latest output is

    private String parsedFor;
    private boolean parsedDark;
    private List<PaneTermAnsi.Span> parsed;
    private String visible = "";
    private int[] starts = new int[0];
    private int current;
    // What the text view currently shows, so an identical refresh leaves its selection and scroll alone.
    private Palette shownPalette;
    private float shownSize;
    private int[] shownStarts;
    private int shownCurrent = -1;
    private int shownLength;
    private String shownText;

    PaneTermScreen(Activity host, Palette p) {
        this.p = p;
        root = new FrameLayout(host);
        LinearLayout column = UiKit.column(host);
        root.addView(column, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bar = new PaneTermFindBar(host, p, this);
        bar.view().setVisibility(View.GONE);
        column.addView(bar.view(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        pane = new PaneTermPane(host, p, this);
        column.addView(pane.view(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    }

    View view() {
        return root;
    }

    boolean finding() {
        return finding;
    }

    void setWrap(boolean wrap) {
        if (wrap == this.wrap) return;
        this.wrap = wrap;
        pane.mount(wrap);
        shownText = null;
        refresh(false);
    }

    void setBump(int bump) {
        if (bump == this.bump) return;
        this.bump = bump;
        refresh(false);
    }

    void setText(String ansi) {
        if (ansi.equals(raw) && !selectingHold) return;
        raw = ansi;
        refresh(true);
    }

    /** Pin to the end and keep following, as after running a command. */
    void follow() {
        pinned = true;
        settle();
    }

    void openFind() {
        finding = true;
        bar.view().setVisibility(View.VISIBLE);
        bar.focus();
        refresh(false);
    }

    void closeFind() {
        if (!finding) return;
        finding = false;
        bar.blur();
        bar.view().setVisibility(View.GONE);
        refresh(false);
    }

    void relook(Palette np) {
        p = np;
        bar.relook(np);
        pane.relook(np);
        refresh(false);
    }

    static String trimBlankTail(String text) {
        return PaneTermAnsi.trimBlankTail(text);
    }

    @Override public void onQuery(String query) {
        at = -1;
        pendingFocus = true;
        refresh(false);
    }

    @Override public void onStep(int by) {
        if (starts.length == 0) return;
        at = PaneTermFind.step(current, by, starts.length);
        pendingFocus = true;
        refresh(false);
    }

    @Override public void onClose() {
        closeFind();
    }

    @Override public void onWidth(double widthDp) {
        refresh(false);
    }

    @Override public void onLayout() {
        settle();
    }

    @Override public void onScrolled(boolean atBottom) {
        pinned = atBottom;
    }

    private boolean marking() {
        return finding && !bar.query().isEmpty();
    }

    private void refresh(boolean fromText) {
        double width = pane.widthDp();
        float size = PaneTermSize.bump(PaneTermSize.fit(width, PaneTermSize.cols(raw), wrap ? 12 : 8, 16), bump);
        // A rule as wide as the terminal would fill several rows wrapped, so it is cut to one; not while searching,
        // whose match positions are counted in the whole text.
        String shown = wrap && !marking() ? PaneTermSize.clipRules(raw, PaneTermSize.colsFor(width, size)) : raw;
        if (parsedFor == null || !parsedFor.equals(shown) || parsedDark != p.dark) {
            parsed = PaneTermAnsi.parse(shown, p.dark);
            parsedFor = shown;
            parsedDark = p.dark;
            StringBuilder b = new StringBuilder();
            for (PaneTermAnsi.Span s : parsed) b.append(s.text);
            visible = b.toString();
        }
        String query = bar.query();
        starts = marking() ? PaneTermFind.starts(visible, query) : new int[0];
        current = PaneTermFind.current(at, starts.length);
        bar.count(starts.length, current);
        int length = marking() ? query.length() : 0;

        boolean same = p == shownPalette && size == shownSize && current == shownCurrent && length == shownLength
            && shown.equals(shownText) && Arrays.equals(starts, shownStarts);
        selectingHold = fromText && pane.hasSelection() && !same;
        if (!same && !selectingHold) {
            pane.show(PaneTermRender.build(PaneTermFind.highlight(parsed, starts, length, current), p), size);
            shownPalette = p;
            shownSize = size;
            shownStarts = starts;
            shownCurrent = current;
            shownLength = length;
            shownText = shown;
        }
        settle();
    }

    /** After a layout or a refresh: scroll to the current match, or to the end when the reader is following. */
    private void settle() {
        if (pane.ready()) {
            if (pendingFocus) {
                pendingFocus = false;
                if (marking() && starts.length > 0) pane.scrollToMatch(starts[current]);
            } else if (pinned && !marking()) {
                pane.scrollToEnd();
            }
        }
        pane.buttons();
    }
}
