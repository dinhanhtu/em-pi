package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/** The slim row above the messages (web TranscriptBar.tsx): what the session cost, tap for the split and its sub-agents, and the way back to the first message. */
final class PaneTxBar {
    /** What the bar asks of the page: it holds no session of its own. */
    interface Opener {
        void open(String sessionId);
    }

    private final Activity host;
    private final Runnable onTop;
    private final Runnable onSearch;
    private final Runnable onPins;
    private final Runnable onSelect;
    private final Opener opener;
    private final LinearLayout box;
    private Palette p;
    private JSONObject totals;
    private JSONArray children;
    private boolean canTop;
    private boolean busy;
    private boolean open;
    private boolean allSubs;
    private int pinned;

    PaneTxBar(Activity host, Palette p, Runnable onTop, Runnable onSearch, Runnable onPins, Runnable onSelect, Opener opener) {
        this.host = host;
        this.p = p;
        this.onTop = onTop;
        this.onSearch = onSearch;
        this.onPins = onPins;
        this.onSelect = onSelect;
        this.opener = opener;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    void update(JSONObject totals, JSONArray children, boolean canTop, boolean busy, int pinned) {
        this.pinned = pinned;
        this.totals = totals;
        this.children = children;
        this.canTop = canTop;
        this.busy = busy;
        draw();
    }

    private void draw() {
        box.removeAllViews();
        box.setBackground(UiKit.shape(host, p.sheet, p.border, 0, 0));
        String io = totals == null ? "" : PaneHeadFormat.tokenSplit(totals);
        String split = totals == null ? "" : PaneTxSubs.splitLabel(totals);
        // Select text lives in the detail, so there is always one to open.
        boolean more = true;
        String label = totals != null && totals.optDouble("tokens", 0) > 0 ? PaneHeadFormat.totalsLabel(totals) : "Session";
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView summary = UiKit.text(host, more ? label + (open ? "  \u25b4" : "  \u25be") : label, 13, p.text, false);
        summary.setGravity(Gravity.CENTER_VERTICAL);
        summary.setMinHeight(UiKit.dp(host, 44));
        summary.setPadding(UiKit.dp(host, 14), 0, 0, 0);
        if (more) summary.setOnClickListener(v -> {
            open = !open;
            draw();
        });
        row.addView(summary, new LinearLayout.LayoutParams(0, -2, 1));
        if (canTop) {
            Button top = UiKit.button(host, p, "Top", UiKit.PLAIN, v -> onTop.run());
            top.setContentDescription("Go to the first message");
            top.setEnabled(!busy);
            row.addView(top, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, UiKit.dp(host, 4), 0));
        }
        Button pins = UiKit.button(host, p, pinned > 0 ? "Pinned " + pinned : "Pinned", UiKit.PLAIN, v -> onPins.run());
        pins.setContentDescription("Pinned messages (" + pinned + ")");
        row.addView(pins, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 4), 0));
        Button search = UiKit.button(host, p, "Search", UiKit.PLAIN, v -> onSearch.run());
        search.setContentDescription("Search this session");
        row.addView(search, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 10), 0));
        box.addView(row);
        if (open && more) box.addView(detail(io, split));
        box.setVisibility(View.VISIBLE);
    }

    private LinearLayout detail(String io, String split) {
        LinearLayout d = UiKit.column(host);
        d.setPadding(UiKit.dp(host, 14), 0, UiKit.dp(host, 14), UiKit.dp(host, 6));
        if (!io.isEmpty()) d.addView(UiKit.text(host, io, 12, p.muted, false));
        if (!split.isEmpty()) d.addView(UiKit.text(host, split, 12, p.muted, false));
        Button select = UiKit.button(host, p, "Select text", UiKit.PLAIN, v -> {
            open = false;
            onSelect.run();
        });
        select.setContentDescription("Select text to copy");
        d.addView(select, UiKit.lp(-2, -2, 0, UiKit.dp(host, 4), 0, 0));
        if (children == null) return d;
        long now = System.currentTimeMillis();
        List<PaneTxSubs.Row> shown = PaneTxSubs.rows(children, allSubs, now);
        for (PaneTxSubs.Row r : shown) {
            LinearLayout line = UiKit.column(host);
            line.setPadding(UiKit.dp(host, 14 * r.depth), UiKit.dp(host, 6), 0, 0);
            String who = r.agentName.isEmpty() ? "sub-agent" : r.agentName;
            line.addView(UiKit.text(host, who + " \u00b7 " + r.title, 14, p.text, false));
            String when = PaneOrder.timeAgo(r.updated, now);
            String small = (r.usage.isEmpty() ? "" : r.usage + " \u00b7 ") + (when.equals("now") ? "just now" : when + " ago") + (r.tokens > 0 ? " \u00b7 " + PaneHeadFormat.compact(r.tokens) : "");
            line.addView(UiKit.text(host, small, 12, p.muted, false));
            line.setMinimumHeight(UiKit.dp(host, 44));
            line.setOnClickListener(v -> {
                open = false;
                opener.open(r.id);
            });
            d.addView(line);
        }
        int hidden = PaneTxSubs.rows(children, true, now).size() - shown.size();
        if (!allSubs && hidden > 0) d.addView(UiKit.button(host, p, "Show " + hidden + " older", UiKit.PLAIN, v -> {
            allSubs = true;
            draw();
        }), UiKit.lp(-1, -2, 0, UiKit.dp(host, 8), 0, 0));
        return d;
    }
}
