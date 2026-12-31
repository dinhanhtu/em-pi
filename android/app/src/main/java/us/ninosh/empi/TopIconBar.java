package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.content.Context;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.function.Consumer;

/**
 * The web dashboard's header as one row of round glass buttons with line icons (App.tsx): pinned messages, the Inbox
 * (a count of what waits for you), Monitor, alerts (a count of held ones not yet seen; a long press snoozes), look, and a
 * last one for what has no button of its own (Gemini notes carry their waiting count there). This PC is in the "more" menu and under the bottom strip's bars, Devices in the "more" menu; snooze lives
 * on the bell and the light/dark switch inside the look picker. The six share the width equally with room to breathe, and
 * the circles still shrink to fit a narrow screen, so none is cut off or needs a swipe to reach.
 */
final class TopIconBar {
    interface Actions {
        void pins();

        void inbox();

        void monitor();

        void alerts();

        /** A long press on the bell: the snooze menu, anchored to the button. */
        void snooze(View anchor);

        void look();

        void more(View anchor);
    }

    private static final int DISC_DP = 40;
    private static final int GAP_DP = 3;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final LinearLayout row;

    /** `inbox` is what waits in the Inbox; `gemini` notes wait for Chat Gemini, a count the "more" button carries; `held` alerts were held by a snooze and not yet seen, so the bell carries that count. */
    TopIconBar(Activity host, Palette p, Actions a, int inbox, int gemini, int held) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        add(R.drawable.ic_nav_pin, "Pinned messages", 0, v -> a.pins(), null);
        add(R.drawable.ic_nav_gemini, inbox > 0 ? "Inbox, " + inbox + " waiting" : "Inbox", inbox, v -> a.inbox(), null);
        add(R.drawable.ic_nav_gauge, "Monitor", 0, v -> a.monitor(), null);
        add(R.drawable.ic_nav_bell, held > 0 ? "Recent alerts, " + held + " held alert" + (held == 1 ? "" : "s") + " not seen. Long press to snooze" : "Recent alerts. Long press to snooze", held, v -> a.alerts(), a::snooze);
        add(R.drawable.ic_nav_palette, "Look, mode and theme", 0, v -> a.look(), null);
        add(R.drawable.ic_nav_more, gemini > 0 ? "Gemini notes, Devices, Dashboard and more, " + gemini + " Gemini notes waiting" : "Gemini notes, Devices, Dashboard and more", gemini, a::more, null);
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

    private void add(int icon, String description, int badge, View.OnClickListener onClick, Consumer<View> onLongPress) {
        FrameLayout cell = new FrameLayout(host);
        cell.setContentDescription(description);
        cell.setClickable(true);
        cell.setOnClickListener(onClick);
        if (onLongPress != null) {
            cell.setOnLongClickListener(v -> {
                onLongPress.accept(v);
                return true;
            });
        }
        // a hairline ring on glass; the 44dp cell is the touch target around the 40dp circle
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
