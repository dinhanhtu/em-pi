package us.ninosh.empi;

/** What the card's actions row needs from the reply above it: whether the reply can be folded, whether it is, and the toggle. */
interface PaneHeadReply {
    boolean collapsible();

    boolean collapsed();

    void toggle();
}
