package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;

/**
 * What narrows the list and what is left of it: PaneList.tsx's flags and derived lists. The flags that the web keeps for the
 * visit (useKept) live in this object, which the screen holds for as long as the app's home is open; the stored ones
 * (scope, By project, Collapse) are in {@link PaneListPrefs}.
 */
final class PaneListFilter {
    /** The search box appears once a list is long enough to need it. */
    static final int SEARCH_FROM = 4;

    static final class Result {
        /** Agent panes (or all panes) before any narrowing. */
        List<PaneInfo> listed = new ArrayList<>();
        List<PaneListGroups.Group> projects = new ArrayList<>();
        /** The project chips, in the order this visit first had them. */
        List<PaneListGroups.Group> chips = new ArrayList<>();
        List<PaneInfo> visible = new ArrayList<>();
        /** The project filter in force: null when none is chosen or its folder has no pane any more. */
        String project;
        int waiting;
        int suggestions;
        int onAlibaba;
        boolean filtering;
        boolean filtered;
        /** Search hits among the hidden shell panes, when the list shows none. */
        int hiddenShellHits;
    }

    boolean needsOnly;
    boolean alibabaOnly;
    boolean suggestedOnly;
    String projectFilter;
    String query = "";
    private List<String> chipOrder = new ArrayList<>();

    Result apply(List<PaneInfo> panes, boolean showAll) {
        Result r = new Result();
        r.listed = PaneOrder.only(panes, showAll);
        r.projects = PaneListGroups.group(PaneOrder.sort(r.listed));
        r.chips = PaneListGroups.holdOrder(chipOrder, r.projects);
        chipOrder = new ArrayList<>();
        for (PaneListGroups.Group g : r.chips) chipOrder.add(g.key);
        for (PaneListGroups.Group g : r.projects) if (g.key.equals(projectFilter)) r.project = projectFilter;
        List<PaneInfo> narrowed = new ArrayList<>();
        for (PaneInfo p : r.listed) {
            if ("attention".equals(p.status)) r.waiting++;
            if (PaneOrder.hasSuggestion(p)) r.suggestions++;
            if (PaneOrder.onAlibaba(p)) r.onAlibaba++;
            if ((!needsOnly || "attention".equals(p.status)) && (!alibabaOnly || PaneOrder.onAlibaba(p)) && (!suggestedOnly || PaneOrder.hasSuggestion(p))
                    && (r.project == null || r.project.equals(PaneOrder.orEmpty(p.cwd)))) narrowed.add(p);
        }
        r.visible = PaneOrder.sort(PaneOrder.search(narrowed, query));
        r.filtering = !query.trim().isEmpty();
        r.filtered = needsOnly || alibabaOnly || suggestedOnly || r.project != null || r.filtering;
        if (!showAll && !needsOnly && !alibabaOnly && !suggestedOnly && r.project == null && r.filtering && r.visible.isEmpty()) {
            r.hiddenShellHits = PaneOrder.search(panes, query).size();
        }
        return r;
    }

    void clear() {
        needsOnly = false;
        alibabaOnly = false;
        suggestedOnly = false;
        projectFilter = null;
        query = "";
    }

    /** What an empty list says, in the web's words. */
    String emptyText(Result r, boolean showAll) {
        if (r.filtering) return "No pane matches \"" + query.trim() + "\".";
        if (needsOnly) return "Nothing needs you right now.";
        if (suggestedOnly) return "No pane has a suggested message ready.";
        if (alibabaOnly) return "No pane is on the Alibaba Token Plan.";
        if (r.project != null) return "No pane in that project matches.";
        return showAll ? "No tmux panes found." : "No agent panes running.";
    }
}
