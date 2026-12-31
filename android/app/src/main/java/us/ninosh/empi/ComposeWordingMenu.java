package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.PopupWindow;

/**
 * The wording button's popover (web WordingButton): the nine rewrite tones in two columns on dark glass, and Check under them.
 * A tap on a tone reports its name as the server knows it (web wordingTones.ts TONES); the popover closes on any choice.
 */
final class ComposeWordingMenu {
    interface Pick {
        /** `tone` is one of {@link #TONES}. */
        void reword(String tone);

        void check();

        void toEnglish();
    }

    /** The tones `wording --tone` knows, in the web menu's order. */
    static final String[] TONES = {"neutral", "professional", "simple", "casual", "formal", "meeting", "concise", "friendly", "academic"};

    private final Activity host;
    private final Palette p;
    private final Pick pick;

    ComposeWordingMenu(Activity host, Palette p, Pick pick) {
        this.host = host;
        this.p = p;
        this.pick = pick;
    }

    /** The label a tone has in the menu: "professional" is "Professional". */
    static String label(String tone) {
        return Character.toUpperCase(tone.charAt(0)) + tone.substring(1);
    }

    /** Opens the popover above `anchor`, its right edge on the anchor's. */
    void show(View anchor) {
        GridLayout grid = new GridLayout(host);
        grid.setColumnCount(2);
        int pad = UiKit.dp(host, 8);
        grid.setPadding(pad, pad, pad, pad);
        grid.setBackground(UiKit.shape(host, p.sheet, p.border, 1, 20));
        PopupWindow[] popup = new PopupWindow[1];
        for (String tone : TONES) add(grid, label(tone), v -> {
            popup[0].dismiss();
            pick.reword(tone);
        });
        add(grid, "To English", v -> {
            popup[0].dismiss();
            pick.toEnglish();
        });
        add(grid, "Check", v -> {
            popup[0].dismiss();
            pick.check();
        });
        grid.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        popup[0] = new PopupWindow(grid, grid.getMeasuredWidth(), grid.getMeasuredHeight(), true);
        popup[0].setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        popup[0].setOutsideTouchable(true);
        popup[0].setElevation(UiKit.dp(host, 8));
        popup[0].showAsDropDown(anchor, anchor.getWidth() - grid.getMeasuredWidth(), -(anchor.getHeight() + grid.getMeasuredHeight()));
    }

    private void add(GridLayout grid, String label, View.OnClickListener onClick) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, onClick);
        GridLayout.LayoutParams lp = new GridLayout.LayoutParams(GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
        lp.width = UiKit.dp(host, 124);
        int m = UiKit.dp(host, 3);
        lp.setMargins(m, m, m, m);
        grid.addView(b, lp);
    }
}
