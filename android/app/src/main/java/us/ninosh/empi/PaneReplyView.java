package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;

import org.json.JSONObject;

/**
 * The pane's last reply as Markdown (web card-reply). Slot: under the prompt and search hit, above the reply foot.
 * A reply of more than a few lines folds to three with a fade; a tap folds and unfolds it, and `setCollapseAll`
 * is the list-wide fold toggle, which a tap on one reply then overrides.
 */
final class PaneReplyView implements PaneSection, PaneHeadReply {
    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private final PaneReplyClip clip;
    private final PaneReplyRender render;
    private String source = "";
    private String rendered;
    private String translatedFrom;
    private String translation;
    private boolean collapseAll;
    private Boolean override;
    private Runnable changed = () -> {};

    PaneReplyView(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.row(host);
        View bar = new View(host);
        bar.setBackgroundColor(p.accent);
        root.addView(bar, new LinearLayout.LayoutParams(UiKit.dp(host, 3), ViewGroup.LayoutParams.MATCH_PARENT));
        clip = new PaneReplyClip(host, p.surface);
        clip.setPadding(UiKit.dp(host, 10), 0, 0, 0);
        root.addView(clip, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        render = new PaneReplyRender(host, p, this::toggle, null).tapName("Fold the reply").gap(PaneMini.on(host) ? 5 : 8);
        root.setVisibility(View.GONE);
    }

    /** The text size of the reply (the card of the Panes list reads a little smaller than a full page). */
    PaneReplyView text(float sp) {
        render.size(sp);
        return this;
    }

    @Override
    public View view() {
        return root;
    }

    /** The reply as the person reads it in English; Copy puts this on the clipboard. */
    String text() {
        return source;
    }

    /** Called when the fold changes, so the actions row can relabel its Expand/Collapse button. */
    void onFold(Runnable r) {
        changed = r;
    }

    /** Shows `vi` while the reply is still the text it was made from; null goes back to English. */
    void translation(String from, String vi) {
        translatedFrom = from;
        translation = vi;
        draw();
    }

    void setCollapseAll(boolean all) {
        if (collapseAll == all) return;
        collapseAll = all;
        override = null;
        fold();
    }

    @Override
    public void update(PaneInfo pane, long now) {
        JSONObject raw = pane.raw;
        String md = raw != null && !raw.isNull("lastReplyMd") ? raw.optString("lastReplyMd", "") : "";
        if (md.isEmpty() && raw != null && !raw.isNull("lastReply")) md = raw.optString("lastReply", "");
        if (md.isEmpty() && pane.lastReply != null) md = pane.lastReply;
        source = md;
        draw();
    }

    private String shown() {
        return translation != null && source.equals(translatedFrom) ? translation : source;
    }

    private void draw() {
        root.setVisibility(source.isEmpty() ? View.GONE : View.VISIBLE);
        String text = shown();
        if (!text.equals(rendered)) {
            rendered = text;
            clip.removeAllViews();
            render.into(clip, PaneReplyBlocks.parse(text));
        }
        fold();
    }

    private void fold() {
        clip.limit(collapsed() ? UiKit.dp(host, 72) : 0);
        changed.run();
    }

    @Override
    public boolean collapsible() {
        return isCollapsible(source);
    }

    /** One short line has nothing to fold. */
    static boolean isCollapsible(String text) {
        return !text.isEmpty() && (text.contains("\n") || text.length() > 110);
    }

    @Override
    public boolean collapsed() {
        return collapsible() && (override != null ? override : collapseAll);
    }

    @Override
    public void toggle() {
        if (!collapsible()) return;
        override = !collapsed();
        fold();
    }
}
