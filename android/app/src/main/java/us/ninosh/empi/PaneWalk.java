package us.ninosh.empi;

import java.util.List;

/** The walk from one pane to the next in the order the list shows (paneNeighbour in web/src/logic.ts). */
final class PaneWalk {
    private PaneWalk() {}

    /**
     * The pane next to `id` in `order` (the previous one for -1), so a look at each pane costs one tap a step. Null at either
     * end, and when `id` is not in the order at all: then no arrow is drawn rather than one that guesses.
     */
    static String neighbour(List<String> order, String id, int by) {
        int at = order.indexOf(id);
        if (at < 0) return null;
        int to = at + by;
        return to < 0 || to >= order.size() ? null : order.get(to);
    }
}
