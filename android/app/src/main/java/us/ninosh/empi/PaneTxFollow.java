package us.ninosh.empi;

import android.app.Activity;
import android.view.MotionEvent;
import android.widget.LinearLayout;
import android.widget.ScrollView;

/** Where the reader is in the list: at the end the list follows what arrives, elsewhere it keeps the place when older messages land above (web TranscriptBody.tsx scroll logic). */
final class PaneTxFollow {
    interface Edges {
        /** The reader scrolled; `ends` says whether the top or the end is in reach. */
        void reached(PaneTxLogic.Ends ends);
    }

    private final Activity host;
    private final ScrollView scroll;
    private final LinearLayout content;
    private final Edges edges;
    private boolean pinned = true;
    private boolean away;
    private boolean down;
    private boolean userMoved;
    private boolean toTop;
    private boolean hold;
    private int holdY;
    private int holdHeight;

    PaneTxFollow(Activity host, ScrollView scroll, LinearLayout content, Edges edges) {
        this.host = host;
        this.scroll = scroll;
        this.content = content;
        this.edges = edges;
        content.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> settle(b - t, ob - ot));
        scroll.setOnScrollChangeListener((v, x, y, ox, oy) -> moved());
        scroll.setOnTouchListener((v, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_MOVE) userMoved = true;
            return false;
        });
    }

    /** Scrolled away from the end, so a Latest button is due. */
    boolean away() {
        return away;
    }

    /** Scrolled away from the oldest message shown, so a way back to the top is due. */
    boolean down() {
        return down;
    }

    /** Only a reader who has moved the list reads older pages by reaching the top; a jump to the first message must not chase them. */
    boolean userMoved() {
        return userMoved;
    }

    /** A new session or the newest page: show the end and keep following it. */
    void followEnd() {
        pinned = true;
        userMoved = false;
        // The height may not change when the newest page replaces the same messages, so settle() would not run.
        scroll.post(() -> scroll.scrollTo(0, Math.max(0, content.getHeight() - scroll.getHeight())));
    }

    /** A return to where the reader left off: not the end, and not moved by the reader yet. */
    void unpin() {
        pinned = false;
        userMoved = false;
    }

    void scrollToTop() {
        scroll.smoothScrollTo(0, 0);
    }

    /** The first messages are loading: show them from their first line. */
    void startAtTop() {
        pinned = false;
        toTop = true;
        userMoved = false;
    }

    /** Older messages are about to land above: keep what the reader is looking at where it is, unless they are at the end. */
    void holdPlace() {
        if (pinned) return;
        hold = true;
        holdY = scroll.getScrollY();
        holdHeight = content.getHeight();
    }

    private void settle(int height, int before) {
        if (height == before) return;
        if (toTop) {
            scroll.scrollTo(0, 0);
            toTop = false;
        } else if (hold) {
            scroll.scrollTo(0, holdY + height - holdHeight);
            hold = false;
        } else if (pinned) scroll.scrollTo(0, Math.max(0, height - scroll.getHeight()));
    }

    private void moved() {
        PaneTxLogic.Ends ends = PaneTxLogic.scrollEnds(scroll.getScrollY(), content.getHeight(), scroll.getHeight(), UiKit.dp(host, 48));
        pinned = ends.atBottom;
        away = !ends.atBottom;
        down = !ends.atTop;
        edges.reached(ends);
    }
}
