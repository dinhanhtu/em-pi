package us.ninosh.empi;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The panes gathered by working folder: the web's groupPanes.ts, which drives the project chips and the By project list. */
final class PaneListGroups {
    static final class Group {
        /** The working folder the panes share. */
        final String key;
        String title;
        final List<PaneInfo> panes = new ArrayList<>();
        int waiting;
        int working;
        /** How many offer a suggested message to send in one tap. */
        int suggested;

        Group(String key, String title) {
            this.key = key;
            this.title = title;
        }

        /** What the project chip's dot says: someone needs you, else something is working, else all idle. */
        String state() {
            return waiting > 0 ? "attention" : working > 0 ? "working" : "idle";
        }

        String suggestedLabel() {
            return suggested == 0 ? "" : suggested == 1 ? "a suggested message ready" : suggested + " suggested messages ready";
        }
    }

    private PaneListGroups() {}

    /** The folder's last segment (the web's projectOf): the whole text when it has none. */
    static String projectOf(String cwd) {
        String[] parts = cwd.split("/");
        for (int i = parts.length - 1; i >= 0; i--) if (!parts[i].isEmpty()) return parts[i];
        return cwd;
    }

    private static String lastTwo(String cwd) {
        List<String> parts = new ArrayList<>();
        for (String s : cwd.split("/")) if (!s.isEmpty()) parts.add(s);
        if (parts.isEmpty()) return cwd;
        return String.join("/", parts.subList(Math.max(0, parts.size() - 2), parts.size()));
    }

    /**
     * `panes`, already in list order, by folder. A group sits where its first pane was, so pinned, needs-you and most recent
     * still decide which project comes first. Two folders with one last name are told apart by their parent folder.
     */
    static List<Group> group(List<PaneInfo> panes) {
        Map<String, Group> groups = new LinkedHashMap<>();
        for (PaneInfo p : panes) {
            String cwd = PaneOrder.orEmpty(p.cwd);
            Group g = groups.get(cwd);
            if (g == null) {
                g = new Group(cwd, projectOf(cwd));
                groups.put(cwd, g);
            }
            g.panes.add(p);
            if (PaneOrder.hasSuggestion(p)) g.suggested++;
            if ("attention".equals(p.status)) g.waiting++;
            else if ("working".equals(p.status)) g.working++;
        }
        List<Group> all = new ArrayList<>(groups.values());
        Map<String, Integer> count = new HashMap<>();
        for (Group g : all) count.merge(g.title, 1, Integer::sum);
        for (Group g : all) if (count.get(g.title) > 1) g.title = lastTwo(g.key);
        return all;
    }

    /**
     * `groups` in the order `held` named their folders, the rest after them in list order. A chip must not move under the
     * thumb when a pane's state changes; the dots say who needs you.
     */
    static List<Group> holdOrder(List<String> held, List<Group> groups) {
        List<Group> out = new ArrayList<>(groups);
        // List.sort is stable, so folders not held keep their list order behind the held ones.
        out.sort((a, b) -> Integer.compare(rank(held, a), rank(held, b)));
        return out;
    }

    private static int rank(List<String> held, Group g) {
        int at = held.indexOf(g.key);
        return at < 0 ? held.size() : at;
    }

    /** The next project after `current` (wrapping, from the first when none is picked) with a suggested message, never `current` itself. */
    static Group nextSuggested(List<Group> chips, String current) {
        int at = -1;
        for (int i = 0; i < chips.size(); i++) if (chips.get(i).key.equals(current)) at = i;
        for (int step = 1; step <= chips.size(); step++) {
            Group g = chips.get((at + step + chips.size()) % chips.size());
            if (!g.key.equals(current) && g.suggested > 0) return g;
        }
        return null;
    }
}
