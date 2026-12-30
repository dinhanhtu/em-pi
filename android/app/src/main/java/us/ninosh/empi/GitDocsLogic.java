package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What the Git screen's Docs tab reads (web GitDocs.tsx, git-docs.ts): the project's Markdown files and one file's text. */
final class GitDocsLogic {
    static final String CHANGES = "changes";
    static final String HISTORY = "history";
    static final String DOCS = "docs";
    /** The filter appears once the list is longer than a screen, as on the web. */
    static final int SEARCH_FROM = 8;

    private GitDocsLogic() {}

    /** The remembered tab; a value from an older build falls back to Changes instead of showing nothing. */
    static String tab(String stored) {
        return HISTORY.equals(stored) || DOCS.equals(stored) ? stored : CHANGES;
    }

    /** The Markdown files, in the order the server sent, and how many diagram pages (html) it left out for the dashboard. */
    static final class Listing {
        final List<String> files = new ArrayList<>();
        int pages;

        Listing(String body) throws JSONException {
            JSONArray a = new JSONObject(body).getJSONArray("docs");
            for (int i = 0; i < a.length(); i++) {
                String path = a.getString(i);
                if (path.toLowerCase(Locale.ROOT).endsWith(".html")) pages++;
                else files.add(path);
            }
        }
    }

    static final class Doc {
        final String text;
        final boolean truncated;

        Doc(String body) throws JSONException {
            JSONObject j = new JSONObject(body);
            text = j.getString("text");
            truncated = j.optBoolean("truncated");
        }
    }

    static String list(String base) {
        return base + "/docs";
    }

    static String doc(String base, String path) {
        return base + "/doc?path=" + GitLogic.enc(path);
    }

    /** Paths that hold every typed word (any case, any order). */
    static List<String> filter(List<String> paths, String query) {
        String[] words = query.trim().toLowerCase(Locale.ROOT).split("\\s+");
        List<String> out = new ArrayList<>();
        for (String path : paths) {
            String hay = path.toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= w.isEmpty() || hay.contains(w);
            if (all) out.add(path);
        }
        return out;
    }

    /** A contents list is offered from this many headings; fewer are seen at a glance. */
    static final int CONTENTS_FROM = 4;

    /** A find box is offered from this many characters, as on the web; a shorter file is read at a glance. */
    static final int FIND_FROM = 3000;

    static boolean findable(String text) {
        return text.length() >= FIND_FROM;
    }

    /** A heading as it reads, without its Markdown marks (`code`, **bold**, link targets). */
    static String headingText(String markdown) {
        StringBuilder s = new StringBuilder();
        for (PaneReplyInline.Run r : DocLinks.mark(PaneReplyInline.parse(markdown))) s.append(r.text);
        return s.toString().trim();
    }

    /** How far a contents entry is pushed in, in dp: each level under the top one adds a step. */
    static int indent(int level) {
        return Math.max(0, level - 1) * 14;
    }

    /** The line under the list about diagram pages, which only the dashboard can run. */
    static String pagesNote(int pages) {
        if (pages == 0) return null;
        return pages == 1 ? "1 diagram page stays on the dashboard." : pages + " diagram pages stay on the dashboard.";
    }
}
