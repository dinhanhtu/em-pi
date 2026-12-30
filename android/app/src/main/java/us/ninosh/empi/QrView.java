package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;

/** A QR code drawn black on white whatever the look: scanners want that contrast, with a quiet zone of two modules. */
final class QrView extends View {
    private static final int QUIET = 2;
    private static final float MAX_DP = 280;

    private final QrCode code;
    private final Paint paint = new Paint();

    QrView(Context ctx, QrCode code) {
        super(ctx);
        this.code = code;
        paint.setAntiAlias(false);
        setContentDescription("QR code that pairs a device with this dashboard");
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int wide = MeasureSpec.getSize(widthSpec);
        int side = Math.min(wide == 0 ? Integer.MAX_VALUE : wide, UiKit.dp(getContext(), MAX_DP));
        setMeasuredDimension(side, side);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        int cells = code.size + 2 * QUIET;
        float cell = getWidth() / (float) cells;
        paint.setColor(Color.WHITE);
        canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
        paint.setColor(Color.BLACK);
        for (int y = 0; y < code.size; y++) {
            for (int x = 0; x < code.size; x++) {
                if (!code.dark(x, y)) continue;
                // edges are rounded outwards so neighbouring modules never leave a hairline gap
                canvas.drawRect((float) Math.floor((x + QUIET) * cell), (float) Math.floor((y + QUIET) * cell),
                    (float) Math.ceil((x + QUIET + 1) * cell), (float) Math.ceil((y + QUIET + 1) * cell), paint);
            }
        }
    }
}
