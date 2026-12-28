package us.ninosh.empi;

import android.app.Activity;
import android.view.View;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** The diffs a Git list has opened: each is read once when opened, kept while the list is redrawn, and read again after a change. */
final class GitDiffs {
    private final Activity host;
    private final Map<String, String> urls = new HashMap<>();
    private final Map<String, GitLog.Diff> got = new HashMap<>();
    private final Map<String, String> failed = new HashMap<>();
    private final Set<String> open = new HashSet<>();

    GitDiffs(Activity host) {
        this.host = host;
    }

    boolean isOpen(String key) {
        return open.contains(key);
    }

    /** Everything that decides how the opened diffs look, for a redraw check. */
    String state() {
        return open + "|" + got.keySet() + "|" + failed.keySet();
    }

    void toggle(String key, String url, Runnable redraw) {
        if (!open.remove(key)) {
            open.add(key);
            urls.put(key, url);
            read(key, redraw);
        }
        redraw.run();
    }

    /** The files changed under the open diffs: they are read again, and show "Loading" until they arrive. */
    void reload(Runnable redraw) {
        got.clear();
        failed.clear();
        for (String key : new HashSet<>(open)) read(key, redraw);
        redraw.run();
    }

    private void read(String key, Runnable redraw) {
        String url = urls.get(key);
        Bg.run(host, () -> new GitLog.Diff(NativeApi.get(host, url)), (d, e) -> {
            if (!open.contains(key)) return;
            if (d != null) {
                got.put(key, d);
                failed.remove(key);
            } else {
                failed.put(key, GitLogic.words(e));
            }
            redraw.run();
        });
    }

    View view(Palette p, String key) {
        GitLog.Diff d = got.get(key);
        if (d != null) return GitDiffView.build(host, p, d);
        String bad = failed.get(key);
        return UiKit.text(host, bad != null ? bad : "Loading\u2026", 13, bad != null ? p.bad : p.muted, false);
    }
}
