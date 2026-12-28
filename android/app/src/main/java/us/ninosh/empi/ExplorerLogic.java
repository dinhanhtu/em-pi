package us.ninosh.empi;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

import us.ninosh.empi.ExplorerData.Dir;
import us.ninosh.empi.ExplorerData.Entry;

/** Pure helpers of the native Explorer (web explorerLogic.ts): paths, filtering, sorting, change marks and wording. */
final class ExplorerLogic {
    static final String[] ORDERS = {"name", "newest", "largest"};
    /** A symlink back into its own folder would otherwise be followed for ever. */
    static final int MAX_CHAIN = 12;
    static final int MAX_CHANGED_ROWS = 60;
    /** How many of the recent files the chip lists. */
    static final int RECENT_SHOWN = 5;

    private ExplorerLogic() {}

    static String base(String paneId) {
        return "/api/panes/" + GitLogic.enc(paneId) + "/explorer";
    }

    static String dirPath(String base, String rel) {
        return rel.isEmpty() ? base : base + "?path=" + GitLogic.enc(rel);
    }

    static String filePath(String base, String rel, boolean tail) {
        return base + "/file?path=" + GitLogic.enc(rel) + (tail ? "&tail=1" : "");
    }

    /** The route that turns an absolute path into the files host's shareable address. */
    static String linkPath(String absolute) {
        return "/api/file-link?path=" + GitLogic.enc(absolute);
    }

    /** `mode` is "inline" (a picture in the page) or "download" (the bytes as an attachment). */
    static String bytesPath(String base, String rel, String mode) {
        return base + "/file?path=" + GitLogic.enc(rel) + "&" + mode + "=1";
    }

    /** Parent relative path, or null at the project root. */
    static String parent(String rel) {
        if (rel.isEmpty()) return null;
        int cut = rel.lastIndexOf('/');
        return cut < 0 ? "" : rel.substring(0, cut);
    }

    static String leaf(String rel) {
        return rel.substring(rel.lastIndexOf('/') + 1);
    }

    /** The project folder's name, then each folder down to `rel`: label and path pairs. */
    static List<String[]> crumbs(String rootName, String rel) {
        List<String[]> out = new ArrayList<>();
        out.add(new String[] {rootName.isEmpty() ? "/" : rootName, ""});
        String acc = "";
        for (String part : rel.split("/")) {
            if (part.isEmpty()) continue;
            acc = acc.isEmpty() ? part : acc + "/" + part;
            out.add(new String[] {part, acc});
        }
        return out;
    }

    static String absolute(String root, String rel) {
        if (rel.isEmpty()) return root;
        return root.replaceAll("/+$", "") + "/" + rel;
    }

    /** Entries whose name holds every typed word (any case, any order). */
    static List<Entry> filter(List<Entry> entries, String query) {
        String[] words = query.toLowerCase(Locale.ROOT).trim().split("\\s+");
        if (words.length == 1 && words[0].isEmpty()) return entries;
        List<Entry> out = new ArrayList<>();
        for (Entry e : entries) {
            String name = e.name.toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= name.contains(w);
            if (all) out.add(e);
        }
        return out;
    }

    /** Folders stay first; "newest" runs each group from the latest change, "largest" runs the files from the biggest. */
    static List<Entry> sort(List<Entry> entries, String order) {
        if ("name".equals(order)) return entries;
        List<Entry> out = new ArrayList<>(entries);
        boolean bigger = "largest".equals(order);
        Collections.sort(out, (a, b) -> {
            if (a.dir != b.dir) return a.dir ? -1 : 1;
            if (bigger) return a.dir ? 0 : Long.compare(b.size, a.size);
            return Long.compare(b.mtime, a.mtime);
        });
        return out;
    }

    /** The only entry when it is a folder holding nothing else (a Java package chain), else null. */
    static String soleChild(Dir d) {
        return d.entries.size() == 1 && !d.truncated && d.entries.get(0).dir ? d.entries.get(0).path : null;
    }

    /** Git reports the file, or something inside the folder, as changed; a path ending in "/" is a new folder listed whole. */
    static boolean isChanged(List<String> changed, Entry e) {
        for (String p : changed) {
            if (p.equals(e.path) || p.startsWith(e.path + "/") || (p.endsWith("/") && e.path.startsWith(p))) return true;
        }
        return false;
    }

    /** The changed paths sorted, a new folder as "dir:<path>"; cut past MAX_CHANGED_ROWS. */
    static List<String> changedRows(List<String> changed) {
        List<String> sorted = new ArrayList<>(changed);
        Collections.sort(sorted);
        List<String> rows = new ArrayList<>();
        for (String p : sorted.subList(0, Math.min(sorted.size(), MAX_CHANGED_ROWS))) rows.add(p.endsWith("/") ? "dir:" + p.substring(0, p.length() - 1) : p);
        return rows;
    }

    static boolean isMarkdown(String path) {
        return path.toLowerCase(Locale.ROOT).matches(".*\\.(md|markdown)");
    }

    static boolean isImage(String path) {
        return path.toLowerCase(Locale.ROOT).matches(".*\\.(png|jpe?g|gif|webp|avif|bmp|ico)");
    }

    static String sizeText(long bytes) {
        if (bytes >= 1048576) return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
        if (bytes >= 1024) return Math.round(bytes / 1024.0) + " KB";
        return bytes + " B";
    }

    static String meta(Entry e, long now) {
        if (e.dir) return e.symlink ? "link \u00b7 folder" : "folder";
        return sizeText(e.size) + " \u00b7 " + StatsLogic.agoLabel(e.mtime, now);
    }

    /** What each recent file shows as: its name, or its whole path when another one in the list has the same name. */
    static List<String> recentLabels(List<String> paths) {
        List<String> out = new ArrayList<>();
        for (String path : paths) {
            int same = 0;
            for (String other : paths) if (leaf(other).equals(leaf(path))) same++;
            out.add(same > 1 ? path : leaf(path));
        }
        return out;
    }

    static String order(String saved) {
        for (String o : ORDERS) if (o.equals(saved)) return o;
        return "name";
    }

    static String nextOrder(String order) {
        for (int i = 0; i < ORDERS.length; i++) if (ORDERS[i].equals(order)) return ORDERS[(i + 1) % ORDERS.length];
        return "name";
    }
}
