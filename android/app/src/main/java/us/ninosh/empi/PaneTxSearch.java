package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;

import java.util.ArrayList;
import java.util.List;

/**
 * Search for a word anywhere in the session, not only in what is loaded (web TranscriptSearch.tsx): the server reads the
 * whole file from its end, newest match first, in steps. The results stay when the panel is closed and opened again.
 */
final class PaneTxSearch {
    interface Picker {
        /** Open the session at the message `id`, which starts at byte offset `at`; `query` is the word to mark, null for none. */
        void pick(String id, long at, String query);
    }

    private final Activity host;
    private final PaneTxJump jump;
    private final Picker picker;
    private final LinearLayout panel;
    private Palette p;
    private PaneTxSearchBar bar;
    private LinearLayout results;
    private String id;
    private String text = "";
    private String query = "";
    private List<PaneTxAnswer.Hit> hits = new ArrayList<>();
    private Long cursor;
    private long size;
    private boolean busy;
    private boolean searched;
    private String error;
    private int run;

    PaneTxSearch(Activity host, Palette p, Picker picker) {
        this.host = host;
        this.p = p;
        this.picker = picker;
        jump = new PaneTxJump(host, p, (hit, at, none) -> {
            close();
            picker.pick(hit, at, null);
        });
        panel = UiKit.column(host);
        panel.setClickable(true);
        panel.setVisibility(View.GONE);
        build();
    }

    View view() {
        return panel;
    }

    boolean isOpen() {
        return panel.getVisibility() == View.VISIBLE;
    }

    /** Another session's results are not this one's. */
    void open(String sessionId) {
        if (!sessionId.equals(id)) clear();
        id = sessionId;
        jump.open(sessionId);
        panel.setVisibility(View.VISIBLE);
        bar.focus();
    }

    void close() {
        panel.setVisibility(View.GONE);
        bar.blur();
    }

    void relook(Palette next) {
        text = bar.text();
        p = next;
        jump.relook(next);
        build();
    }

    void release() {
        run++;
    }

    private void build() {
        panel.removeAllViews();
        panel.setBackgroundColor(p.bg);
        bar = new PaneTxSearchBar(host, p, text, this::submit, this::close);
        panel.addView(bar.view());
        panel.addView(jump.view());
        ScrollView scroll = new ScrollView(host);
        results = UiKit.column(host);
        results.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), UiKit.dp(host, 24));
        scroll.addView(results);
        panel.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        render();
    }

    private void clear() {
        run++;
        text = "";
        query = "";
        hits = new ArrayList<>();
        cursor = null;
        size = 0;
        busy = false;
        searched = false;
        error = null;
        if (bar != null) bar.setText("");
        render();
    }

    private void submit() {
        String q = bar.text().trim();
        if (q.length() < 2) {
            error = "Type at least 2 characters.";
            render();
            return;
        }
        query = q;
        hits = new ArrayList<>();
        searched = true;
        error = null;
        step(q, null, ++run);
    }

    /** Reads on from `before` until there are matches to show (a stretch with none is skipped over) or the start is reached. */
    private void step(String q, Long before, int mine) {
        busy = true;
        String path = "/api/sessions/" + id + "?q=" + Uri.encode(q)
                + (before == null ? "" : "&before=" + before);
        Bg.run(host, () -> new PaneTxAnswer(NativeApi.get(host, path)), (a, e) -> {
            if (run != mine) return;
            if (a == null) {
                busy = false;
                error = e == null ? "Search failed." : e.getMessage();
            } else {
                int had = hits.size();
                hits.addAll(a.hits);
                cursor = a.cursor;
                size = a.size;
                if (a.cursor != null && hits.size() == had) {
                    render();
                    step(q, a.cursor, mine);
                    return;
                }
                busy = false;
                if (!hits.isEmpty()) bar.remember(q);
            }
            render();
        });
    }

    private void render() {
        results.removeAllViews();
        boolean canClear = !text.isEmpty() || !bar.text().isEmpty() || busy || searched || error != null;
        if (canClear) {
            LinearLayout line = UiKit.row(host);
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.addView(UiKit.button(host, p, "Clear", UiKit.PLAIN, v -> clear()));
            if (searched && error == null) line.addView(UiKit.text(host, hits.size() + (hits.size() == 1 ? " match" : " matches"), 13, p.muted, false));
            results.addView(line);
        }
        if (error != null) results.addView(PaneTxFoot.note(host, error, p.bad));
        for (PaneTxAnswer.Hit h : hits) results.addView(PaneTxHitCard.make(host, p, h, query, () -> {
            close();
            picker.pick(h.id, h.at, query);
        }), UiKit.lp(-1, -2, 0, 0, 0, UiKit.dp(host, 8)));
        Integer pct = PaneTxLogic.searchedPercent(cursor, size);
        if (searched && !busy && error == null && hits.isEmpty()) results.addView(PaneTxFoot.note(host, "No message has \u201c" + query + "\u201d.", p.muted));
        if (busy) results.addView(PaneTxFoot.note(host, "Searching" + (pct != null && cursor != null ? " \u00b7 " + pct + "% of the session" : "") + "\u2026", p.muted));
        if (!busy && cursor != null) results.addView(UiKit.button(host, p, "Search older" + (pct != null ? " (" + pct + "% searched)" : ""), UiKit.PLAIN, v -> step(query, cursor, ++run)));
        if (!busy && searched && cursor == null && !hits.isEmpty()) results.addView(PaneTxFoot.note(host, hits.size() + (hits.size() == 1 ? " message" : " messages") + ", to the start of the session.", p.muted));
    }
}
