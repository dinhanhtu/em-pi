package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.CheckBox;
import android.widget.LinearLayout;

import java.util.LinkedHashSet;
import java.util.Set;

/** "From your PC": tick several notices and mark them read together; the read ones fold away (web OsNotices.tsx). */
final class OsNoticesView {
    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private OsNotices notices = new OsNotices();
    private String seen = "";
    private Set<String> picked = new LinkedHashSet<>();
    private boolean showRead;
    private boolean busy;
    private String error = "";

    OsNoticesView(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        root.setVisibility(View.GONE);
    }

    View view() {
        return root;
    }

    /** Reads the list; an unchanged one is not drawn again, so a tick is not lost to a poll. */
    void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/os-notices"), (json, e) -> {
            if (json == null || json.equals(seen)) return;
            try {
                notices = OsNotices.parse(json);
            } catch (org.json.JSONException bad) {
                return;
            }
            seen = json;
            picked = notices.stillUnread(picked);
            render();
        });
    }

    private void act(String path, String body) {
        if (busy) return;
        busy = true;
        error = "";
        render();
        Bg.run(host, () -> NativeApi.post(host, path, body), (value, e) -> {
            busy = false;
            if (e != null) {
                error = e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage();
                render();
                return;
            }
            picked = new LinkedHashSet<>();
            seen = "";
            fetch();
        });
    }

    private void render() {
        root.removeAllViews();
        root.setVisibility(notices.empty() ? View.GONE : View.VISIBLE);
        if (notices.empty()) return;
        long now = System.currentTimeMillis();
        int n = notices.unread.size();
        root.addView(UiKit.text(host, "From your PC" + (n > 0 ? " \u00b7 " + n : ""), 13, p.muted, true), UiKit.wide(host, 6));
        if (!error.isEmpty()) root.addView(UiKit.text(host, error, 13, p.bad, false), UiKit.wide(host, 6));
        if (n > 0) addActions(n);
        for (OsNotices.Notice x : notices.unread) root.addView(card(x, now, true), UiKit.wide(host, 8));
        if (!notices.read.isEmpty()) {
            LinearLayout bar = UiKit.row(host);
            bar.addView(UiKit.button(host, p, showRead ? "Hide read" : "Read \u00b7 " + notices.read.size(), UiKit.PLAIN, v -> {
                showRead = !showRead;
                render();
            }));
            if (showRead) {
                View clear = UiKit.button(host, p, "Clear read", UiKit.PLAIN, v -> act("/api/os-notices/clear", "{}"));
                clear.setEnabled(!busy);
                bar.addView(clear, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
            }
            root.addView(bar, UiKit.wide(host, 8));
        }
        if (showRead) for (OsNotices.Notice x : notices.read) root.addView(card(x, now, false), UiKit.wide(host, 8));
    }

    private void addActions(int unread) {
        boolean every = picked.size() == unread;
        LinearLayout bar = UiKit.row(host);
        View all = UiKit.button(host, p, every ? "Select none" : "Select all", UiKit.PLAIN, v -> {
            picked = new LinkedHashSet<>();
            if (!every) for (OsNotices.Notice x : notices.unread) picked.add(x.id);
            render();
        });
        all.setEnabled(!busy);
        bar.addView(all);
        View mark = UiKit.button(host, p, picked.isEmpty() ? "Mark read" : "Mark " + picked.size() + " read", UiKit.PRIMARY, v -> act("/api/os-notices/read", OsNotices.readBody(picked)));
        mark.setEnabled(!busy && !picked.isEmpty());
        bar.addView(mark, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        root.addView(bar, UiKit.wide(host, 8));
    }

    private View card(OsNotices.Notice x, long now, boolean open) {
        Card card = new Card(host);
        card.style(p, p.muted, 0f, false);
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.TOP);
        LinearLayout text = UiKit.column(host);
        text.addView(UiKit.text(host, x.source(now), 12, p.muted, false));
        if (!x.title.isEmpty()) text.addView(UiKit.text(host, x.title, 15, p.text, true));
        if (!x.body.isEmpty()) text.addView(UiKit.text(host, x.body, 14, p.text, false));
        if (open) {
            CheckBox box = new CheckBox(host);
            box.setChecked(picked.contains(x.id));
            box.setContentDescription("Select: " + (x.title.isEmpty() ? x.body : x.title));
            box.setOnClickListener(v -> {
                if (!picked.remove(x.id)) picked.add(x.id);
                render();
            });
            row.addView(box);
            card.setOnClickListener(v -> box.performClick());
            UsageTouch.named(card, "Select a notice");
        } else {
            card.setAlpha(0.6f);
        }
        row.addView(text, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        card.body.addView(row);
        return card;
    }
}
