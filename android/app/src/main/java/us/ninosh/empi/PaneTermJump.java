package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;

/** The floating Top and Latest buttons over the terminal text, each shown only when there is somewhere to go. */
final class PaneTermJump {
    private final Activity host;
    private final FrameLayout over;
    private final Runnable toTop;
    private final Runnable toEnd;
    private Button top;
    private Button latest;
    private boolean atTop = true;
    private boolean atBottom = true;

    PaneTermJump(Activity host, Palette p, FrameLayout over, Runnable toTop, Runnable toEnd) {
        this.host = host;
        this.over = over;
        this.toTop = toTop;
        this.toEnd = toEnd;
        relook(p);
    }

    void relook(Palette p) {
        if (top != null) over.removeView(top);
        if (latest != null) over.removeView(latest);
        top = floating(p, "Top", Gravity.TOP | Gravity.END, toTop);
        latest = floating(p, "Latest", Gravity.BOTTOM | Gravity.END, toEnd);
        update(atTop, atBottom);
    }

    void update(boolean atTop, boolean atBottom) {
        this.atTop = atTop;
        this.atBottom = atBottom;
        top.setVisibility(atTop ? View.GONE : View.VISIBLE);
        latest.setVisibility(atBottom ? View.GONE : View.VISIBLE);
        stepAside(top);
        stepAside(latest);
    }

    /** Moves out of the steward bubble's column when it has been dragged to the bottom-right. */
    private void stepAside(Button b) {
        FrameLayout.LayoutParams l = (FrameLayout.LayoutParams) b.getLayoutParams();
        int right = StewardBubble.clearRight(host, 14);
        if (l.rightMargin == right) return;
        l.rightMargin = right;
        b.setLayoutParams(l);
    }

    private Button floating(Palette p, String label, int gravity, Runnable go) {
        Button b = UiKit.button(host, p, label, UiKit.PRIMARY, v -> go.run());
        b.setElevation(UiKit.dp(host, 6));
        FrameLayout.LayoutParams l = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, gravity);
        l.setMargins(0, UiKit.dp(host, 12), UiKit.dp(host, 14), UiKit.dp(host, 12));
        over.addView(b, l);
        return b;
    }
}
