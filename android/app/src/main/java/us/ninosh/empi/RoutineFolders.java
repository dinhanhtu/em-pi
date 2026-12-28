package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The "Project folders" fold: the folders whose .em/routines em reads besides its own, added by path or from an open terminal and taken off again (web ProjectFolders). */
final class RoutineFolders {
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final LinearLayout root;
    private final ComposeField typed;
    private final TextView hit;
    private final SearchRecent recent;
    private final TextView error;
    private final List<String> projects = new ArrayList<>();
    private final List<String> candidates = new ArrayList<>();
    private String current;
    private boolean open;
    private boolean busy;

    /** `changed` runs after a folder was added or taken off, so the routines are read again. */
    RoutineFolders(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        root = UiKit.column(host);
        recent = new SearchRecent(host, "search-recent.project-folders");
        typed = new ComposeField(host, p, "/home/you/code/shop");
        typed.setSingleLine(true);
        typed.caseBlind();
        typed.setContentDescription("Project folder");
        hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setVisibility(View.GONE);
        hit.setOnClickListener(v -> typed.accept());
        typed.onHit(() -> {
            String h = typed.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        });
        error = UiKit.text(host, "", 13, p.bad, false);
        load();
    }

    View view() {
        return root;
    }

    private void load() {
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/routines/projects")), (j, e) -> {
            // reading the list needs the write token; without it there is nothing to offer
            if (e != null) return;
            current = j.isNull("current") ? null : j.optString("current");
            fill(projects, j.optJSONArray("projects"));
            fill(candidates, j.optJSONArray("candidates"));
            suggest();
            draw();
        });
    }

    /** Folders open in a terminal complete first, then the ones added by hand before, minus those already read (web ProjectFolders). */
    private void suggest() {
        List<String> from = new ArrayList<>(candidates);
        for (String f : recent.list()) if (!projects.contains(f)) from.add(f);
        typed.recent(from);
    }

    private static void fill(List<String> into, JSONArray from) {
        into.clear();
        for (int i = 0; from != null && i < from.length(); i++) into.add(from.optString(i));
    }

    private void draw() {
        root.removeAllViews();
        if (current == null && projects.isEmpty() && candidates.isEmpty() && !open) return;
        String title = "Project folders (" + (projects.size() + (current == null ? 0 : 1)) + ") " + (open ? "\u25b4" : "\u25be");
        root.addView(UiKit.button(host, p, title, UiKit.PLAIN, v -> {
            open = !open;
            draw();
        }), UiKit.wide(host, 6));
        if (!open) return;
        root.addView(line("A routine in a folder's .em/routines runs its commands there. Add the folder to see its routines here."), UiKit.wide(host, 4));
        if (current != null) root.addView(line(InboxScope.projectName(current) + " \u00b7 " + current + " \u00b7 always read (the folder em runs in)"), UiKit.wide(host, 4));
        for (String f : projects) {
            root.addView(line(InboxScope.projectName(f) + " \u00b7 " + f), UiKit.wide(host, 6));
            root.addView(UiKit.bar(host, button("Stop reading", v -> change("DELETE", f))), UiKit.wide(host, 2));
        }
        for (String f : candidates) {
            root.addView(line("Open in a terminal: " + f), UiKit.wide(host, 6));
            root.addView(UiKit.bar(host, button("Add " + InboxScope.projectName(f), v -> change("POST", f))), UiKit.wide(host, 2));
        }
        if (typed.getParent() != null) ((LinearLayout) typed.getParent()).removeView(typed);
        root.addView(typed, UiKit.wide(host, 8));
        if (hit.getParent() != null) ((LinearLayout) hit.getParent()).removeView(hit);
        root.addView(hit, UiKit.wide(host, 2));
        root.addView(UiKit.bar(host, button("Add folder", v -> {
            String f = typed.getText().toString().trim();
            if (f.startsWith("/")) change("POST", f);
            else show("Type the folder's full path, starting with /.");
        })), UiKit.wide(host, 4));
        root.addView(error, UiKit.wide(host, 4));
    }

    private Button button(String label, View.OnClickListener l) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, l);
        b.setEnabled(!busy);
        return b;
    }

    private TextView line(String text) {
        return UiKit.text(host, text, 13, p.muted, false);
    }

    private void show(String why) {
        error.setText(why);
        error.setVisibility(why.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void change(String method, String folder) {
        busy = true;
        show("");
        draw();
        Bg.run(host, () -> method.equals("POST")
                ? NativeApi.post(host, "/api/routines/projects", "{\"folder\":" + JSONObject.quote(folder) + "}")
                : NativeApi.delete(host, "/api/routines/projects?folder=" + Uri.encode(folder)), (res, e) -> {
            busy = false;
            if (e != null) {
                show(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                draw();
                return;
            }
            typed.setText("");
            if (method.equals("POST")) recent.remember(folder);
            load();
            changed.run();
        });
    }
}
