package us.ninosh.empi;

/** What the ask and approval sections need from the card that holds them. */
interface AskHost {
    /** Something was answered or turned out to be gone: read the pane list again now. */
    void changed();

    /** The section now shows, or no longer shows, a dialog or form: the card's status word and Yes/No row depend on it. */
    void shownChanged();
}
