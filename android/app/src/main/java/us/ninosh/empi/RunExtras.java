package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;

/** What can be read for one run beyond its step lines: the output its steps printed, and the agent sessions they started. */
final class RunExtras {
    private RunExtras() {}

    static void add(Activity host, Palette p, LinearLayout b, String routine, String runKey, RoutineGo go, Runnable redraw) {
        RoutineOutputsFold.add(host, p, b, routine, runKey, redraw);
        RoutineSessionsFold.add(host, p, b, routine, runKey, go, redraw);
    }
}
