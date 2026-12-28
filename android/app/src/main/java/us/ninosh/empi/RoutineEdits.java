package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The routine editors on the Routines section. An editor is one View kept for as long as it is open, so what was typed in it
 * survives the section being drawn again; it is keyed by routine name, by file for one that em could not load, or "new:file"
 * for a routine just created.
 */
final class RoutineEdits {
    private final Activity host;
    private final Palette p;
    private final Runnable redraw;
    private final Runnable reload;
    private final Map<String, RoutineEditor> open = new HashMap<>();
    private final List<String> fresh = new ArrayList<>();
    private final RoutineNew maker;
    private final RoutineFolders folders;

    RoutineEdits(Activity host, Palette p, Runnable redraw, Runnable reload) {
        this.host = host;
        this.p = p;
        this.redraw = redraw;
        this.reload = reload;
        folders = new RoutineFolders(host, p, this::foldersChanged);
        maker = new RoutineNew(host, p, file -> {
            String key = "new:" + file;
            fresh.add(key);
            open(key, file, null, null);
        });
    }

    /** A folder was added or taken off: the New routine project list is read again and so are the routines. */
    private void foldersChanged() {
        maker.refresh();
        reload.run();
    }

    boolean editing(String key) {
        return open.containsKey(key);
    }

    void open(String key, String file, String hint, Runnable retry) {
        open.put(key, new RoutineEditor(host, p, file, hint, retry, reload, () -> {
            open.remove(key);
            fresh.remove(key);
            redraw.run();
        }));
        redraw.run();
    }

    /** Shows the editor open under `parent`; the same View comes back each draw, so it is taken off its old parent first. */
    void editor(LinearLayout parent, String key) {
        RoutineEditor e = open.get(key);
        if (e == null) return;
        View v = e.view();
        if (v.getParent() != null) ((ViewGroup) v.getParent()).removeView(v);
        parent.addView(v, UiKit.wide(host, 8));
    }

    /** A routine file em could not load: why, and ways to put it right. */
    void bad(LinearLayout root, String file, String error) {
        RoutineNotes.line(host, root, file.replaceFirst("^.*/", "") + ": " + error, p.bad);
        if (open.containsKey(file)) {
            editor(root, file);
            return;
        }
        String name = file.replaceFirst("^.*/", "");
        root.addView(UiKit.bar(host, UiKit.button(host, p, "Edit " + name, UiKit.PLAIN, v -> open(file, file, null, null)),
                UiKit.button(host, p, "Fix with words", UiKit.PLAIN, v -> open(file, file, RoutineEditText.badFileRequest(error), null))), UiKit.wide(host, 4));
    }

    /** The editors of routines just created, then Project folders and the New routine button. */
    void tail(LinearLayout root) {
        for (String key : fresh) editor(root, key);
        for (View v : new View[] {folders.view(), maker.view()}) {
            if (v.getParent() != null) ((ViewGroup) v.getParent()).removeView(v);
            root.addView(v);
        }
    }
}
