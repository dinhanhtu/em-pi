package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;

/** The steward's status chip as a button that shows or hides its details (web `steward-chip`), at least 44dp tall. */
final class PaneStewChip {
    private final Activity host;
    private final LinearLayout box;

    PaneStewChip(Activity host, Runnable tapped) {
        this.host = host;
        box = UiKit.row(host);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setMinimumHeight(UiKit.dp(host, 44));
        box.setOnClickListener(v -> tapped.run());
    }

    View view() {
        return box;
    }

    void show(Palette p, String status, boolean open) {
        box.removeAllViews();
        View chip = PaneStewUi.statusChip(host, p, status);
        chip.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        box.addView(chip);
        box.setContentDescription("Status: " + status + ". " + (open ? "Hide" : "Show") + " the details");
    }
}
