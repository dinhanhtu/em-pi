package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import us.ninosh.empi.ExplorerData.File;

/** One opened project file (web ExplorerFileView.tsx): its text, picture or Markdown preview or diff, with the buttons that act on it. */
final class ExplorerFileView {
    static final String WRAP_KEY = "explorer-wrap";

    interface Hooks {
        void back();
    }

    private final Activity host;
    private final Palette p;
    private final String base;
    private final String path;
    private final String absolute;
    private final boolean changed;
    private final Hooks hooks;
    private final GitDiffs diffs;
    private final LinearLayout box;
    private final TextView status;
    private final LinearLayout buttons;
    private final LinearLayout extra;
    private boolean moreOpen;
    private final LinearLayout body;
    private File file;
    private String error;
    private String link;
    private boolean raw;
    private boolean tail;
    private boolean wrap;
    private int gen;

    ExplorerFileView(Activity host, Palette p, String base, String path, String absolute, boolean changed, Hooks hooks) {
        this.host = host;
        this.p = p;
        this.base = base;
        this.path = path;
        this.absolute = absolute;
        this.changed = changed;
        this.hooks = hooks;
        diffs = new GitDiffs(host);
        wrap = PaneListPrefs.flag(host, WRAP_KEY, true);
        box = UiKit.column(host);
        LinearLayout head = UiKit.row(host);
        head.addView(UiKit.button(host, p, "\u2039 Folder", UiKit.PLAIN, v -> hooks.back()));
        TextView name = UiKit.text(host, path, 13, p.text, true);
        name.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        name.setTextIsSelectable(true);
        head.addView(name, UiKit.lp(0, -2, UiKit.dp(host, 10), 0, 0, 0));
        ((LinearLayout.LayoutParams) name.getLayoutParams()).weight = 1f;
        box.addView(head, UiKit.wide(host, 0));
        buttons = UiKit.row(host);
        box.addView(buttons, UiKit.wide(host, 6));
        extra = UiKit.row(host);
        box.addView(extra, UiKit.wide(host, 6));
        status = UiKit.text(host, "", 13, p.muted, false);
        status.setVisibility(View.GONE);
        box.addView(status, UiKit.wide(host, 4));
        body = UiKit.column(host);
        box.addView(body, UiKit.wide(host, 6));
        draw();
        load();
        loadLink();
    }

    View view() {
        return box;
    }

    /** Reads the file again, from its start unless its end was asked for. */
    void load() {
        int mine = ++gen;
        Bg.run(host, () -> new File(NativeApi.get(host, ExplorerLogic.filePath(base, path, tail))), (f, e) -> {
            if (mine != gen) return;
            file = f;
            error = f == null ? GitLogic.words(e) : null;
            diffs.reload(this::draw);
        });
    }

    /** The button only exists when the server has a files host for this file; a failed ask is the same as none. */
    private void loadLink() {
        if (absolute == null) return;
        Bg.run(host, () -> ExplorerData.link(NativeApi.get(host, ExplorerLogic.linkPath(absolute))), (url, e) -> {
            if (url == null) return;
            link = url;
            draw();
        });
    }

    private void say(String text, boolean bad) {
        status.setText(text);
        status.setTextColor(bad ? p.bad : p.ok);
        status.setVisibility(View.VISIBLE);
    }

    private void draw() {
        buttons.removeAllViews();
        extra.removeAllViews();
        body.removeAllViews();
        if (file != null && !file.binary) {
            buttons.addView(PaneReplyCopy.button(host, p, "Copy text", () -> file.text));
        }
        // the path and link copies fold behind one chip
        extra.addView(PaneReplyCopy.button(host, p, "Copy path", () -> absolute));
        if (link != null) extra.addView(PaneReplyCopy.button(host, p, "Copy link", () -> link));
        extra.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        buttons.addView(UiKit.button(host, p, "Save", UiKit.PLAIN, v -> ExplorerDownload.start(host, ExplorerLogic.bytesPath(base, path, "download"), ExplorerLogic.leaf(path),
                (name, e) -> say(name != null ? "Saving " + name + " to Downloads." : GitLogic.words(e), name == null))));
        if (file != null && !file.binary && ExplorerLogic.isMarkdown(path)) buttons.addView(toggle(raw ? "Preview" : "Raw", () -> raw = !raw));
        if (file != null && !file.binary && changed) {
            buttons.addView(UiKit.button(host, p, diffs.isOpen(path) ? "File" : "Changes", UiKit.PLAIN,
                    v -> diffs.toggle(path, base + "/diff?path=" + GitLogic.enc(path), this::draw)));
        }
        buttons.addView(UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, v -> {
            moreOpen = !moreOpen;
            draw();
        }));
        if (error != null) body.addView(UiKit.text(host, error, 14, p.bad, false));
        else if (file == null) body.addView(ExplorerRows.note(host, p, "Loading\u2026"));
        else drawFile();
    }

    private View toggle(String label, Runnable flip) {
        return UiKit.button(host, p, label, UiKit.PLAIN, v -> {
            flip.run();
            draw();
        });
    }

    private void drawFile() {
        long now = System.currentTimeMillis();
        body.addView(ExplorerRows.note(host, p, ExplorerLogic.sizeText(file.size) + " \u00b7 " + StatsLogic.agoLabel(file.mtime, now)));
        if (ExplorerLogic.isImage(path)) {
            body.addView(PaneTxPicture.inline(host, p, ExplorerLogic.bytesPath(base, path, "inline"), () -> say("This picture could not be read.", true)), UiKit.wide(host, 6));
            return;
        }
        if (file.binary) {
            body.addView(ExplorerRows.note(host, p, "Binary file. It cannot be shown as text; Save puts it in Downloads."), UiKit.wide(host, 6));
            return;
        }
        if (diffs.isOpen(path)) {
            body.addView(diffs.view(p, path), UiKit.wide(host, 6));
            return;
        }
        if (ExplorerLogic.isMarkdown(path) && !raw) {
            LinearLayout md = UiKit.column(host);
            new PaneReplyRender(host, p, () -> { }, null).selectable().into(md, PaneReplyBlocks.parse(file.text));
            body.addView(md, UiKit.wide(host, 6));
        } else {
            body.addView(code(), UiKit.wide(host, 6));
            body.addView(toggle(wrap ? "No wrap" : "Wrap", () -> {
                wrap = !wrap;
                PaneListPrefs.setFlag(host, WRAP_KEY, wrap);
            }), UiKit.wide(host, 6));
        }
        if (file.truncated) {
            body.addView(ExplorerRows.note(host, p, file.tail ? "Showing the last 200 KB." : "Cut at 200 KB."), UiKit.wide(host, 6));
            body.addView(toggle(file.tail ? "Show the start" : "Show the end", () -> {
                tail = !file.tail;
                file = null;
                draw();
                load();
            }), UiKit.wide(host, 4));
        }
    }

    private View code() {
        TextView tv = UiKit.text(host, file.text.isEmpty() ? "(empty file)" : file.text, 12, p.text, false);
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setTextIsSelectable(true);
        int pad = UiKit.dp(host, 8);
        tv.setPadding(pad, pad, pad, pad);
        tv.setBackground(UiKit.shape(host, p.bg, p.border, 1, 8));
        if (wrap) return tv;
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.addView(tv);
        return scroll;
    }
}
