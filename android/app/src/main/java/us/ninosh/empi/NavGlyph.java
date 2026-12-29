package us.ninosh.empi;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.TextView;

/** The line icons and amber count badges of the top icon bar and the bottom dock. */
final class NavGlyph {
    private NavGlyph() {}

    /** A one-colour line icon from a vector drawable, `sizeDp` square. */
    static ImageView icon(Context ctx, int res, int color, int sizeDp) {
        ImageView v = new ImageView(ctx);
        v.setImageResource(res);
        v.setColorFilter(color);
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        v.setLayoutParams(new android.widget.FrameLayout.LayoutParams(UiKit.dp(ctx, sizeDp), UiKit.dp(ctx, sizeDp), Gravity.CENTER));
        return v;
    }

    /** A 40dp tap target around a line icon, for a row inside a strip. */
    static ImageView button(Context ctx, int res, int color, View.OnClickListener onClick) {
        ImageView v = new ImageView(ctx);
        v.setImageResource(res);
        v.setColorFilter(color);
        int pad = UiKit.dp(ctx, 10);
        v.setPadding(pad, pad, pad, pad);
        v.setOnClickListener(onClick);
        v.setLayoutParams(new android.widget.LinearLayout.LayoutParams(UiKit.dp(ctx, 40), UiKit.dp(ctx, 40)));
        return v;
    }

    /** A small amber disc for a count; hidden until {@link #count} gives it a number. */
    static TextView badge(Context ctx, int gravity) {
        TextView b = UiKit.text(ctx, "", 10, 0xFF1B1300, true);
        b.setGravity(Gravity.CENTER);
        b.setIncludeFontPadding(false);
        b.setMinWidth(UiKit.dp(ctx, 16));
        b.setMinHeight(UiKit.dp(ctx, 16));
        b.setPadding(UiKit.dp(ctx, 4), 0, UiKit.dp(ctx, 4), 0);
        b.setBackground(UiKit.shape(ctx, 0xFFFFC94D, 0xFFFFC94D, 0, 999));
        android.widget.FrameLayout.LayoutParams lp = new android.widget.FrameLayout.LayoutParams(-2, -2, gravity);
        b.setLayoutParams(lp);
        b.setVisibility(View.GONE);
        return b;
    }

    /** What the badge says for `n` waiting: nothing for none, "9+" past nine. */
    static String countText(int n) {
        return n <= 0 ? "" : n > 9 ? "9+" : String.valueOf(n);
    }

    static void count(TextView badge, int n) {
        badge.setText(countText(n));
        badge.setVisibility(n > 0 ? View.VISIBLE : View.GONE);
    }
}
