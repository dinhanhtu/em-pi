package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** The files opened in a project lately (web RecentFiles): one chip that opens a short list. Kept per project root on the phone. */
final class ExplorerRecent {
    private static final String KEY = "explorer-recent-";

    final LinearLayout box;
    private final Activity host;
    private final Palette p;
    private final Consumer<String> open;
    private final LinearLayout rows;
    private String root;
    private List<String> list = new ArrayList<>();
    private boolean shown;

    ExplorerRecent(Activity host, Palette p, Consumer<String> open) {
        this.host = host;
        this.p = p;
        this.open = open;
        box = UiKit.column(host);
        rows = UiKit.column(host);
        draw();
    }

    /** The project's list, read once per root; before the root is known there is none, and none is ever written. */
    void show(String root) {
        if (root == null ? this.root == null : root.equals(this.root)) return;
        this.root = root;
        list = root == null ? new ArrayList<>() : read(root);
        shown = false;
        draw();
    }

    void remember(String root, String path) {
        this.root = root;
        list = ComposeHistory.pushRecent(read(root), path);
        PaneListPrefs.setText(host, KEY + root, ComposeHistory.packRecent(list));
        draw();
    }

    private List<String> read(String forRoot) {
        return ComposeHistory.unpackRecent(PaneListPrefs.text(host, KEY + forRoot, "[]"));
    }

    private void draw() {
        box.removeAllViews();
        box.setVisibility(list.isEmpty() ? View.GONE : View.VISIBLE);
        if (list.isEmpty()) return;
        box.addView(UiKit.button(host, p, "Recent " + (shown ? "\u25b4" : "\u25be"), UiKit.PLAIN, v -> {
            shown = !shown;
            draw();
        }), UiKit.lp(-2, -2, 0, 0, 0, 0));
        if (!shown) return;
        rows.removeAllViews();
        List<String> picked = list.subList(0, Math.min(ExplorerLogic.RECENT_SHOWN, list.size()));
        List<String> labels = ExplorerLogic.recentLabels(picked);
        for (int i = 0; i < picked.size(); i++) {
            String path = picked.get(i);
            rows.addView(ExplorerRows.build(host, p, false, labels.get(i), "", false, () -> {
                shown = false;
                draw();
                open.accept(path);
            }));
        }
        box.addView(rows, UiKit.wide(host, 4));
    }
}
