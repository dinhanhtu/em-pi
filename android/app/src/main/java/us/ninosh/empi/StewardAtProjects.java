package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "ask to @em-pi ...": once the text ends in "@", the project folders that fit what follows it, as chips that finish the name
 * (web/src/atProjects.ts). Used under the steward's Ask box and under a pane's message box; `onText` gets the finished text.
 */
final class StewardAtProjects {
    private static final Pattern AT = Pattern.compile("(^|\\s)@([^\\s@]*)$");
    private static final int LIMIT = 6;
    /** Panes open and close while a card lives, and the chips list open ones first: the list is read again once it is this old. */
    private static final long STALE_MS = 60_000;

    /** One project folder as `GET /api/projects` lists it; `open` is the panes already working in it. */
    static final class Project {
        final String name;
        final boolean git;
        final int open;

        Project(String name, boolean git, int open) {
            this.name = name;
            this.git = git;
            this.open = open;
        }
    }

    final HorizontalScrollView view;
    private final Activity host;
    private final Palette p;
    private final Consumer<String> onText;
    private final LinearLayout row;
    private List<Project> list = new ArrayList<>();
    private boolean fetching;
    private long loadedAt;
    private String text = "";

    StewardAtProjects(Activity host, Palette p, Consumer<String> onText) {
        this.host = host;
        this.p = p;
        this.onText = onText;
        view = new HorizontalScrollView(host);
        view.setHorizontalScrollBarEnabled(false);
        row = UiKit.row(host);
        view.addView(row);
        view.setVisibility(View.GONE);
    }

    /** What follows the @ that ends the text, or null when the text does not end in one. */
    static String prefix(String text) {
        Matcher m = AT.matcher(text);
        return m.find() ? m.group(2) : null;
    }

    private static String key(String s) {
        return s.toLowerCase().replaceAll("[^a-z0-9]+", ""); // "em pi" and "em-pi" are one name, as the server reads them
    }

    private static int rank(Project p, String q) {
        if (key(p.name).startsWith(q)) return 0;
        for (String w : p.name.toLowerCase().split("[^a-z0-9]+")) if (w.startsWith(q)) return 1;
        return 2;
    }

    /** Names that start with the prefix, then those with a word that does; open ones first, git ahead of plain, nothing once the name is complete. */
    static List<Project> matches(List<Project> projects, String prefix) {
        String q = key(prefix);
        List<Project> out = new ArrayList<>();
        for (Project p : projects) {
            // a nested folder is not what "ask to @name" names
            if (!p.name.contains("/") && !p.name.equalsIgnoreCase(prefix) && rank(p, q) < 2) out.add(p);
        }
        out.sort(Comparator.<Project>comparingInt(a -> rank(a, q))
                .thenComparing(a -> a.open > 0 ? 0 : 1)
                .thenComparing(a -> a.git ? 0 : 1)
                .thenComparing(a -> a.name, String::compareToIgnoreCase));
        return out.size() > LIMIT ? out.subList(0, LIMIT) : out;
    }

    /** The text with the trailing @prefix finished as "@name ". */
    static String complete(String text, String name) {
        Matcher m = AT.matcher(text);
        return m.find() ? text.substring(0, m.start()) + m.group(1) + "@" + name + " " : text;
    }

    /** Call as the question changes. The list is fetched only once an @ is typed. */
    void update(String now) {
        text = now;
        String prefix = prefix(now);
        if (prefix == null) {
            view.setVisibility(View.GONE);
            return;
        }
        if ((list.isEmpty() || System.currentTimeMillis() - loadedAt > STALE_MS) && !fetching) load();
        draw(prefix);
    }

    private void load() {
        fetching = true;
        Bg.run(host, () -> {
            JSONArray a = new JSONObject(NativeApi.get(host, "/api/projects")).getJSONArray("projects");
            List<Project> out = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject j = a.getJSONObject(i);
                out.add(new Project(j.getString("name"), j.optBoolean("git"), j.optInt("open", 0)));
            }
            return out;
        }, (got, e) -> {
            fetching = false;
            if (got != null) {
                list = got;
                loadedAt = System.currentTimeMillis();
            }
            String prefix = prefix(text);
            if (prefix != null) draw(prefix);
        });
    }

    private void draw(String prefix) {
        row.removeAllViews();
        for (Project m : matches(list, prefix)) {
            row.addView(PaneListChips.chip(host, p, "@" + m.name, false, v -> onText.accept(complete(text, m.name))), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        }
        view.setVisibility(row.getChildCount() == 0 ? View.GONE : View.VISIBLE);
    }
}
