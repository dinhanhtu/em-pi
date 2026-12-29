package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/** The editor for the saved messages: add, change, reorder, remove, each saved on the server at once so every device has the same ones (web SnippetsPanel). */
final class ComposeSnippetEditor {
    private final Activity host;
    private final Palette p;
    private final ComposeStore store;
    private final String project;
    private final Runnable changed;
    private final LinearLayout list;
    private final TextView error;
    private final EditText adding;
    private final View addingView;
    private final CheckBox addScoped;

    /** `project` is the pane's project, or empty when it has none; `changed` runs after any change, so the card can show the new list. */
    ComposeSnippetEditor(Activity host, Palette p, ComposeStore store, String project, Runnable changed) {
        this.host = host;
        this.p = p;
        this.store = store;
        this.project = project == null || project.isEmpty() ? null : project;
        this.changed = changed;
        list = UiKit.column(host);
        error = UiKit.text(host, "", 13, p.bad, false);
        GhostBox ghost = new GhostBox(host, p, "New saved message", true).checked();
        adding = ghost.field();
        addingView = ghost.view();
        addScoped = new CheckBox(host);
        addScoped.setText("Only in " + project);
        addScoped.setTextColor(p.text);
    }

    void show() {
        LinearLayout root = UiKit.column(host);
        int pad = UiKit.dp(host, 16);
        root.setPadding(pad, pad / 2, pad, 0);
        root.addView(error);
        CheckBox direct = new CheckBox(host);
        direct.setText("Send on tap (this device). Off: a tap fills the message box.");
        direct.setTextColor(p.text);
        direct.setChecked(store.sendOnTap());
        direct.setOnCheckedChangeListener((b, on) -> store.setSendOnTap(on));
        root.addView(direct);
        root.addView(addingView, UiKit.wide(host, 8));
        if (project != null) root.addView(addScoped);
        root.addView(UiKit.button(host, p, "Add", UiKit.PRIMARY, v -> add()), UiKit.wide(host, 6));
        root.addView(list, UiKit.wide(host, 10));
        ScrollView scroll = new ScrollView(host);
        scroll.addView(root);
        new AlertDialog.Builder(host).setTitle("Saved messages").setView(scroll).setPositiveButton("Close", null).show();
        render();
        ComposeSnippets.reload(host, e -> {
            if (e != null) fail(e);
            render();
        });
    }

    private void add() {
        String text = adding.getText().toString().trim();
        if (text.isEmpty()) return;
        change("POST", "/api/snippets", ComposeSnippetData.addBody(text, project, addScoped.isChecked()), () -> adding.setText(""));
    }

    private void fail(String message) {
        error.setText(message);
        error.setVisibility(message == null || message.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** Sends one change; whatever the answer, the list is read again so the screen shows what the server holds. */
    private void change(String method, String path, String body, Runnable ok) {
        fail(null);
        Bg.run(host, () -> ComposeHttp.json(host, method, path, body), (answer, e) -> {
            if (e == null && ok != null) ok.run();
            if (e != null) fail(ComposeSend.error(e));
            ComposeSnippets.reload(host, again -> {
                if (e == null && again != null) fail(again);
                render();
                changed.run();
            });
        });
    }

    private void render() {
        list.removeAllViews();
        List<ComposeSnippetData.Snip> all = ComposeSnippets.cached();
        if (all.isEmpty()) list.addView(UiKit.text(host, "No saved messages.", 14, p.muted, false));
        for (int i = 0; i < all.size(); i++) list.addView(row(all.get(i), i, all.size()), UiKit.wide(host, 8));
    }

    private View row(ComposeSnippetData.Snip s, int i, int count) {
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        card.setPadding(UiKit.dp(host, 10), UiKit.dp(host, 8), UiKit.dp(host, 10), UiKit.dp(host, 8));
        TextView t = UiKit.text(host, s.project == null ? s.text : s.text + "\nonly in " + s.project, 14, p.text, false);
        card.addView(t);
        LinearLayout actions = UiKit.row(host);
        actions.addView(small("\u2912", i > 0, "Move to the top", () -> move(s, "top")));
        actions.addView(small("\u2191", i > 0, "Move up", () -> move(s, "-1")));
        actions.addView(small("\u2193", i < count - 1, "Move down", () -> move(s, "1")));
        actions.addView(small("Edit", true, "Edit " + s.text, () -> edit(s)));
        TextView remove = small("Remove", true, "Remove " + s.text, () -> remove(s));
        remove.setTextColor(p.bad);
        actions.addView(remove);
        card.addView(actions, UiKit.wide(host, 6));
        return card;
    }

    private Button small(String label, boolean on, String description, Runnable run) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, v -> run.run());
        b.setMinWidth(UiKit.dp(host, 44));
        b.setPadding(UiKit.dp(host, 8), 0, UiKit.dp(host, 8), 0);
        b.setEnabled(on);
        b.setContentDescription(description);
        return b;
    }

    private void move(ComposeSnippetData.Snip s, String by) {
        change("POST", "/api/snippets/move", ComposeSnippetData.moveBody(s.id, by), null);
    }

    private void remove(ComposeSnippetData.Snip s) {
        String shown = s.text.length() > 60 ? s.text.substring(0, 60) : s.text;
        new AlertDialog.Builder(host).setMessage("Remove \"" + shown + "\"?")
            .setPositiveButton("Remove", (d, w) -> change("DELETE", "/api/snippets/" + s.id, null, null)).setNegativeButton("Cancel", null).show();
    }

    private void edit(ComposeSnippetData.Snip s) {
        GhostBox ghost = new GhostBox(host, p, "Edit saved message", true).checked();
        EditText field = ghost.field();
        field.setText(s.text);
        LinearLayout box = UiKit.column(host);
        int pad = UiKit.dp(host, 16);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(ghost.view(), new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        Boolean scope = project == null ? null : ComposeSnippetData.scopeOf(s, project);
        CheckBox only = new CheckBox(host);
        only.setText("Only in " + project);
        only.setTextColor(p.text);
        if (scope != null) {
            only.setChecked(scope);
            box.addView(only);
        }
        new AlertDialog.Builder(host).setView(box).setPositiveButton("Save", (d, w) -> {
            String text = field.getText().toString().trim();
            if (!text.isEmpty()) change("PUT", "/api/snippets/" + s.id, ComposeSnippetData.editBody(text, project, scope == null ? null : only.isChecked()), null);
        }).setNegativeButton("Cancel", null).show();
    }
}
