package us.ninosh.empi;

import android.graphics.Rect;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;

/**
 * Keeps a bottom sheet's dialog clear of the system bars and the keyboard. A dialog window does not shrink for the keyboard by itself
 * once the app draws edge to edge, so the sheet's root is padded by what the bars and the keyboard cover.
 */
final class SheetInsets {
    private SheetInsets() {}

    /** How far the keyboard covers the sheet: what the visible frame leaves out below it, unless that is only a navigation bar. */
    static int keyboardPx(int rootBottom, int frameBottom, int screenHeight) {
        int covered = rootBottom - frameBottom;
        return covered > screenHeight / 5 ? covered : 0;
    }

    static void fit(Window w, View root) {
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false);
        int[] bars = new int[4]; // left, top, right, bottom
        int[] keyboard = {0};
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets in = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                bars[0] = in.left;
                bars[1] = in.top;
                bars[2] = in.right;
                bars[3] = in.bottom;
            } else {
                bars[0] = insets.getSystemWindowInsetLeft();
                bars[1] = insets.getSystemWindowInsetTop();
                bars[2] = insets.getSystemWindowInsetRight();
                bars[3] = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(bars[0], bars[1], bars[2], Math.max(bars[3], keyboard[0]));
            return insets;
        });
        // Some ROMs never put the keyboard in the window insets (see MainActivity.fitKeyboard); the visible frame always shrinks.
        root.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
            Rect frame = new Rect();
            root.getWindowVisibleDisplayFrame(frame);
            int[] at = new int[2];
            root.getLocationOnScreen(at);
            int px = keyboardPx(at[1] + root.getHeight(), frame.bottom, root.getResources().getDisplayMetrics().heightPixels);
            if (px == keyboard[0]) return;
            keyboard[0] = px;
            root.setPadding(bars[0], bars[1], bars[2], Math.max(bars[3], px));
        });
    }
}
