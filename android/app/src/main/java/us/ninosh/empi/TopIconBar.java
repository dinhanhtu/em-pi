package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The web dashboard's header as one row of round glass buttons with line icons (App.tsx): pinned messages, Gemini notes
 * (an amber count of those waiting), Monitor, This PC, Devices, snooze, alerts, look and theme, and a last one for what
 * has no button of its own. The row scrolls sideways on a screen too narrow for ten.
 */
final class TopIconBar {
    interface Actions {
        void pins();

        void gemini();

        void monitor();

        void pc();

        void devices();

        void snooze(View anchor);

        void alerts();

        void look();

        void theme();

        void more(View anchor);
    }

    final HorizontalScrollView view;
    private final Activity host;
    private final Palette p;
    private final LinearLayout row;

    /** `gemini` notes wait for Chat Gemini; `inbox` is the count the "more" button carries. */
    TopIconBar(Activity host, Palette p, Actions a, int gemini, int inbox) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        add(R.drawable.ic_nav_pin, "Pinned messages", 0, v -> a.pins());
        add(R.drawable.ic_nav_gemini, gemini > 0 ? "Gemini notes, " + gemini + " waiting" : "Gemini notes", gemini, v -> a.gemini());
        add(R.drawable.ic_nav_gauge, "Monitor", 0, v -> a.monitor());
        add(R.drawable.ic_nav_pc, "This PC", 0, v -> a.pc());
        add(R.drawable.ic_nav_devices, "Devices and pairing", 0, v -> a.devices());
        add(R.drawable.ic_nav_moon, "Snooze all alerts", 0, a::snooze);
        add(R.drawable.ic_nav_bell, "Recent alerts", 0, v -> a.alerts());
        add(R.drawable.ic_nav_palette, "Look", 0, v -> a.look());
        add(R.drawable.ic_nav_sun, "Aurora Glass on or off", 0, v -> a.theme());
        add(R.drawable.ic_nav_more, inbox > 0 ? "Inbox, Dashboard and more, " + inbox + " in the Inbox" : "Inbox, Dashboard and more", inbox, a::more);
        view = new HorizontalScrollView(host);
        view.setHorizontalScrollBarEnabled(false);
        view.setFillViewport(true);
        view.addView(row, new FrameLayout.LayoutParams(-1, -2));
    }

    private void add(int icon, String description, int badge, View.OnClickListener onClick) {
        FrameLayout cell = new FrameLayout(host);
        cell.setMinimumWidth(UiKit.dp(host, 40));
        cell.setContentDescription(description);
        cell.setClickable(true);
        cell.setOnClickListener(onClick);
        // a hairline ring on glass; the 44dp cell is the touch target around the 38dp circle
        int ring = p.dark ? 0x55FFFFFF : p.border;
        ImageView circle = NavGlyph.icon(host, icon, p.text, 20);
        FrameLayout disc = new FrameLayout(host);
        disc.setBackground(UiKit.ripple(host, p, UiKit.shape(host, p.surface, ring, 1, 999), false, 999));
        disc.addView(circle);
        cell.addView(disc, new FrameLayout.LayoutParams(UiKit.dp(host, 38), UiKit.dp(host, 38), Gravity.CENTER));
        TextView count = NavGlyph.badge(host, Gravity.TOP | Gravity.END);
        ((FrameLayout.LayoutParams) count.getLayoutParams()).setMargins(0, UiKit.dp(host, 1), UiKit.dp(host, 1), 0);
        NavGlyph.count(count, badge);
        cell.addView(count);
        row.addView(cell, new LinearLayout.LayoutParams(-2, UiKit.dp(host, 44), 1f));
    }
}
