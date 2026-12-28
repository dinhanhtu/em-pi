package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

import us.ninosh.empi.ExplorerData.Dir;
import us.ninosh.empi.ExplorerData.Entry;

/** A folder's page: the filter, the chips and lists of {@link ExplorerLists}, and the listing, redrawn only when what it shows changes. */
final class ExplorerFolderPane {
    private static final int SORT_FROM = 8;
    private static final String SORT_KEY = "explorer-sort";

    interface Hooks {
        /** A folder was picked; `descend` follows a chain of folders that hold nothing else. */
        void dir(String path, boolean descend);

        void file(String path);
    }

    final LinearLayout box;
    private final Activity host;
    private final Palette p;
    private final Hooks hooks;
    private final EditText filter;
    private final ExplorerLists lists;
    private final ExplorerRecent recent;
    private final ExplorerActivity activity;
    private final LinearLayout rows;
    private final TextView notice;
    private String query;
    private String order;
    private String drawn = "";
    private String findKey = "";
    private Dir dir;
    private String dirPath = "";
    private String loadedPath;
    private List<String> changed = new ArrayList<>();
    private boolean failed;

    ExplorerFolderPane(Activity host, Palette p, String base, String query, Hooks hooks) {
        this.host = host;
        this.p = p;
        this.hooks = hooks;
        this.query = query;
        order = ExplorerLogic.order(PaneListPrefs.text(host, SORT_KEY, "name"));
        box = UiKit.column(host);
        activity = new ExplorerActivity(host, p);
        box.addView(activity.view(), UiKit.wide(host, 4));
        filter = UiKit.field(host, p, "Find a file or folder in the project", false);
        filter.setText(query);
        filter.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void afterTextChanged(Editable s) {
                ExplorerFolderPane.this.query = s.toString();
                draw();
            }
        });
        box.addView(filter, UiKit.wide(host, 4));
        lists = new ExplorerLists(host, p, base, () -> order, new ExplorerLists.Hooks() {
            @Override
            public void dir(String path) {
                hooks.dir(path, true);
            }

            @Override
            public void file(String path) {
                hooks.file(path);
            }

            @Override
            public void sort() {
                order = ExplorerLogic.nextOrder(order);
                PaneListPrefs.setText(host, SORT_KEY, order);
                lists.update(changed, sortable());
                draw();
            }
        });
        recent = new ExplorerRecent(host, p, hooks::file);
        box.addView(recent.box, UiKit.wide(host, 6));
        box.addView(lists.chips, UiKit.wide(host, 6));
        box.addView(lists.newestBox, UiKit.wide(host, 4));
        box.addView(lists.changedBox, UiKit.wide(host, 4));
        notice = ExplorerRows.note(host, p, "");
        box.addView(notice, UiKit.wide(host, 6));
        rows = UiKit.column(host);
        box.addView(rows, UiKit.wide(host, 4));
        box.addView(lists.findBox, UiKit.wide(host, 8));
    }

    String query() {
        return query;
    }

    void refreshActivity(String paneId) {
        activity.refresh(paneId);
    }

    /** A file was opened: it goes first among the project's recent ones. */
    void remember(String root, String path) {
        recent.remember(root, path);
    }

    private boolean sortable() {
        return dir != null && dir.entries.size() >= SORT_FROM;
    }

    /** Another folder is being read: the word typed and what Changed and Newest opened are dropped. */
    void leave(String path) {
        dirPath = path;
        filter.setText("");
        lists.shut();
    }

    /** `loaded` is the folder that `dir` lists, which may lag behind `path` while the next one is read. */
    void show(Dir dir, String path, String loaded, List<String> changed, boolean failed) {
        this.dir = dir;
        dirPath = path;
        loadedPath = loaded;
        this.changed = changed;
        this.failed = failed;
        draw();
    }

    private void draw() {
        boolean here = dir != null && dirPath.equals(loadedPath);
        recent.show(dir == null ? null : dir.root);
        List<Entry> entries = here ? dir.entries : new ArrayList<>();
        List<Entry> shown = ExplorerLogic.sort(ExplorerLogic.filter(entries, query), order);
        boolean filtering = !query.trim().isEmpty();
        StringBuilder sig = new StringBuilder(dirPath).append('|').append(order).append('|').append(query).append('|').append(changed).append(here).append(failed);
        for (Entry e : shown) sig.append(e.path).append(e.size).append(e.mtime);
        if (sig.toString().equals(drawn)) return;
        drawn = sig.toString();
        rows.removeAllViews();
        lists.update(changed, entries.size() >= SORT_FROM);
        String up = ExplorerLogic.parent(dirPath);
        ExplorerFolder.rows(host, p, rows, shown, changed, up == null || filtering ? null : () -> hooks.dir(up, false),
                e -> {
                    if (e.dir) hooks.dir(e.path, true);
                    else hooks.file(e.path);
                });
        String word = null;
        if (!here && !failed) word = "Reading folder\u2026";
        else if (here && entries.isEmpty()) word = "This folder is empty.";
        else if (here && filtering && shown.isEmpty()) word = "Nothing in this folder matches.";
        else if (here && dir.truncated) word = "Showing the first " + entries.size() + " items.";
        notice.setText(word == null ? "" : word);
        notice.setVisibility(word == null ? View.GONE : View.VISIBLE);
        String key = dirPath + "|" + query + "|" + here;
        if (!key.equals(findKey)) {
            findKey = key;
            lists.find(query, entries);
        }
    }
}
