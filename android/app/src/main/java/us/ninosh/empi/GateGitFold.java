package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Under a "commit and push?" question: what the routine's project is at (web GateGit.tsx). Shut it is one line, "Project now:
 * main · 3 changed"; opened it lists the changed files, and a file opens its change. Absent when the folder is no repository.
 */
final class GateGitFold {
    /** The web polls every five seconds; a card is updated more often than that. */
    private static final long EVERY_MS = 5000;

    static final class Changed {
        final String path;
        final String letter;

        Changed(String path, String letter) {
            this.path = path;
            this.letter = letter;
        }
    }

    static final class Git {
        final String label;
        final List<Changed> files = new ArrayList<>();
        /** Changed files the server did not list. */
        final int more;

        private Git(String label, int more) {
            this.label = label;
            this.more = more;
        }

        /** What the rows are, so a refresh that changed nothing leaves an opened diff alone. */
        String signature() {
            StringBuilder s = new StringBuilder();
            for (Changed c : files) s.append(c.letter).append(c.path).append('\n');
            return s.append(more).toString();
        }
    }

    /** The `git` of GET /api/routines/:name/git, or null when the project is no repository. */
    static Git parse(String json) throws JSONException {
        JSONObject g = new JSONObject(json).optJSONObject("git");
        if (g == null) return null;
        JSONArray list = g.optJSONArray("files");
        int listed = list == null ? 0 : list.length();
        Git out = new Git(PaneHeadFormat.gitLabel(g), Math.max(0, g.optInt("changed", 0) - listed));
        for (int i = 0; i < listed; i++) {
            JSONObject f = list.optJSONObject(i);
            if (f != null) out.files.add(new Changed(f.optString("path"), f.optString("letter")));
        }
        return out;
    }

    /** A letter's name, as the web's statusWord. */
    static String statusWord(String letter) {
        switch (letter) {
            case "M": return "modified";
            case "A": return "added";
            case "D": return "deleted";
            case "R": return "renamed";
            case "C": return "copied";
            case "T": return "type changed";
            case "U": return "conflict";
            case "?": return "untracked";
            default: return letter;
        }
    }

    private final Activity host;
    private final Palette p;
    private final String routine;
    private final LinearLayout box;
    private final TextView head;
    private final LinearLayout list;
    private String signature = "";
    private String label = "";
    private long last;
    private boolean busy;

    GateGitFold(Activity host, Palette p, String routine) {
        this.host = host;
        this.p = p;
        this.routine = routine;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
        head = UiKit.text(host, "", 13, p.muted, false);
        head.setMinHeight(UiKit.dp(host, 44));
        head.setGravity(Gravity.CENTER_VERTICAL);
        box.addView(head);
        list = UiKit.column(host);
        list.setVisibility(View.GONE);
        box.addView(list);
    }

    View view() {
        return box;
    }

    /** Reads the project's git again unless it was read a moment ago. */
    void refresh(long now) {
        if (busy || now - last < EVERY_MS) return;
        busy = true;
        last = now;
        Bg.run(host, () -> parse(NativeApi.get(host, base() + "/git")), (git, e) -> {
            busy = false;
            // a failed read keeps what was shown: the next update tries again
            if (e == null) show(git);
        });
    }

    private String base() {
        return "/api/routines/" + Uri.encode(routine);
    }

    private void show(Git git) {
        if (git == null) {
            box.setVisibility(View.GONE);
            return;
        }
        box.setVisibility(View.VISIBLE);
        label = git.label;
        if (git.files.isEmpty()) {
            head.setText("Project now: " + label);
            head.setOnClickListener(null);
            list.setVisibility(View.GONE);
            return;
        }
        head.setOnClickListener(v -> {
            list.setVisibility(list.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            arrow();
        });
        arrow();
        String next = git.signature();
        if (next.equals(signature)) return;
        signature = next;
        list.removeAllViews();
        for (Changed c : git.files) list.addView(row(c));
        if (git.more > 0) list.addView(UiKit.text(host, "and " + git.more + " more", 13, p.muted, false));
    }

    private void arrow() {
        head.setText((list.getVisibility() == View.VISIBLE ? "\u25be " : "\u25b8 ") + "Project now: " + label);
    }

    private View row(Changed c) {
        LinearLayout item = UiKit.column(host);
        LinearLayout line = UiKit.row(host);
        line.setGravity(Gravity.CENTER_VERTICAL);
        int hue = "A".equals(c.letter) ? p.ok : "D".equals(c.letter) || "U".equals(c.letter) || "?".equals(c.letter) ? p.bad : p.warn;
        TextView letter = UiKit.text(host, c.letter, 13, hue, true);
        letter.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        letter.setGravity(Gravity.CENTER);
        letter.setContentDescription(statusWord(c.letter));
        line.addView(letter, new LinearLayout.LayoutParams(UiKit.dp(host, 22), -2));
        TextView path = UiKit.text(host, c.path, 13, p.text, false);
        path.setMinHeight(UiKit.dp(host, 44));
        path.setGravity(Gravity.CENTER_VERTICAL);
        path.setPadding(UiKit.dp(host, 8), 0, 0, 0);
        line.addView(path, new LinearLayout.LayoutParams(0, -2, 1f));
        item.addView(line);
        LinearLayout change = UiKit.column(host);
        change.setVisibility(View.GONE);
        item.addView(change);
        path.setOnClickListener(v -> toggle(c, change));
        return item;
    }

    /** The first tap reads the file's change; later taps only show or hide it. */
    private void toggle(Changed c, LinearLayout change) {
        if (change.getChildCount() > 0) {
            change.setVisibility(change.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            return;
        }
        change.setVisibility(View.VISIBLE);
        change.addView(UiKit.text(host, "Loading\u2026", 13, p.muted, false));
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, base() + "/git/diff?path=" + Uri.encode(c.path))), (read, e) -> {
            change.removeAllViews();
            if (e != null) {
                change.addView(UiKit.text(host, "Could not read the change: " + e.getMessage(), 13, p.bad, false));
                change.setVisibility(View.GONE);
                return;
            }
            String diff = read.optString("diff");
            if (diff.isEmpty()) {
                change.addView(UiKit.text(host, "No textual changes.", 13, p.muted, false));
                return;
            }
            HorizontalScrollView scroll = new HorizontalScrollView(host);
            scroll.addView(DiffText.make(host, p, diff, true));
            change.addView(scroll);
            if (read.optBoolean("truncated")) change.addView(UiKit.text(host, "\u2026 cut here; the rest is in the terminal.", 12, p.muted, false));
        });
    }
}
