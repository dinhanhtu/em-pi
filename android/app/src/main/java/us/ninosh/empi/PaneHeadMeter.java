package us.ninosh.empi;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** One quota or context meter line: a key, a bar filled to the share, and the figures (the web's .meter). */
final class PaneHeadMeter {
    static final int KEY_DP = 56;
    static final int BAR_INDENT_DP = KEY_DP + 6;

    private PaneHeadMeter() {}

    /** `fill` is the percent to colour (null: no bar, `figure` says it all); `reset` is "" or "resets in 2h 10m". */
    static View row(Context ctx, Palette p, String key, Double fill, int tone, String figure, String reset) {
        return row(ctx, p, key, fill, tone, figure, reset, false);
    }

    /** `fadeTip` dissolves the bar's colour towards its rounded end, so the end's outline does not read as a hard line. */
    static View row(Context ctx, Palette p, String key, Double fill, int tone, String figure, String reset, boolean fadeTip) {
        LinearLayout col = UiKit.column(ctx);
        LinearLayout row = UiKit.row(ctx);
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView k = UiKit.text(ctx, key, 12, p.muted, false);
        k.setMinWidth(UiKit.dp(ctx, KEY_DP));
        if (!key.isEmpty()) row.addView(k);
        if (fill != null) {
            int share = (int) Math.max(2, Math.round(fill));
            LinearLayout track = UiKit.row(ctx);
            int ground = p.theme != null ? p.theme.track : p.border;
            track.setBackground(UiKit.shape(ctx, ground, ground, 0, 999));
            View bar = new View(ctx);
            boolean themed = p.theme != null && tone != PaneHeadFormat.BAD && tone != PaneHeadFormat.WARN;
            int tint = tone == PaneHeadFormat.BAD ? p.bad : tone == PaneHeadFormat.WARN ? p.warn : p.ok;
            int from = themed ? p.theme.ctxStart : tint;
            int to = themed ? p.theme.ctxEnd : tint;
            if (fadeTip) {
                android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(
                    android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT, new int[] {from, to, (to & 0x00FFFFFF) | 0x33000000});
                g.setCornerRadius(UiKit.dp(ctx, 999));
                bar.setBackground(g);
            } else if (themed) {
                // a healthy bar takes the theme's own gradient
                android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(
                    android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT, new int[] {from, to});
                g.setCornerRadius(UiKit.dp(ctx, 999));
                bar.setBackground(g);
            } else {
                bar.setBackground(UiKit.shape(ctx, tint, 0, 0, 999));
            }
            track.addView(bar, new LinearLayout.LayoutParams(0, UiKit.dp(ctx, 8), share));
            track.addView(new View(ctx), new LinearLayout.LayoutParams(0, UiKit.dp(ctx, 8), Math.max(0, 100 - share)));
            row.addView(track, UiKit.lp(0, UiKit.dp(ctx, 8), UiKit.dp(ctx, 6), 0, UiKit.dp(ctx, 6), 0));
            ((LinearLayout.LayoutParams) track.getLayoutParams()).weight = 1f;
        }
        row.addView(UiKit.text(ctx, figure, 12, p.text, true));
        col.addView(row);
        if (!reset.isEmpty()) {
            TextView detail = UiKit.text(ctx, reset, 11, p.muted, false);
            int indent = !key.isEmpty() && fill != null ? UiKit.dp(ctx, BAR_INDENT_DP) : 0;
            detail.setPadding(indent, UiKit.dp(ctx, 2), 0, 0);
            col.addView(detail);
        }
        col.setPadding(0, UiKit.dp(ctx, 3), 0, UiKit.dp(ctx, 3));
        return col;
    }
}
