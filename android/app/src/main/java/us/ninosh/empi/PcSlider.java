package us.ninosh.empi;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;

/** One level on the PC (volume or brightness): a label, a slider sent on release like the web's `change`, and an optional Mute button. */
final class PcSlider {
    /** A poll answers a moment before the PC has applied a release; without this wait it would drag the thumb back. */
    private static final long SETTLE_MS = 2500;

    interface Change {
        void set(int pct);
    }

    private final LinearLayout row;
    private final SeekBar bar;
    private final TextView value;
    private final Button mute;
    private boolean touching;
    private long settleUntil;

    PcSlider(Activity host, Palette p, String label, Change change, Runnable toggleMute) {
        row = UiKit.row(host);
        // A fixed 72dp column broke "Brightness" onto two lines at larger font sizes; the width is a minimum so Output and Input still line up.
        TextView name = UiKit.text(host, label, 14, p.text, false);
        name.setMinWidth(UiKit.dp(host, 72));
        name.setSingleLine(true);
        row.addView(name, UiKit.lp(-2, -2, 0, 0, 0, 0));
        bar = new SeekBar(host);
        bar.setMax(100);
        bar.setProgressTintList(ColorStateList.valueOf(p.accent));
        bar.setThumbTintList(ColorStateList.valueOf(p.accent));
        bar.setContentDescription(label);
        bar.setMinimumHeight(UiKit.dp(host, 44));
        row.addView(bar, new LinearLayout.LayoutParams(0, UiKit.dp(host, 44), 1f));
        value = UiKit.text(host, "", 13, p.muted, false);
        value.setMinWidth(UiKit.dp(host, 44));
        value.setGravity(android.view.Gravity.END);
        row.addView(value);
        if (toggleMute == null) {
            mute = null;
        } else {
            mute = UiKit.button(host, p, "Mute", UiKit.PLAIN, v -> toggleMute.run());
            row.addView(mute, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        }
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar s, int progress, boolean fromUser) {
                if (fromUser) value.setText(progress + "%");
            }

            @Override
            public void onStartTrackingTouch(SeekBar s) {
                touching = true;
            }

            @Override
            public void onStopTrackingTouch(SeekBar s) {
                touching = false;
                settleUntil = System.currentTimeMillis() + SETTLE_MS;
                change.set(s.getProgress());
            }
        });
    }

    View view() {
        return row;
    }

    /** What a poll read; the thumb stays under the finger and for a moment after it lets go. */
    void show(int pct, boolean muted) {
        if (mute != null) mute.setText(muted ? "Unmute" : "Mute");
        if (touching || System.currentTimeMillis() < settleUntil) return;
        bar.setProgress(Math.max(0, Math.min(100, pct)));
        value.setText(muted ? "muted" : pct + "%");
    }
}
