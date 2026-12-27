package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TableLayout;
import android.widget.TableRow;
import android.widget.TextView;

import java.util.List;

import us.ninosh.empi.PaneReplyBlocks.Block;
import us.ninosh.empi.PaneReplyBlocks.Item;

/** A reply's blocks as native views (the web's Markdown.tsx): the same subset, with maths and diagrams left as their source. */
final class PaneReplyRender {
    private final Activity host;
    private final Palette p;
    private final Runnable tap;

    /** `tap` runs when prose is tapped away from a link: it folds the reply. */
    PaneReplyRender(Activity host, Palette p, Runnable tap) {
        this.host = host;
        this.p = p;
        this.tap = tap;
    }

    void into(LinearLayout out, List<Block> blocks) {
        for (Block b : blocks) {
            View v = block(b);
            if (v != null) out.addView(v, UiKit.wide(host, 6));
        }
    }

    private TextView prose(String text, float sp, int color) {
        TextView t = UiKit.text(host, PaneReplySpans.build(PaneReplyInline.parse(text), p), sp, color, false);
        PaneReplySpans.linkTaps(t);
        t.setOnClickListener(v -> tap.run());
        return t;
    }

    private View block(Block b) {
        switch (b.kind) {
            case HEADING: {
                TextView t = prose(b.text, b.level == 1 ? 17 : b.level == 2 ? 16 : 15, p.text);
                t.setTypeface(t.getTypeface(), Typeface.BOLD);
                t.setPadding(0, UiKit.dp(host, 4), 0, 0);
                return t;
            }
            case RULE: {
                View v = new View(host);
                v.setBackgroundColor(p.border);
                v.setLayoutParams(UiKit.lp(ViewGroup.LayoutParams.MATCH_PARENT, UiKit.dp(host, 1), 0, UiKit.dp(host, 4), 0, UiKit.dp(host, 4)));
                return v;
            }
            case MATH:
                return mono(b.text, 13);
            case CODE:
                return code(b.text);
            case QUOTE: {
                LinearLayout row = UiKit.row(host);
                View bar = new View(host);
                bar.setBackgroundColor(p.border);
                row.addView(bar, new LinearLayout.LayoutParams(UiKit.dp(host, 3), ViewGroup.LayoutParams.MATCH_PARENT));
                TextView t = prose(b.text, 15, p.muted);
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
                return prose(b.text, 15, p.text);
        }
    }

    private View mono(String text, float sp) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        TextView t = UiKit.text(host, text, sp, p.text, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setPadding(UiKit.dp(host, 10), UiKit.dp(host, 8), UiKit.dp(host, 10), UiKit.dp(host, 8));
        scroll.setBackground(UiKit.shape(host, Palette.mix(p.text, p.surface, 0.06f), p.border, 1, 10));
        scroll.addView(t);
        return scroll;
    }

    /** The code and, under it, Copy code: a command in a reply reaches the clipboard without selecting text on a phone. */
    private View code(String text) {
        LinearLayout box = UiKit.column(host);
        box.addView(mono(text, 12));
        String copy = PaneReplyBlocks.codeToCopy(text);
        if (copy != null) {
            LinearLayout foot = UiKit.row(host);
            foot.setGravity(Gravity.END);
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
            TextView mark = UiKit.text(host, it.marker, 15, p.accentText, true);
            mark.setMinWidth(UiKit.dp(host, 18));
            row.addView(mark);
            row.addView(prose(it.text, 15, p.text));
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
        TextView title = UiKit.text(host, "\u25be " + b.text, 15, hue, true);
        title.setMinHeight(UiKit.dp(host, 36));
        title.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout body = UiKit.column(host);
        into(body, b.body);
        title.setOnClickListener(v -> {
            boolean shut = body.getVisibility() == View.VISIBLE;
            body.setVisibility(shut ? View.GONE : View.VISIBLE);
            title.setText((shut ? "\u25b8 " : "\u25be ") + b.text);
        });
        box.addView(title);
        box.addView(body);
        return box;
    }
}
