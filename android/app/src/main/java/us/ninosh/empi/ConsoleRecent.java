package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The project's recently changed files under the command box (web ConsoleView "Recent"): a tap puts the path in the command and closes the list. */
final class ConsoleRecent {
    interface Choose {
        void path(String path);
    }

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final Choose choose;
    private boolean open;
    private int generation;

    ConsoleRecent(Activity host, Palette p, Choose choose) {
        this.host = host;
        this.p = p;
        this.choose = choose;
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
    }

    boolean isOpen() {
        return open;
    }

    /** Opens the list for the folder at `base`, or closes it when it is open; the files are read each time it opens. */
    void toggle(String base) {
        open = !open;
        generation++;
        view.removeAllViews();
        view.setVisibility(open ? View.VISIBLE : View.GONE);
        if (!open) return;
        if (base == null) {
            note("No folder to list.");
            return;
        }
        note("Loading\u2026");
        int mine = generation;
        Bg.run(host, () -> ConsoleFiles.parse(NativeApi.get(host, base + "/recent")), (files, e) -> {
            if (mine != generation) return;
            view.removeAllViews();
            if (files == null) note("Could not load the recent files.");
            else if (files.isEmpty()) note("No files here.");
            else show(files);
        });
    }

    private void note(String text) {
        view.addView(UiKit.text(host, text, 13, p.muted, false));
    }

    private void show(List<ConsoleFiles.Recent> files) {
        long now = System.currentTimeMillis();
        for (ConsoleFiles.Recent f : files) {
            LinearLayout row = UiKit.column(host);
            row.setPadding(UiKit.dp(host, 4), UiKit.dp(host, 8), UiKit.dp(host, 4), UiKit.dp(host, 8));
            row.setClickable(true);
            row.setContentDescription("Put " + f.path + " in the command");
            row.setOnClickListener(v -> {
                toggle(null);
                choose.path(f.path);
            });
            TextView name = UiKit.text(host, f.path, 13, p.text, false);
            name.setTypeface(android.graphics.Typeface.MONOSPACE);
            row.addView(name);
            row.addView(UiKit.text(host, ConsoleFiles.label(f, now), 11, p.muted, false));
            view.addView(row, UiKit.wide(host, 0));
        }
    }
}
