package us.ninosh.empi;

import android.view.View;

/** One self-contained part of a pane card (usage line, reply, queue, ...). PaneCard keeps one instance per pane and feeds it every refresh. */
interface PaneSection {
    View view();

    /** Called on every list refresh with the pane's latest data, also when nothing changed; `now` is epoch millis. */
    void update(PaneInfo pane, long now);
}
