package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

import us.ninosh.empi.ExplorerData.Entry;
import us.ninosh.empi.ExplorerData.Hit;

/** The folder view's tools (web ExplorerChanged, ExplorerNewest, ExplorerFind): the chips, and the lists that Changed, Newest and a typed word open. Each box is kept, so typing in one never loses its focus. */
final class ExplorerLists {
    private static final int MIN_CHARS = 2;
    private static final long TYPING_MS = 300;

    interface Hooks {
        void dir(String path);

        void file(String path);

        /** The sort chip was tapped: pick the next order. */
        void sort();
    }

    private final Activity host;
    private final Palette p;
    private final String base;
    private final Hooks hooks;
    private final Supplier<String> order;
    private final Handler handler = new Handler(Looper.getMainLooper());
    final LinearLayout chips;
    final LinearLayout changedBox;
    final LinearLayout newestBox;
    final LinearLayout findBox;
    private final LinearLayout newestRows;
    private final EditText narrow;
    private List<String> changed = new ArrayList<>();
    private boolean changedOpen;
    private boolean newestOpen;
    private boolean sortable;
    private int newestGen, findGen;
    private Runnable findTimer;
    private Runnable newestTimer;

    ExplorerLists(Activity host, Palette p, String base, Supplier<String> order, Hooks hooks) {
        this.host = host;
        this.p = p;
        this.base = base;
        this.order = order;
        this.hooks = hooks;
        chips = UiKit.row(host);
        changedBox = UiKit.column(host);
        newestBox = UiKit.column(host);
        findBox = UiKit.column(host);
        newestRows = UiKit.column(host);
        narrow = UiKit.field(host, p, "Narrow by name, e.g. apk", false);
        narrow.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void afterTextChanged(Editable s) {
                if (newestTimer != null) handler.removeCallbacks(newestTimer);
                newestTimer = ExplorerLists.this::readNewest;
                handler.postDelayed(newestTimer, TYPING_MS);
            }
        });
        newestBox.addView(narrow, UiKit.wide(host, 0));
        newestBox.addView(newestRows, UiKit.wide(host, 4));
        newestBox.setVisibility(View.GONE);
        changedBox.setVisibility(View.GONE);
        drawChips();
    }

    /** A new folder: what the last one opened is shut. */
    void shut() {
        changedOpen = false;
        newestOpen = false;
        drawChips();
        drawChanged();
        newestBox.setVisibility(View.GONE);
        find("", new ArrayList<>());
    }

    /** `sortable` is true once the folder is long enough for the sort chip to be of use. */
    void update(List<String> paths, boolean sortable) {
        changed = paths;
        this.sortable = sortable;
        drawChips();
        drawChanged();
    }

    private void drawChips() {
        chips.removeAllViews();
        if (!changed.isEmpty()) chips.addView(UiKit.button(host, p, "Changed " + changed.size() + (changedOpen ? " \u25b4" : " \u25be"), UiKit.PLAIN, v -> {
            changedOpen = !changedOpen;
            drawChips();
            drawChanged();
        }));
        if (sortable) {
            Button sort = UiKit.button(host, p, "Sort: " + order.get(), UiKit.PLAIN, v -> hooks.sort());
            UsageTouch.named(sort, "Sort");
            chips.addView(sort, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        }
        chips.addView(UiKit.button(host, p, "Newest" + (newestOpen ? " \u25b4" : " \u25be"), UiKit.PLAIN, v -> {
            newestOpen = !newestOpen;
            newestRows.removeAllViews();
            newestBox.setVisibility(newestOpen ? View.VISIBLE : View.GONE);
            if (!newestOpen) narrow.setText("");
            drawChips();
            if (newestOpen) readNewest();
        }), UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
    }

    private void drawChanged() {
        changedBox.removeAllViews();
        changedBox.setVisibility(changedOpen && !changed.isEmpty() ? View.VISIBLE : View.GONE);
        if (!changedOpen) return;
        for (String row : ExplorerLogic.changedRows(changed)) {
            boolean dir = row.startsWith("dir:");
            String path = dir ? row.substring(4) : row;
            changedBox.addView(ExplorerRows.build(host, p, dir, path, dir ? "new folder" : "changed", false, () -> open(dir, path)));
        }
        int more = changed.size() - ExplorerLogic.MAX_CHANGED_ROWS;
        if (more > 0) changedBox.addView(ExplorerRows.note(host, p, "And " + more + " more."));
    }

    private void open(boolean dir, String path) {
        if (dir) hooks.dir(path);
        else hooks.file(path);
    }

    private void readNewest() {
        if (!newestOpen) return;
        int mine = ++newestGen;
        String q = narrow.getText().toString().trim();
        Bg.run(host, () -> NativeApi.get(host, base + "/newest" + (q.isEmpty() ? "" : "?q=" + GitLogic.enc(q))), (json, e) -> {
            if (mine != newestGen || !newestOpen) return;
            newestRows.removeAllViews();
            if (json == null) {
                newestRows.addView(UiKit.text(host, GitLogic.words(e), 13, p.bad, false));
                return;
            }
            try {
                List<Hit> files = ExplorerData.hits(json, "files");
                long now = System.currentTimeMillis();
                if (files.isEmpty()) newestRows.addView(ExplorerRows.note(host, p, q.isEmpty() ? "No files in the project." : "No file in the project has that in its path."));
                for (Hit f : files) {
                    newestRows.addView(ExplorerRows.build(host, p, false, f.path, ExplorerLogic.sizeText(f.size) + " \u00b7 " + StatsLogic.agoLabel(f.mtime, now), false, () -> {
                        newestOpen = false;
                        newestBox.setVisibility(View.GONE);
                        drawChips();
                        hooks.file(f.path);
                    }));
                }
                if (ExplorerData.truncated(json)) newestRows.addView(ExplorerRows.note(host, p, "The project is large: only the first 30,000 files were looked at, so a newer one may be missing."));
            } catch (org.json.JSONException bad) {
                newestRows.addView(UiKit.text(host, "The server's answer was not understood.", 13, p.bad, false));
            }
        });
    }

    /** Files and folders anywhere in the project whose path holds the typed words, except those the folder already lists. */
    void find(String query, List<Entry> here) {
        if (findTimer != null) handler.removeCallbacks(findTimer);
        int mine = ++findGen;
        String q = query.trim();
        findBox.removeAllViews();
        if (q.length() < MIN_CHARS) return;
        findBox.addView(ExplorerRows.note(host, p, "Searching the project\u2026"));
        findTimer = () -> Bg.run(host, () -> NativeApi.get(host, base + "/find?q=" + GitLogic.enc(q)), (json, e) -> {
            if (mine != findGen) return;
            findBox.removeAllViews();
            if (json == null) {
                findBox.addView(UiKit.text(host, GitLogic.words(e), 13, p.bad, false));
                return;
            }
            try {
                List<Hit> hits = ExplorerData.hits(json, "matches");
                hits.removeIf(h -> {
                    for (Entry x : here) if (x.path.equals(h.path)) return true;
                    return false;
                });
                findBox.addView(ExplorerRows.note(host, p, hits.isEmpty() ? "Nothing else in the project matches." : "Elsewhere in the project"));
                for (Hit h : hits) findBox.addView(ExplorerRows.build(host, p, h.dir, h.path, h.dir ? "folder" : "file", false, () -> open(h.dir, h.path)));
                if (ExplorerData.truncated(json)) findBox.addView(ExplorerRows.note(host, p, "Showing the best " + hits.size() + ": type more to narrow it."));
            } catch (org.json.JSONException bad) {
                findBox.addView(UiKit.text(host, "The server's answer was not understood.", 13, p.bad, false));
            }
        });
        handler.postDelayed(findTimer, TYPING_MS);
    }
}
