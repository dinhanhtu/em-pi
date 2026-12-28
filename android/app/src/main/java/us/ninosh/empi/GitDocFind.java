package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ScrollView;

/**
 * A box to find a word in the Docs page below it (web "Find in this file"): every match is marked, the bar says which one
 * it is on and steps to the next or previous, wrapping round. It reuses the transcript's marks and bar.
 */
final class GitDocFind {
    private final LinearLayout view;

    /** `md` is the page's Markdown column; `content` is the screen's column, which holds it inside `scroll`. */
    GitDocFind(Activity host, Palette p, LinearLayout md, ScrollView scroll, ViewGroup content) {
        PaneTxMarks marks = new PaneTxMarks(host, p, md, scroll, content, () -> null, "none");
        SearchBox box = new SearchBox(host, p, "Find in this file", "search-recent.git-doc", "", null, text -> {
            marks.show(text);
            marks.showCurrent();
        });
        marks.cleared(() -> box.setText(""));
        view = UiKit.column(host);
        view.addView(box.view());
        view.addView(marks.view());
    }

    View view() {
        return view;
    }
}
