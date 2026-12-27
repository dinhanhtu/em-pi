package us.ninosh.empi;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;

/** Children laid left to right and wrapped to the next line when the row is full: the card's action buttons, which the web wraps with CSS. */
final class PaneHeadFlow extends ViewGroup {
    private final int gap;

    PaneHeadFlow(Context ctx, int gapDp) {
        super(ctx);
        gap = UiKit.dp(ctx, gapDp);
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int width = MeasureSpec.getSize(widthSpec);
        int x = 0;
        int y = 0;
        int rowHeight = 0;
        for (int i = 0; i < getChildCount(); i++) {
            View c = getChildAt(i);
            if (c.getVisibility() == GONE) continue;
            c.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.AT_MOST), MeasureSpec.UNSPECIFIED);
            if (x > 0 && x + c.getMeasuredWidth() > width) {
                x = 0;
                y += rowHeight + gap;
                rowHeight = 0;
            }
            x += c.getMeasuredWidth() + gap;
            rowHeight = Math.max(rowHeight, c.getMeasuredHeight());
        }
        setMeasuredDimension(width, y + rowHeight);
    }

    @Override
    protected void onLayout(boolean changed, int l, int t, int r, int b) {
        int width = r - l;
        int x = 0;
        int y = 0;
        int rowHeight = 0;
        for (int i = 0; i < getChildCount(); i++) {
            View c = getChildAt(i);
            if (c.getVisibility() == GONE) continue;
            if (x > 0 && x + c.getMeasuredWidth() > width) {
                x = 0;
                y += rowHeight + gap;
                rowHeight = 0;
            }
            c.layout(x, y, x + c.getMeasuredWidth(), y + c.getMeasuredHeight());
            x += c.getMeasuredWidth() + gap;
            rowHeight = Math.max(rowHeight, c.getMeasuredHeight());
        }
    }
}
