package us.ninosh.empi;

import java.util.ArrayDeque;

/** The sessions a reader walked away from by tapping a parent or sub-agent link, newest first: the last one is where the pane page started. */
final class PaneTxTrail {
    private final ArrayDeque<String> left = new ArrayDeque<>();

    boolean away() {
        return !left.isEmpty();
    }

    void leave(String id) {
        left.push(id);
    }

    String back() {
        return left.pop();
    }

    /** The pane moved on to another session while the reader was away: back out lands there, not on the old one. */
    void rehome(String id) {
        left.removeLast();
        left.addLast(id);
    }
}
