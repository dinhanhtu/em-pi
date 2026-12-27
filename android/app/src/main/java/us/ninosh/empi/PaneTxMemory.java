package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;

/** A transcript reopened where it was left being read (web TranscriptBody.tsx seek and anchorOf): page back until that message shows, then put it where it was. */
final class PaneTxMemory {
    /** How many older pages a return may pull before giving up on finding the message. */
    private static final int SEEK_PAGES = 12;

    private final Activity host;
    private final ScrollView scroll;
    private final LinearLayout items;
    private final PaneTxList list;
    private final PaneTxFollow follow;
    private final PaneTxModel model;
    private PaneTxSpots.Spot seek;
    private int loads;
    private boolean placing;

    PaneTxMemory(Activity host, ScrollView scroll, LinearLayout items, PaneTxList list, PaneTxFollow follow, PaneTxModel model) {
        this.host = host;
        this.scroll = scroll;
        this.items = items;
        this.list = list;
        this.follow = follow;
        this.model = model;
    }

    /** A session was opened; `resume` when it was not opened at a message, so where it was left counts. */
    void begin(boolean resume) {
        seek = resume ? PaneTxSpots.of(host, model.id()) : null;
        loads = 0;
        placing = false;
    }

    boolean seeking() {
        return seek != null;
    }

    /** A jump to a search hit or the session's start is where the reader wants to be. */
    void leave() {
        seek = null;
    }

    /** Latest: the next visit starts at the newest message too. */
    void forget() {
        seek = null;
        PaneTxSpots.forget(host, model.id());
    }

    void flush() {
        PaneTxSpots.flush(host);
    }

    /** After each change while seeking: place the spot once its message is loaded, else read one page further back. */
    void step() {
        if (seek == null || placing || model.busy) return;
        if (model.error != null || model.page != null && model.entries.isEmpty()) {
            giveUp();
            return;
        }
        if (model.entries.isEmpty()) return;
        if (list.blockOf(seek.id) != null) place(seek);
        else if (model.cursor == null) giveUp(); // all of it is loaded and the message is not in it
        else if (loads < SEEK_PAGES) {
            loads++;
            model.load(model.cursor, PaneTxModel.Mode.OLDER);
        } else seek = null; // too far back to chase: stay at the oldest page reached
    }

    private void giveUp() {
        seek = null;
        follow.followEnd();
    }

    private void place(PaneTxSpots.Spot want) {
        placing = true;
        // The messages were just drawn: the view is laid out by the time this runs.
        scroll.post(() -> {
            View at = list.blockOf(want.id);
            if (at != null) scroll.scrollTo(0, Math.max(0, items.getTop() + at.getTop() - want.offset));
            else follow.followEnd();
            seek = null;
            placing = false;
        });
    }

    /** The reader scrolled: remember where, or forget it at the newest message, which asks for nothing. */
    void moved(PaneTxLogic.Ends ends) {
        // A list that is still empty is not a place to come back to.
        if (seek != null || model.id() == null || model.entries.isEmpty()) return;
        if (ends.atBottom) {
            PaneTxSpots.forget(host, model.id());
            return;
        }
        int top = scroll.getScrollY();
        for (int i = 0; i < items.getChildCount(); i++) {
            View c = items.getChildAt(i);
            int y = items.getTop() + c.getTop();
            if (y + c.getHeight() <= top + 1) continue;
            PaneTxSpots.remember(host, model.id(), new PaneTxSpots.Spot(list.idAt(i), y - top));
            return;
        }
    }
}
