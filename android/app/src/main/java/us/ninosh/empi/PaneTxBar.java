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

/**
 * What the session cost, docked in the pane page's header (web TranscriptBar.tsx with a top-bar slot): the chip beside the title shows
 * the figure and a chevron; its details open under the header with the reading tools, the split and the sub-agents. A touch anywhere
 * else closes them and still does its own thing.
 */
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
    private final TextView chip;
    private final PaneScreen.CappedScroll scroll;
    private final LinearLayout box;
    private final TouchWatch.Down away = this::outside;
    private Palette p;
    private JSONObject totals;
    private JSONArray children;
    private boolean canTop;
    private boolean busy;
    private boolean shown;
    private boolean covered;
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
        chip = UiKit.text(host, "", 13, p.text, false);
        chip.setGravity(Gravity.CENTER_VERTICAL);
        chip.setMinHeight(UiKit.dp(host, 44));
        chip.setSingleLine();
        chip.setPadding(UiKit.dp(host, 6), 0, UiKit.dp(host, 2), 0);
        chip.setContentDescription("Session totals");
        chip.setOnClickListener(v -> setOpen(!open));
        UsageTouch.named(chip, "Session totals");
        chip.setVisibility(View.GONE);
        box = UiKit.column(host);
        scroll = new PaneScreen.CappedScroll(host);
        scroll.addView(box, new android.view.ViewGroup.LayoutParams(-1, -2));
        scroll.setVisibility(View.GONE);
    }

    /** The chip for the page's header row. */
    View chip() {
        return chip;
    }

    /** The details, for the place under the header. */
    View detail() {
        return scroll;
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
        shown = true;
        draw();
    }

    /** The page shows the terminal screen instead of the transcript. */
    void cover(boolean on) {
        if (covered == on) return;
        covered = on;
        if (on) setOpen(false);
        draw();
    }

    /** Nothing to read yet, or select mode has the transcript: no chip, no details. */
    void hide() {
        shown = false;
        setOpen(false);
        draw();
    }

    void release() {
        TouchWatch.remove(away);
    }

    private void setOpen(boolean next) {
        if (open == next) return;
        open = next;
        if (open) TouchWatch.add(away);
        else TouchWatch.remove(away);
        draw();
    }

    private void outside(float x, float y) {
        if (!inside(chip, x, y) && !inside(scroll, x, y)) setOpen(false);
    }

    private static boolean inside(View v, float x, float y) {
        int[] at = new int[2];
        v.getLocationOnScreen(at);
        return x >= at[0] && x < at[0] + v.getWidth() && y >= at[1] && y < at[1] + v.getHeight();
    }

    private void draw() {
        boolean visible = shown && !covered;
        chip.setVisibility(visible ? View.VISIBLE : View.GONE);
        chip.setTextColor(p.text);
        chip.setText(PaneHeadFormat.shortTotals(totals) + (open ? " \u25b4" : " \u25be"));
        box.removeAllViews();
        scroll.setVisibility(visible && open ? View.VISIBLE : View.GONE);
        if (!visible || !open) return;
        box.setBackground(UiKit.shape(host, p.sheet, p.border, 0, 0));
        box.setPadding(UiKit.dp(host, 10), UiKit.dp(host, 4), UiKit.dp(host, 10), UiKit.dp(host, 6));
        box.addView(tools());
        String label = totals != null && totals.optDouble("tokens", 0) > 0 ? PaneHeadFormat.totalsLabel(totals) : "Session";
        box.addView(UiKit.text(host, label, 12, p.muted, false));
        String io = totals == null ? "" : PaneHeadFormat.tokenSplit(totals);
        String split = totals == null ? "" : PaneTxSubs.splitLabel(totals);
        if (!io.isEmpty()) box.addView(UiKit.text(host, io, 12, p.muted, false));
        if (!split.isEmpty()) box.addView(UiKit.text(host, split, 12, p.muted, false));
        subs();
    }

    private PaneHeadFlow tools() {
        PaneHeadFlow row = new PaneHeadFlow(host, 8);
        if (canTop) tool(row, "First message", "Go to the first message", onTop).setEnabled(!busy);
        tool(row, pinned > 0 ? "Pinned " + pinned : "Pinned", "Pinned messages (" + pinned + ")", onPins);
        tool(row, "Search", "Search this session", onSearch);
        tool(row, "Select text", "Select text to copy", onSelect);
        return row;
    }

    private Button tool(PaneHeadFlow row, String text, String says, Runnable run) {
        Button b = UiKit.button(host, p, text, UiKit.PLAIN, v -> {
            setOpen(false);
            run.run();
        });
        b.setContentDescription(says);
        UsageTouch.named(b, "Reading tool: " + (text.startsWith("Pinned") ? "Pinned" : text));
        row.addView(b);
        return b;
    }

    private void subs() {
        if (children == null) return;
        long now = System.currentTimeMillis();
        List<PaneTxSubs.Row> rows = PaneTxSubs.rows(children, allSubs, now);
        for (PaneTxSubs.Row r : rows) {
            LinearLayout line = UiKit.column(host);
            line.setPadding(UiKit.dp(host, 14 * r.depth), UiKit.dp(host, 6), 0, 0);
            String who = r.agentName.isEmpty() ? "sub-agent" : r.agentName;
            line.addView(UiKit.text(host, who + " \u00b7 " + r.title, 14, p.text, false));
            String when = PaneOrder.timeAgo(r.updated, now);
            String small = (r.usage.isEmpty() ? "" : r.usage + " \u00b7 ") + (when.equals("now") ? "just now" : when + " ago") + (r.tokens > 0 ? " \u00b7 " + PaneHeadFormat.compact(r.tokens) : "");
            line.addView(UiKit.text(host, small, 12, p.muted, false));
            line.setMinimumHeight(UiKit.dp(host, 44));
            UsageTouch.named(line, "Open a sub-agent");
            line.setOnClickListener(v -> {
                setOpen(false);
                opener.open(r.id);
            });
            box.addView(line);
        }
        int hidden = PaneTxSubs.rows(children, true, now).size() - rows.size();
        if (!allSubs && hidden > 0) box.addView(UiKit.button(host, p, "Show " + hidden + " older", UiKit.PLAIN, v -> {
            allSubs = true;
            draw();
        }), UiKit.lp(-1, -2, 0, UiKit.dp(host, 8), 0, 0));
    }
}
