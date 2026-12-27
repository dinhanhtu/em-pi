package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.Collections;
import java.util.List;

/** The saved messages next to a message box: one "Saved" button that opens the list, a tap fills the box or sends (web SnippetBar). */
final class ComposeSnippets {
    /** What the box gives the list, and what it takes back. */
    interface Use {
        /** The pane's project folder, empty if none. */
        String project();

        /** What was sent lately, newest first. */
        List<String> recent();

        void fill(String text);

        void send(String text);
    }

    interface Loaded {
        /** null when the list was read. */
        void loaded(String error);
    }

    private static final long STALE_MS = 30_000;
    // One copy of the list for every card: the server holds it, and a change on another device shows up within STALE_MS.
    private static volatile List<ComposeSnippetData.Snip> cache = Collections.emptyList();
    private static volatile long loadedAt;

    private final Activity host;
    private final Palette p;
    private final ComposeStore store;
    private final Use use;
    private final Button toggle;
    private final LinearLayout panel;
    private boolean listed;
    private boolean recent;

    ComposeSnippets(Activity host, Palette p, ComposeStore store, Use use) {
        this.host = host;
        this.p = p;
        this.store = store;
        this.use = use;
        toggle = UiKit.button(host, p, "+ Add", UiKit.PLAIN, v -> {
            if (have() == 0) {
                edit();
                return;
            }
            listed = !listed;
            recent = false;
            render();
        });
        panel = UiKit.column(host);
        panel.setVisibility(View.GONE);
    }

    static List<ComposeSnippetData.Snip> cached() {
        return cache;
    }

    static void reload(Activity host, Loaded done) {
        Bg.run(host, () -> ComposeSnippetData.parse(NativeApi.get(host, "/api/snippets")), (list, e) -> {
            if (e == null) {
                cache = list;
                loadedAt = System.currentTimeMillis();
            }
            done.loaded(e == null ? null : ComposeSend.error(e));
        });
    }

    View button() {
        return toggle;
    }

    View list() {
        return panel;
    }

    /** Called on every card refresh: re-reads the list when it is old. */
    void refresh() {
        if (System.currentTimeMillis() - loadedAt > STALE_MS) {
            loadedAt = System.currentTimeMillis(); // one request, not one per card
            reload(host, e -> render());
        }
        render();
    }

    private int have() {
        return ComposeSnippetData.mine(cache, use.project()).size() + use.recent().size();
    }

    private void edit() {
        new ComposeSnippetEditor(host, p, store, use.project(), this::render).show();
    }

    private void render() {
        List<ComposeSnippetData.Snip> mine = ComposeSnippetData.mine(cache, use.project());
        List<String> lately = use.recent();
        toggle.setText(mine.size() + lately.size() > 0 ? "Saved " + (listed ? "\u25b4" : "\u25be") : "+ Add");
        panel.removeAllViews();
        panel.setVisibility(listed ? View.VISIBLE : View.GONE);
        if (!listed) return;
        if (recent) {
            for (int i = 0; i < Math.min(8, lately.size()); i++) panel.addView(item(lately.get(i), t -> use.fill(t)), UiKit.wide(host, 4));
            return;
        }
        for (ComposeSnippetData.Snip s : mine) panel.addView(item(s.text, t -> {
            if (store.sendOnTap()) use.send(t);
            else use.fill(t);
        }), UiKit.wide(host, 4));
        if (!lately.isEmpty()) panel.addView(plain("\u21ba Recent", () -> {
            recent = true;
            render();
        }), UiKit.wide(host, 4));
        panel.addView(plain(cache.isEmpty() ? "+ Add" : "Edit", () -> {
            listed = false;
            render();
            edit();
        }), UiKit.wide(host, 4));
    }

    private View item(String text, java.util.function.Consumer<String> pick) {
        Button b = plain(text, () -> {
            listed = false;
            recent = false;
            render();
            pick.accept(text);
        });
        b.setSingleLine();
        b.setEllipsize(android.text.TextUtils.TruncateAt.END);
        b.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
        return b;
    }

    private Button plain(String label, Runnable run) {
        return UiKit.button(host, p, label, UiKit.PLAIN, v -> run.run());
    }
}
