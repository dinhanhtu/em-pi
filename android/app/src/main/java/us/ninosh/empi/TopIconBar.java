package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.content.Context;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The web dashboard's header as one row of round glass buttons with line icons (App.tsx): pinned messages, Gemini notes
 * (an amber count of those waiting), Monitor, This PC, Devices, snooze (a count of held alerts not yet seen), alerts, look and theme, and a last one for what
 * has no button of its own. The ten share the width equally and the circles shrink to fit, so none is cut off or needs a
 * swipe to reach.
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

    private static final int DISC_DP = 38;
    private static final int GAP_DP = 3;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final LinearLayout row;

    /** `gemini` notes wait for Chat Gemini; `inbox` is the count the "more" button carries; `held` alerts were held by a snooze and not yet seen. */
    TopIconBar(Activity host, Palette p, Actions a, int gemini, int inbox, int held) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        add(R.drawable.ic_nav_pin, "Pinned messages", 0, v -> a.pins());
        add(R.drawable.ic_nav_gemini, gemini > 0 ? "Gemini notes, " + gemini + " waiting" : "Gemini notes", gemini, v -> a.gemini());
        add(R.drawable.ic_nav_gauge, "Monitor", 0, v -> a.monitor());
        add(R.drawable.ic_nav_pc, "This PC", 0, v -> a.pc());
        add(R.drawable.ic_nav_devices, "Devices and pairing", 0, v -> a.devices());
        add(R.drawable.ic_nav_moon, held > 0 ? "Snooze all alerts, " + held + " held alert" + (held == 1 ? "" : "s") + " not seen" : "Snooze all alerts", held, a::snooze);
        add(R.drawable.ic_nav_bell, "Recent alerts", 0, v -> a.alerts());
        add(R.drawable.ic_nav_palette, "Look", 0, v -> a.look());
        add(R.drawable.ic_nav_sun, "Aurora Glass on or off", 0, v -> a.theme());
        add(R.drawable.ic_nav_more, inbox > 0 ? "Inbox, Dashboard and more, " + inbox + " in the Inbox" : "Inbox, Dashboard and more", inbox, a::more);
        view = row;
    }

    /** The circle's side: as wide as the cell allows less a gap, never more than `max`. */
    static int discSize(int cell, int max, int gap) {
        return Math.max(0, Math.min(max, cell - gap));
    }

    /** A round button's frame, always square: its width is what the cell gives, up to the full size. */
    private static final class Disc extends FrameLayout {
        private final int max;
        private final int gap;

        Disc(Context ctx, int max, int gap) {
            super(ctx);
            this.max = max;
            this.gap = gap;
        }

        @Override
        protected void onMeasure(int widthSpec, int heightSpec) {
            int size = discSize(MeasureSpec.getSize(widthSpec), max, gap);
            super.onMeasure(MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY));
        }
    }

    private void add(int icon, String description, int badge, View.OnClickListener onClick) {
        FrameLayout cell = new FrameLayout(host);
        cell.setContentDescription(description);
        cell.setClickable(true);
        cell.setOnClickListener(onClick);
        // a hairline ring on glass; the 44dp cell is the touch target around the 38dp circle
        int ring = p.dark ? 0x55FFFFFF : p.border;
        ImageView circle = NavGlyph.icon(host, icon, p.text, 20);
        FrameLayout disc = new Disc(host, UiKit.dp(host, DISC_DP), UiKit.dp(host, GAP_DP));
        disc.setBackground(UiKit.ripple(host, p, UiKit.shape(host, p.surface, ring, 1, 999), false, 999));
        disc.addView(circle);
        cell.addView(disc, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        TextView count = NavGlyph.badge(host, Gravity.TOP | Gravity.END);
        ((FrameLayout.LayoutParams) count.getLayoutParams()).setMargins(0, UiKit.dp(host, 1), UiKit.dp(host, 1), 0);
        NavGlyph.count(count, badge);
        cell.addView(count);
        row.addView(cell, new LinearLayout.LayoutParams(0, UiKit.dp(host, 44), 1f));
    }
}
