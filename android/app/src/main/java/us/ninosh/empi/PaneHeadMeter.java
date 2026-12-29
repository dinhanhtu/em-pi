package us.ninosh.empi;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** One quota or context meter line: a key, a bar filled to the share, and the figures (the web's .meter). */
final class PaneHeadMeter {
    private PaneHeadMeter() {}

    /** `fill` is the percent to colour (null: no bar, `figure` says it all); `reset` is "" or "resets in 2h 10m". */
    static View row(Context ctx, Palette p, String key, Double fill, int tone, String figure, String reset) {
        LinearLayout row = UiKit.row(ctx);
        TextView k = UiKit.text(ctx, key, 12, p.muted, false);
        k.setMinWidth(UiKit.dp(ctx, 56));
        if (!key.isEmpty()) row.addView(k);
        if (fill != null) {
            int share = (int) Math.max(2, Math.round(fill));
            LinearLayout track = UiKit.row(ctx);
            int ground = p.theme != null ? p.theme.track : p.border;
            track.setBackground(UiKit.shape(ctx, ground, ground, 0, 999));
            View bar = new View(ctx);
            if (p.theme != null && tone != PaneHeadFormat.BAD && tone != PaneHeadFormat.WARN) {
                // a healthy bar takes the theme's own gradient
                android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(
                    android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT, new int[] {p.theme.ctxStart, p.theme.ctxEnd});
                g.setCornerRadius(UiKit.dp(ctx, 999));
                bar.setBackground(g);
            } else {
                bar.setBackground(UiKit.shape(ctx, tone == PaneHeadFormat.BAD ? p.bad : tone == PaneHeadFormat.WARN ? p.warn : p.ok, 0, 0, 999));
            }
            track.addView(bar, new LinearLayout.LayoutParams(0, UiKit.dp(ctx, 8), share));
            track.addView(new View(ctx), new LinearLayout.LayoutParams(0, UiKit.dp(ctx, 8), Math.max(0, 100 - share)));
            row.addView(track, UiKit.lp(0, UiKit.dp(ctx, 8), UiKit.dp(ctx, 6), 0, UiKit.dp(ctx, 6), 0));
            ((LinearLayout.LayoutParams) track.getLayoutParams()).weight = 1f;
        }
        row.addView(UiKit.text(ctx, figure, 12, p.text, true));
        if (!reset.isEmpty()) row.addView(UiKit.text(ctx, "  " + reset, 12, p.muted, false));
        row.setPadding(0, UiKit.dp(ctx, 3), 0, UiKit.dp(ctx, 3));
        return row;
    }
}
