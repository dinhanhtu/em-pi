package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TableLayout;
import android.widget.TableRow;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import us.ninosh.empi.PaneReplyBlocks.Block;
import us.ninosh.empi.PaneReplyBlocks.Item;

/** A reply's blocks as native views (the web's Markdown.tsx): the same subset, with maths and diagrams drawn as pictures (PaneDiagram). */
final class PaneReplyRender {
    private final Activity host;
    private final Palette p;
    private final Runnable tap;
    private final String pane;
    private float size = 15;
    private int gap = 8;
    private boolean selectable;
    private Heads heads;
    private DocLinks.Target docs;
    private PaneReplySpans.Paths paths;
    private String tapName;

    /** The space between blocks in dp: the Mini layout tightens it, as the web's `.pane-mini .md-p`. */
    PaneReplyRender gap(int dp) {
        gap = dp;
        return this;
    }

    /** Told of every heading as it is drawn, so a page can offer a contents list that scrolls to them. */
    interface Heads {
        void head(int level, String text, View view);
    }

    PaneReplyRender heads(Heads next) {
        heads = next;
        return this;
    }

    /** Relative links in the text open other project files or scroll to a heading (a file read as a page); without it they read as typed. */
    PaneReplyRender docs(DocLinks.Target next) {
        docs = next;
        return this;
    }

    /** Project paths in the text open in the pane's Explorer (a pane's chat only). */
    PaneReplyRender paths(PaneReplySpans.Paths next) {
        paths = next;
        return this;
    }

    /** Text the phone's handles can select; for a view where a tap does nothing else (a routine's output, a gate's question). */
    PaneReplyRender selectable() {
        selectable = true;
        return this;
    }

    /** What the usage log calls a tap on prose, so a reply that folds is told apart from message text where a tap does nothing. */
    PaneReplyRender tapName(String name) {
        tapName = name;
        return this;
    }

    /** The text size of paragraphs, lists and quotes (the compact pane page reads 14). */
    PaneReplyRender size(float sp) {
        size = sp;
        return this;
    }

    /**
     * `tap` runs when prose is tapped away from a link (e.g. folding a card reply); `null` leaves prose passive so
     * selection works without a no-op click handler. A picture on the host is fetched through `pane`; with none (a card
     * in a list, as on the web) it stays as its name.
     */
    PaneReplyRender(Activity host, Palette p, Runnable tap, String pane) {
        this.host = host;
        this.p = p;
        this.tap = tap;
        this.pane = pane;
    }

    void into(LinearLayout out, List<Block> blocks) {
        for (Block b : blocks) {
            View v = block(b);
            if (v != null) out.addView(v, UiKit.wide(host, gap));
        }
    }

    private TextView prose(String text, float sp, int color) {
        return prose(runs(text), sp, color);
    }

    private List<PaneReplyInline.Run> runs(String text) {
        List<PaneReplyInline.Run> parsed = PaneReplyInline.parse(text);
        return docs == null ? parsed : DocLinks.mark(parsed);
    }

    private TextView prose(List<PaneReplyInline.Run> runs, float sp, int color) {
        TextView t = UiKit.text(host, PaneReplySpans.build(runs, p, docs, paths), sp, color, false);
        PaneReplySpans.linkTaps(t);
        if (tap != null) t.setOnClickListener(v -> tap.run());
        if (tapName != null) UsageTouch.named(t, tapName);
        if (selectable) t.setTextIsSelectable(true);
        PaneInlineMath.draw(host, p, runs, () -> t.setText(PaneReplySpans.build(runs, p, docs, paths)));
        return t;
    }

    /** Prose that may hold pictures: they sit between the lines of text around them, since a text view cannot flow around one. */
    private View body(String text, float sp, int color) {
        List<PaneReplyInline.Run> runs = runs(text);
        boolean pictures = false;
        for (PaneReplyInline.Run r : runs) pictures |= (r.flags & PaneReplyInline.IMAGE) != 0;
        if (!pictures) return prose(runs, sp, color);
        LinearLayout col = UiKit.column(host);
        List<PaneReplyInline.Run> words = new ArrayList<>();
        for (PaneReplyInline.Run r : runs) {
            if ((r.flags & PaneReplyInline.IMAGE) == 0) {
                words.add(r);
                continue;
            }
            say(col, words, sp, color);
            col.addView(picture(r), UiKit.wide(host, 6));
        }
        say(col, words, sp, color);
        return col;
    }

    private void say(LinearLayout col, List<PaneReplyInline.Run> words, float sp, int color) {
        boolean blank = true;
        for (PaneReplyInline.Run r : words) blank &= r.text.trim().isEmpty();
        if (!blank) col.addView(prose(new ArrayList<>(words), sp, color));
        words.clear();
    }

    private View picture(PaneReplyInline.Run r) {
        String name = r.text.isEmpty() ? r.url : r.text + " (" + r.url + ")";
        if (!PaneReplyInline.isHostPath(r.url)) {
            // A web address stays a link, so a reply cannot make the phone load it.
            boolean web = r.url.matches("(?i)^https?:.*");
            return prose(Collections.singletonList(new PaneReplyInline.Run(r.text.isEmpty() ? r.url : r.text, 0, web ? r.url : null)), size, p.text);
        }
        LinearLayout holder = UiKit.column(host);
        Runnable asText = () -> {
            holder.removeAllViews();
            holder.addView(prose(Collections.singletonList(new PaneReplyInline.Run(name, PaneReplyInline.CODE, null)), size, p.text));
        };
        if (pane == null) {
            asText.run();
            return holder;
        }
        String url = PaneHeadHttp.path(pane, "explorer/image") + "?path=" + Uri.encode(r.url);
        holder.addView(PaneTxPicture.inline(host, p, url, asText), new LinearLayout.LayoutParams(-1, -2));
        return holder;
    }

    private View block(Block b) {
        switch (b.kind) {
            case HEADING: {
                TextView t = prose(b.text, b.level == 1 ? 17 : b.level == 2 ? 16 : size, p.text);
                t.setTypeface(t.getTypeface(), Typeface.BOLD);
                t.setPadding(0, UiKit.dp(host, 4), 0, 0);
                if (heads != null) heads.head(b.level, GitDocsLogic.headingText(b.text), t);
                return t;
            }
            case RULE: {
                View v = new View(host);
                v.setBackgroundColor(p.border);
                v.setLayoutParams(UiKit.lp(ViewGroup.LayoutParams.MATCH_PARENT, UiKit.dp(host, 1), 0, UiKit.dp(host, 4), 0, UiKit.dp(host, 4)));
                return v;
            }
            case MATH:
                return PaneDiagram.of(host, p, "math", b.text, mono(b.text, 13));
            case CODE:
                String drawn = b.closed ? PaneDiagram.kindOf(b.lang) : null;
                if (drawn != null) return PaneDiagram.of(host, p, drawn, b.text, code(b.text));
                return code(b.text);
            case QUOTE: {
                LinearLayout row = UiKit.row(host);
                View bar = new View(host);
                bar.setBackgroundColor(p.border);
                row.addView(bar, new LinearLayout.LayoutParams(UiKit.dp(host, 3), ViewGroup.LayoutParams.MATCH_PARENT));
                TextView t = prose(b.text, size, p.muted);
                t.setPadding(UiKit.dp(host, 10), 0, 0, 0);
                row.addView(t);
                return row;
            }
            case LIST:
                return list(b.items);
            case TABLE:
                return table(b);
            case CALLOUT:
                return callout(b);
            default:
                return body(b.text, size, p.text);
        }
    }

    private View mono(String text, float sp) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        TextView t = UiKit.text(host, text, sp, p.text, false);
        t.setTypeface(Typeface.MONOSPACE);
        if (selectable) t.setTextIsSelectable(true);
        t.setPadding(UiKit.dp(host, 10), UiKit.dp(host, 8), UiKit.dp(host, 10), UiKit.dp(host, 8));
        scroll.setBackground(UiKit.shape(host, Palette.mix(p.text, p.surface, 0.06f), p.border, 1, 10));
        scroll.addView(t);
        return scroll;
    }

    /** The code and, under it, Run (in a pane's own reply: into its Console's input line, nothing runs yet) and Copy code. */
    private View code(String text) {
        LinearLayout box = UiKit.column(host);
        box.addView(mono(text, 12));
        String copy = PaneReplyBlocks.codeToCopy(text);
        if (copy != null) {
            LinearLayout foot = UiKit.row(host);
            foot.setGravity(Gravity.END);
            if (pane != null && ConsoleDraft.ready()) foot.addView(UiKit.button(host, p, "Run", UiKit.PLAIN, v -> ConsoleDraft.run(copy)));
            foot.addView(PaneReplyCopy.button(host, p, "Copy code", () -> copy));
            box.addView(foot);
        }
        return box;
    }

    private View list(List<Item> items) {
        LinearLayout col = UiKit.column(host);
        for (Item it : items) {
            LinearLayout row = UiKit.row(host);
            row.setGravity(Gravity.TOP);
            TextView mark = UiKit.text(host, it.marker, size, p.accentText, true);
            mark.setMinWidth(UiKit.dp(host, 18));
            row.addView(mark);
            row.addView(body(it.text, size, p.text), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            col.addView(row, UiKit.lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 16f * it.depth), UiKit.dp(host, 2), 0, 0));
        }
        return col;
    }

    private View table(Block b) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        TableLayout table = new TableLayout(host);
        table.addView(row(b.head, b.head.size(), b.align, true));
        for (List<String> r : b.rows) table.addView(row(r, b.head.size(), b.align, false));
        scroll.addView(table);
        return scroll;
    }

    private TableRow row(List<String> cells, int cols, List<String> align, boolean head) {
        TableRow row = new TableRow(host);
        for (int i = 0; i < cols; i++) {
            TextView t = prose(i < cells.size() ? cells.get(i) : "", 13, p.text);
            if (head) t.setTypeface(t.getTypeface(), Typeface.BOLD);
            String a = i < align.size() ? align.get(i) : "";
            t.setGravity("right".equals(a) ? Gravity.END : "center".equals(a) ? Gravity.CENTER_HORIZONTAL : Gravity.START);
            t.setPadding(UiKit.dp(host, 8), UiKit.dp(host, 5), UiKit.dp(host, 8), UiKit.dp(host, 5));
            t.setBackground(UiKit.shape(host, head ? Palette.mix(p.text, p.surface, 0.08f) : p.surface, p.border, 1, 0));
            row.addView(t);
        }
        return row;
    }

    private int hue(String name) {
        switch (name) {
            case "tip": return p.ok;
            case "important": return p.accent;
            case "warning": return p.warn;
            case "caution": return p.bad;
            case "insight": return p.teal;
            default: return p.blue;
        }
    }

    /** A coloured box whose title folds it, so a long callout does not fill a phone screen. */
    private View callout(Block b) {
        int hue = hue(b.name);
        LinearLayout box = UiKit.column(host);
        box.setBackground(UiKit.shape(host, Palette.mix(hue, p.surface, 0.12f), 0, 0, 8));
        box.setPadding(UiKit.dp(host, 10), UiKit.dp(host, 4), UiKit.dp(host, 10), UiKit.dp(host, 6));
        TextView title = UiKit.text(host, "\u25be " + b.text, size, hue, true);
        UsageTouch.named(title, "Fold a callout");
        title.setMinHeight(UiKit.dp(host, 36));
        title.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout body = UiKit.column(host);
        into(body, b.body);
        title.setOnClickListener(v -> {
            boolean shut = body.getVisibility() == View.VISIBLE;
            body.setVisibility(shut ? View.GONE : View.VISIBLE);
            title.setText((shut ? "\u25b8 " : "\u25be ") + b.text);
            PaneTxMarks.opened(box); // a marked word is searched for again where the box now shows or hides text
        });
        box.addView(title);
        box.addView(body);
        return box;
    }
}
