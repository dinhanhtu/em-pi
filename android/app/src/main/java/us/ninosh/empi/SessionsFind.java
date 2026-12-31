package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.style.BackgroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The Sessions page's search of what was said, in the newest sessions of every agent; a hit opens its session at that message with the words marked (web ContentSearch.tsx). */
final class SessionsFind {
    interface Opener {
        void open(String session, String hit, long at, String words);
    }

    private static final String[] AGENTS = {"all", "omp", "agy", "claude"};

    private final Activity host;
    private final Palette p;
    private final Opener opener;
    private final LinearLayout root;
    private final SearchBox box;
    private final Button go;
    private final PaneListChips.Row scopes;
    private final TextView note;
    private final LinearLayout results;
    private SessionsFindLogic.Found found;
    private String shownFor = "";
    private String agent = "all";
    private boolean busy;
    /** A newer search makes an older answer, still on its way, stale. */
    private int run;

    SessionsFind(Activity host, Palette p, Opener opener) {
        this.host = host;
        this.p = p;
        this.opener = opener;
        root = UiKit.column(host);
        box = new SearchBox(host, p, "Search what was said, in every session", "search-recent.session-words", "", null, text -> paintScopes()).submitting(this::search);
        go = UiKit.button(host, p, "Go", UiKit.PLAIN, v -> search());
        go.setContentDescription("Search inside sessions");
        LinearLayout line = UiKit.row(host);
        line.addView(box.view(), new LinearLayout.LayoutParams(0, -2, 1));
        line.addView(go, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        root.addView(line);
        scopes = new PaneListChips.Row(host);
        scopes.view.setVisibility(View.GONE);
        root.addView(scopes.view, UiKit.wide(host, 6));
        note = UiKit.text(host, "", 12, p.muted, false);
        note.setVisibility(View.GONE);
        root.addView(note, UiKit.wide(host, 6));
        results = UiKit.column(host);
        root.addView(results, UiKit.wide(host, 4));
    }

    View view() {
        return root;
    }

    private void search() {
        String words = box.text().trim();
        if (busy || !SessionsFindLogic.valid(words)) return;
        box.blur();
        int mine = ++run;
        busy = true;
        go.setEnabled(false);
        note.setText("Searching the latest sessions\u2026");
        note.setVisibility(View.VISIBLE);
        String scope = agent;
        Bg.run(host, () -> new SessionsFindLogic.Found(NativeApi.get(host, SessionsFindLogic.path(Uri.encode(words), scope))), (f, e) -> {
            if (mine != run) return;
            busy = false;
            go.setEnabled(true);
            if (e != null) {
                note.setText("Could not search: " + e.getMessage());
                return;
            }
            found = f;
            shownFor = words;
            box.count(f.results.size());
            paintScopes();
            paint();
        });
    }

    private void clear() {
        ++run;
        busy = false;
        go.setEnabled(true);
        found = null;
        shownFor = "";
        agent = "all";
        box.setText("");
        paintScopes();
        paint();
    }

    /** Nothing to scope until there are words or results, and a scope picked earlier stays shown so it is never applied unseen. */
    private void paintScopes() {
        boolean scoping = !box.text().isEmpty() || found != null || !"all".equals(agent);
        scopes.view.setVisibility(scoping ? View.VISIBLE : View.GONE);
        if (!scoping || !scopes.stale(agent + "|" + (found != null))) return;
        for (String a : AGENTS) {
            scopes.add(PaneListChips.chip(host, p, "all".equals(a) ? "Every agent" : a, a.equals(agent), v -> {
                agent = a;
                paintScopes();
                // a scope picked beside results asks again, as the web's does; before any, it only waits for Go
                if (found != null) search();
            }));
        }
        scopes.add(PaneListChips.chip(host, p, "Clear", false, v -> clear()));
    }

    private void paint() {
        results.removeAllViews();
        note.setVisibility(found == null ? View.GONE : View.VISIBLE);
        if (found == null) return;
        note.setText(SessionsFindLogic.note(found));
        for (SessionsFindLogic.Result r : found.results) results.addView(card(r), UiKit.wide(host, 6));
    }

    private View card(SessionsFindLogic.Result r) {
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout top = UiKit.row(host);
        top.addView(UiKit.text(host, r.project, 14, p.text, true), new LinearLayout.LayoutParams(0, -2, 1));
        top.addView(UiKit.chip(host, p, r.agent, p.agent(r.agent), false));
        card.addView(top);
        card.addView(UiKit.text(host, r.title + " \u00b7 " + StatsLogic.agoLabel(r.updated, System.currentTimeMillis()), 12, p.muted, false), UiKit.wide(host, 2));
        for (SessionsFindLogic.Hit h : r.hits) {
            TextView hit = UiKit.text(host, marked(h.snippet), 13, p.text, false);
            hit.setMinHeight(UiKit.dp(host, 48));
            hit.setGravity(Gravity.CENTER_VERTICAL);
            hit.setClickable(true);
            hit.setContentDescription("Open the session at: " + h.snippet);
            hit.setOnClickListener(v -> opener.open(r.id, h.id, h.at, shownFor));
            card.addView(hit, UiKit.wide(host, 4));
        }
        return card;
    }

    private CharSequence marked(String snippet) {
        SpannableString s = new SpannableString(snippet);
        List<int[]> at = SessionsFindLogic.marks(snippet, shownFor);
        for (int[] m : at) s.setSpan(new BackgroundColorSpan(Palette.mix(p.amber, p.surface, 0.4f)), m[0], m[1], Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        return s;
    }
}
