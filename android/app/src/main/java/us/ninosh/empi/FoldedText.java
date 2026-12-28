package us.ninosh.empi;

import android.content.Context;
import android.text.Layout;
import android.text.TextUtils;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Text cut after a few lines, with Show all under it when something was cut and Show less once opened. */
final class FoldedText extends LinearLayout {
    private final TextView text;
    private final TextView toggle;
    private final int lines;
    private boolean open;

    FoldedText(Context ctx, Palette p, float sp, int lines) {
        super(ctx);
        setOrientation(VERTICAL);
        this.lines = lines;
        text = UiKit.text(ctx, "", sp, p.text, false);
        addView(text);
        toggle = UiKit.text(ctx, "", 13, p.accentText, true);
        toggle.setMinHeight(UiKit.dp(ctx, 44));
        toggle.setGravity(Gravity.CENTER_VERTICAL);
        toggle.setVisibility(GONE);
        toggle.setOnClickListener(v -> {
            open = !open;
            clamp();
            toggle.setText(open ? "Show less" : "Show all");
        });
        addView(toggle);
        clamp();
        // Whether anything was cut is known only once the text is laid out at the card's width.
        text.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            Layout layout = text.getLayout();
            if (layout == null || layout.getLineCount() == 0) return;
            boolean cut = layout.getEllipsisCount(layout.getLineCount() - 1) > 0;
            if (!open) toggle.setText("Show all");
            int want = open || cut ? VISIBLE : GONE;
            if (toggle.getVisibility() != want) toggle.setVisibility(want);
        });
    }

    void setText(CharSequence s) {
        text.setText(s);
    }

    private void clamp() {
        text.setMaxLines(open ? Integer.MAX_VALUE : lines);
        text.setEllipsize(open ? null : TextUtils.TruncateAt.END);
    }
}
