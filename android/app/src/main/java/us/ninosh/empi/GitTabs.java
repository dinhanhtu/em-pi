package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** The Git screen's tab row: Changes, History and Docs, the one showing filled. */
final class GitTabs {
    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final Consumer<String> pick;

    GitTabs(Activity host, Palette p, Consumer<String> pick) {
        this.host = host;
        this.p = p;
        this.pick = pick;
        view = UiKit.row(host);
    }

    void show(String current) {
        view.removeAllViews();
        add(GitDocsLogic.CHANGES, "Changes", current);
        add(GitDocsLogic.HISTORY, "History", current);
        add(GitDocsLogic.DOCS, "Docs", current);
    }

    private void add(String tab, String label, String current) {
        view.addView(UiKit.button(host, p, label, tab.equals(current) ? UiKit.PRIMARY : UiKit.PLAIN, v -> pick.accept(tab)), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
    }
}
