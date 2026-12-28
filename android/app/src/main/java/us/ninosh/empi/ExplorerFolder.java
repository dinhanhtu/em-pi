package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.function.Consumer;

import us.ninosh.empi.ExplorerData.Entry;

/** The drawn parts of a folder page that need no state: the breadcrumbs and the listing. */
final class ExplorerFolder {
    private ExplorerFolder() {}

    /** The project's name and each folder down to `rel`, each a tap to that folder; an open `file` ends the line, not tappable. */
    static View crumbs(Activity host, Palette p, String rootName, String rel, String file, Consumer<String> tap) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        List<String[]> crumbs = ExplorerLogic.crumbs(rootName, rel);
        for (int i = 0; i < crumbs.size(); i++) {
            String[] c = crumbs.get(i);
            boolean current = i == crumbs.size() - 1 && file == null;
            TextView t = UiKit.text(host, c[0], 14, current ? p.text : p.accentText, current);
            t.setMinHeight(UiKit.dp(host, 40));
            t.setGravity(Gravity.CENTER_VERTICAL);
            if (!current) t.setOnClickListener(v -> tap.accept(c[1]));
            row.addView(t);
            if (!current) row.addView(UiKit.text(host, "  \u203a  ", 14, p.muted, false));
        }
        if (file != null) row.addView(UiKit.text(host, ExplorerLogic.leaf(file), 14, p.text, true));
        scroll.addView(row);
        return scroll;
    }

    /** One row per entry; `up` is the way to the parent folder, null when there is none to offer. */
    static void rows(Activity host, Palette p, LinearLayout out, List<Entry> shown, List<String> changed, Runnable up, Consumer<Entry> open) {
        long now = System.currentTimeMillis();
        if (up != null) out.addView(ExplorerRows.up(host, p, up));
        for (Entry e : shown) out.addView(ExplorerRows.entry(host, p, e, ExplorerLogic.isChanged(changed, e), now, () -> open.accept(e)));
    }
}
