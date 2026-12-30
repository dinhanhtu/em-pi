package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * The Docs tab (web GitDocs.tsx): the project's Markdown files, a filter once there are many, and one file read as a page
 * through the same Markdown view as a reply, with a Contents list that scrolls to a heading and, in a long file, a find box;
 * a link to another listed file or to a heading opens or scrolls to it. A diagram page archify wrote opens in a sandboxed
 * page view instead ({@link GitPagePreview}).
 */
final class GitDocs {
    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final String base;
    private final Consumer<View> reveal;
    private final GitDocsPage pageView;
    private final LinearLayout list;
    private final LinearLayout page;
    private final SearchBox find;
    private final List<String> files = new ArrayList<>();
    private String query = "";
    private String problem;
    private boolean loaded;
    private boolean loading;
    private String open;
    private GitDocsLogic.Doc doc;
    private GitPagePreview preview;
    private int generation;
    /** The anchor ("" for the top) a file opened by a link scrolls to once it has drawn. */
    private String landing;

    private final DocLinks.Target links = new DocLinks.Target() {
        @Override
        public String resolve(String href) {
            return DocLinks.resolve(open, href, files);
        }

        @Override
        public void open(String path, String anchor) {
            if (path.equals(open)) {
                jump(anchor);
                return;
            }
            landing = anchor;
            openFile(path);
        }

        @Override
        public void jump(String anchor) {
            pageView.jump(anchor);
        }
    };

    /** `reveal` scrolls the screen to a view of the page; `finder` gives the find box for the page's Markdown column. */
    GitDocs(Activity host, Palette p, String base, Consumer<View> reveal, Function<LinearLayout, View> finder) {
        this.pageView = new GitDocsPage(host, p, reveal, finder, links);
        this.host = host;
        this.p = p;
        this.base = base;
        this.reveal = reveal;
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
        find = new SearchBox(host, p, "Filter files", "search-recent.git-docs", "", null, text -> {
            query = text;
            drawList();
        });
        list = UiKit.column(host);
        page = UiKit.column(host);
        // the field sits outside the list, which is rebuilt on every key: redrawing it would drop the keyboard
        view.addView(find.view(), UiKit.wide(host, 6));
        view.addView(list, UiKit.wide(host, 0));
        view.addView(page, UiKit.wide(host, 0));
    }

    /** The tab is on screen: the list is read once. */
    void show() {
        view.setVisibility(View.VISIBLE);
        if (!loaded && !loading) loadList();
    }

    void hide() {
        view.setVisibility(View.GONE);
    }

    private void loadList() {
        int mine = ++generation;
        loading = true;
        problem = null;
        draw();
        Bg.run(host, () -> new GitDocsLogic.Listing(NativeApi.get(host, GitDocsLogic.list(base))), (l, e) -> {
            if (mine != generation) return;
            loading = false;
            files.clear();
            if (l == null) {
                problem = GitLogic.words(e);
            } else {
                loaded = true;
                files.addAll(l.files);
            }
            draw();
        });
    }

    private void openFile(String path) {
        int mine = ++generation;
        open = path;
        doc = null;
        problem = null;
        draw();
        Bg.run(host, () -> new GitDocsLogic.Doc(NativeApi.get(host, GitDocsLogic.doc(base, path))), (d, e) -> {
            if (mine != generation) return;
            doc = d;
            problem = d == null ? GitLogic.words(e) : null;
            draw();
        });
    }

    private void close() {
        ++generation;
        open = null;
        landing = null;
        doc = null;
        problem = null;
        loading = false;
        draw();
    }

    private void draw() {
        // a page view runs scripts: stop it when its page is left or redrawn
        if (preview != null) preview.release();
        preview = null;
        list.setVisibility(open == null ? View.VISIBLE : View.GONE);
        if (open != null) find.view().setVisibility(View.GONE);
        page.setVisibility(open == null ? View.GONE : View.VISIBLE);
        if (open == null) drawList();
        else drawPage();
    }

    private void drawList() {
        list.removeAllViews();
        if (problem != null) list.addView(UiKit.text(host, problem, 13, p.bad, false), UiKit.wide(host, 4));
        if (loading) list.addView(UiKit.text(host, "Looking for documents\u2026", 14, p.muted, false), UiKit.wide(host, 6));
        boolean search = files.size() > GitDocsLogic.SEARCH_FROM || !query.isEmpty();
        find.view().setVisibility(search ? View.VISIBLE : View.GONE);
        List<String> shown = GitDocsLogic.filter(files, query);
        find.count(shown.size());
        if (loaded && files.isEmpty()) list.addView(UiKit.text(host, "No Markdown files or diagram pages in this project.", 14, p.muted, false), UiKit.wide(host, 6));
        else if (loaded && shown.isEmpty()) list.addView(UiKit.text(host, "No file matches.", 14, p.muted, false), UiKit.wide(host, 6));
        for (String path : shown) list.addView(ExplorerRows.build(host, p, false, path, "", false, () -> openFile(path)));
        if (!loading) list.addView(UiKit.button(host, p, "Refresh the list", UiKit.PLAIN, v -> loadList()), UiKit.wide(host, 8));
    }

    private void drawPage() {
        page.removeAllViews();
        LinearLayout head = UiKit.row(host);
        head.addView(UiKit.button(host, p, "\u2039 Files", UiKit.PLAIN, v -> close()));
        TextView name = UiKit.text(host, open, 13, p.text, true);
        name.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        name.setTextIsSelectable(true);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, UiKit.dp(host, 10), 0, 0, 0);
        grow.weight = 1f;
        head.addView(name, grow);
        page.addView(head, UiKit.wide(host, 0));
        if (problem != null) {
            page.addView(UiKit.text(host, problem, 14, p.bad, false), UiKit.wide(host, 6));
            return;
        }
        if (doc == null) {
            page.addView(ExplorerRows.note(host, p, "Loading\u2026"), UiKit.wide(host, 6));
            return;
        }
        if (GitDocsLogic.isPage(open)) {
            preview = new GitPagePreview(host, p, open, doc.text);
            page.addView(preview.view, UiKit.wide(host, 6));
        } else {
            pageView.into(page, doc);
        }
        if (landing != null) {
            String anchor = landing;
            landing = null;
            // after the layout pass, so the heading has a position to scroll to
            page.post(() -> {
                if (!pageView.jump(anchor)) reveal.accept(head);
            });
        }
    }
}
