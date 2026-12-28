package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What the Git screen reads and sends (web git.ts, types/git.ts, git-routes.ts): the repository, its sections, the request bodies. */
final class GitLogic {
    static final String TAB_KEY = "git-tab";

    private GitLogic() {}

    static final class File {
        final String path;
        final String from;
        final String index;
        final String worktree;
        final boolean untracked;
        final boolean conflict;

        File(JSONObject j) {
            path = j.optString("path");
            from = j.has("from") ? j.optString("from") : null;
            index = j.optString("index", ".");
            worktree = j.optString("worktree", ".");
            untracked = j.optBoolean("untracked");
            conflict = j.optBoolean("conflict");
        }

        String shown() {
            return from == null ? path : from + " \u2192 " + path;
        }
    }

    static final class Repo {
        final String name;
        final String branch;
        final String head;
        final String upstream;
        final int ahead;
        final int behind;
        final List<File> files = new ArrayList<>();
        final List<String> remotes = new ArrayList<>();
        final String author;

        Repo(JSONObject j) {
            name = j.optString("name");
            branch = j.isNull("branch") ? null : j.optString("branch");
            head = j.isNull("head") ? null : j.optString("head");
            upstream = j.isNull("upstream") ? null : j.optString("upstream");
            ahead = j.optInt("ahead");
            behind = j.optInt("behind");
            JSONArray fs = j.optJSONArray("files");
            for (int i = 0; fs != null && i < fs.length(); i++) files.add(new File(fs.optJSONObject(i)));
            JSONArray rs = j.optJSONArray("remotes");
            for (int i = 0; rs != null && i < rs.length(); i++) remotes.add(rs.optJSONObject(i).optString("name") + ": " + rs.optJSONObject(i).optString("url"));
            JSONObject a = j.optJSONObject("author");
            author = a == null ? "" : a.optString("email").isEmpty() ? a.optString("name") : a.optString("name") + " <" + a.optString("email") + ">";
        }
    }

    /** The repository, or null when the pane's project is not in one. */
    static Repo repo(String body) throws JSONException {
        JSONObject r = new JSONObject(body).optJSONObject("repo");
        return r == null ? null : new Repo(r);
    }

    static final class Sections {
        final List<File> conflicts = new ArrayList<>();
        final List<File> staged = new ArrayList<>();
        final List<File> changes = new ArrayList<>();
        final List<File> untracked = new ArrayList<>();
    }

    /** A file with both staged and unstaged edits is in both lists: each side is its own row with its own button. */
    static Sections sections(List<File> files) {
        Sections s = new Sections();
        for (File f : files) {
            if (f.conflict) {
                s.conflicts.add(f);
            } else if (f.untracked) {
                s.untracked.add(f);
            } else {
                if (!".".equals(f.index)) s.staged.add(f);
                if (!".".equals(f.worktree)) s.changes.add(f);
            }
        }
        return s;
    }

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

    /** Files whose path, previous name or status word contains every typed word (any case, any order). */
    static List<File> filter(List<File> files, String query) {
        String[] words = query.trim().toLowerCase(Locale.ROOT).split("\\s+");
        List<File> out = new ArrayList<>();
        for (File f : files) {
            String hay = (f.path + " " + (f.from == null ? "" : f.from) + " " + statusWord(f.index) + " " + statusWord(f.worktree)).toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= w.isEmpty() || hay.contains(w);
            if (all) out.add(f);
        }
        return out;
    }

    /** "main \u00b7 2 ahead, 1 behind of origin/main"; "feat \u00b7 up to date" with an upstream; just the name without one. */
    static String branchLine(Repo r) {
        String name = r.branch != null ? r.branch : r.head != null ? "detached at " + r.head : "no commits yet";
        if (r.upstream == null) return name;
        List<String> sync = new ArrayList<>();
        if (r.ahead > 0) sync.add(r.ahead + " ahead");
        if (r.behind > 0) sync.add(r.behind + " behind");
        return name + " \u00b7 " + (sync.isEmpty() ? "up to date" : String.join(", ", sync) + " of " + r.upstream);
    }

    /** The remotes one per line, then who commits here. */
    static String remoteLines(Repo r) {
        String where = r.remotes.isEmpty() ? "No remote configured" : String.join("\n", r.remotes);
        return r.author.isEmpty() ? where : where + "\ncommits as " + r.author;
    }

    static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    static String base(String paneId) {
        return "/api/panes/" + enc(paneId) + "/git";
    }

    static String diffPath(String base, String path, boolean staged) {
        return base + "/diff?path=" + enc(path) + "&staged=" + (staged ? 1 : 0);
    }

    // org.json only fails on a null key or a non-finite number: none of these bodies can

    static String simple(String action) {
        return body(new JSONObject(), action);
    }

    static String paths(String action, String path) {
        return body(new JSONObject(), action, "paths", new JSONArray().put(path));
    }

    static String commit(String message) {
        return body(new JSONObject(), "commit", "message", message.trim());
    }

    static String branch(String action, String name) {
        return body(new JSONObject(), action, "branch", name.trim());
    }

    private static String body(JSONObject j, String action, Object... more) {
        try {
            j.put("action", action);
            for (int i = 0; i + 1 < more.length; i += 2) j.put((String) more[i], more[i + 1]);
            return j.toString();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** What a finished action says: git's own message, else the new commit's short hash, else nothing. */
    static String note(String body) {
        try {
            JSONObject j = new JSONObject(body);
            String m = j.optString("message").trim();
            String c = j.optString("commit");
            return !m.isEmpty() ? m : c.isEmpty() ? null : "Committed " + c;
        } catch (JSONException e) {
            return null;
        }
    }

    static String words(java.io.IOException e) {
        if (e instanceof NativeApi.Refusal) return e.getMessage();
        return "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage());
    }
}
