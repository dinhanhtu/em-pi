package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;

import java.util.function.BooleanSupplier;

/** The steward's two switches behind one shut button (web StewardSwitches): say updates aloud, write a report when a run ends. */
final class PaneStewSwitches {
    private final Activity host;
    private final Palette p;
    private final BooleanSupplier speaks;
    private final PaneHeadFlow flow;
    private boolean open;

    /** `speaks` is asked on every draw: a voice can come up after the page opens. */
    PaneStewSwitches(Activity host, Palette p, BooleanSupplier speaks) {
        this.host = host;
        this.p = p;
        this.speaks = speaks;
        flow = new PaneHeadFlow(host, 8);
        draw();
    }

    View view() {
        return flow;
    }

    void refresh() {
        draw();
    }

    private void draw() {
        flow.removeAllViews();
        boolean voice = PaneListPrefs.flag(host, PaneListPrefs.STEWARD_VOICE, true);
        boolean auto = PaneListPrefs.flag(host, PaneListPrefs.STEWARD_AUTO, false);
        if (!open) {
            Button b = PaneStewUi.toggle(host, p, "Reports \u25be", auto || (speaks.getAsBoolean() && voice), v -> {
                open = true;
                draw();
            });
            b.setContentDescription("Reports. Tap to change");
            flow.addView(b);
            return;
        }
        if (speaks.getAsBoolean()) flow.addView(PaneStewUi.toggle(host, p, "Speak updates", voice, v -> flip(PaneListPrefs.STEWARD_VOICE, !voice)));
        flow.addView(PaneStewUi.toggle(host, p, "Report when a run ends", auto, v -> flip(PaneListPrefs.STEWARD_AUTO, !auto)));
    }

    private void flip(String key, boolean on) {
        PaneListPrefs.setFlag(host, key, on);
        open = false;
        draw();
    }
}
