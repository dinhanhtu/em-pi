package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

import us.ninosh.empi.ExplorerData.Dir;
import us.ninosh.empi.ExplorerData.Entry;

/**
 * One pane's project folders and files (web ExplorerView.tsx): breadcrumbs, a folder page ({@link ExplorerFolderPane}) and an
 * opened file ({@link ExplorerFileView}).
 */
final class ExplorerScreen extends PollingScreen {
    private static final long PERIOD_MS = 10_000;

    interface Hooks {
        void back();
    }

    private final Hooks hooks;
    private String base = "";
    private String paneId;
    private String dirPath = "";
    private String openFile;
    private Dir dir;
    private String loadedPath;
    private List<String> changed = new ArrayList<>();
    private String error;
    private boolean restoring;
    private int chain;
    private int gen;
    private String query = "";
    private ExplorerFileView fileView;
    private ExplorerFolderPane folder;
    private TextView title;
    private TextView problem;
    private LinearLayout crumbs;
    private LinearLayout fileBox;

    ExplorerScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    /** Shows this pane's project; a pane left a moment ago comes back to the folder and file it was on. */
    void open(String id) {
        boolean again = ExplorerPlace.was(id);
        paneId = id;
        base = ExplorerLogic.base(id);
        dirPath = again ? ExplorerPlace.dir : "";
        openFile = again ? ExplorerPlace.file : null;
        restoring = again && (!dirPath.isEmpty() || openFile != null);
        query = "";
        dir = null;
        loadedPath = null;
        error = null;
        changed = new ArrayList<>();
        folder = null;
        build();
        load(false);
    }

    @Override
    protected void header() {
        query = folder == null ? query : folder.query();
        fileView = null;
        LinearLayout bar = UiKit.row(host);
        bar.addView(UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back()));
        title = UiKit.text(host, "Explorer", 18, p.text, true);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        grow.weight = 1f;
        bar.addView(title, grow);
        bar.addView(UiKit.button(host, p, "Refresh", UiKit.PLAIN, v -> {
            load(false);
            if (fileView != null) fileView.load();
        }));
        column.addView(bar, UiKit.wide(host, 0));
        crumbs = UiKit.column(host);
        column.addView(crumbs, UiKit.wide(host, 4));
        problem = UiKit.text(host, "", 13, p.bad, false);
        column.addView(problem, UiKit.wide(host, 4));
        folder = new ExplorerFolderPane(host, p, base, query, new ExplorerFolderPane.Hooks() {
            @Override
            public void dir(String path, boolean descend) {
                enter(path, descend);
            }

            @Override
            public void file(String path) {
                openAt(path);
            }
        });
        column.addView(folder.box, UiKit.wide(host, 0));
        fileBox = UiKit.column(host);
        column.addView(fileBox, UiKit.wide(host, 0));
    }

    @Override
    protected void fetch() {
        if (openFile == null) folder.refreshActivity(paneId);
        if (openFile != null) finished(null);
        else load(true);
    }

    /** Reads the folder and what git reports changed together; `poll` is the repeating read, which must end with {@link #finished}. */
    private void load(boolean poll) {
        int mine = ++gen;
        String path = dirPath;
        ExplorerRead.run(host, base, path, (r, e) -> {
            if (poll) finished(r == null ? e : null);
            if (mine != gen) return;
            if (r == null) {
                if (restoring) {
                    restoring = false;
                    dirPath = "";
                    openFile = null;
                    load(false);
                    return;
                }
                error = GitLogic.words(e);
            } else {
                Dir d = r.dir;
                String inner = chain > 0 ? ExplorerLogic.soleChild(d) : null;
                if (inner != null) {
                    chain--;
                    dirPath = inner;
                    load(false);
                    return;
                }
                chain = 0;
                restoring = false;
                error = null;
                dir = d;
                loadedPath = path;
                changed = r.changed;
            }
            render();
        });
    }

    private void enter(String path, boolean descend) {
        chain = descend ? ExplorerLogic.MAX_CHAIN : 0;
        openFile = null;
        dirPath = path;
        folder.leave(path);
        load(false);
        render();
    }

    private void openAt(String path) {
        String into = ExplorerLogic.parent(path);
        openFile = path;
        if (!into.equals(dirPath)) {
            chain = 0;
            dirPath = into;
            folder.leave(into);
            load(false);
        }
        render();
    }

    private void closeFile() {
        openFile = null;
        fileView = null;
        fileBox.removeAllViews();
        render();
    }

    @Override
    protected void render() {
        if (crumbs == null || paneId == null) return;
        ExplorerPlace.keep(paneId, dirPath, openFile);
        title.setText(dir == null ? "Explorer" : "Explorer \u00b7 " + dir.rootName);
        problem.setText(error == null ? "" : error);
        problem.setVisibility(error == null ? View.GONE : View.VISIBLE);
        crumbs.removeAllViews();
        crumbs.addView(ExplorerFolder.crumbs(host, p, dir == null ? "" : dir.rootName, dirPath, openFile, path -> enter(path, false)));
        boolean reading = openFile != null && dir != null;
        folder.box.setVisibility(reading ? View.GONE : View.VISIBLE);
        fileBox.setVisibility(reading ? View.VISIBLE : View.GONE);
        if (!reading) {
            folder.show(dir, dirPath, loadedPath, changed, error != null);
            return;
        }
        if (fileView != null) return;
        String file = openFile;
        boolean edited = ExplorerLogic.isChanged(changed, new Entry(ExplorerLogic.leaf(file), file, false, 0, 0, false));
        fileView = new ExplorerFileView(host, p, base, file, ExplorerLogic.absolute(dir.root, file), edited, this::closeFile);
        folder.remember(dir.root, file);
        fileBox.removeAllViews();
        fileBox.addView(fileView.view());
    }
}
