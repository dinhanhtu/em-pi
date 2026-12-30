package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * "Pair a device" on Devices (web PairQr.tsx): one tap makes a one-time code and shows it as a QR for another device to
 * scan, with a countdown, Copy link and New code. The code is never the access token. While it lives the screen is told
 * every few seconds to look at the list again, so the device that pairs shows up.
 */
final class DevicesPair {
    private static final long TICK_MS = 1000;
    private static final int LOOK_EVERY = 3;

    private final Activity host;
    private final Runnable onPaired;
    private final LinearLayout root;
    private Palette p;
    private DevicesLogic.Pairing code;
    private long until;
    private boolean busy;
    private String error;
    private int ticks;
    private TextView left;
    private final Runnable tick = this::tick;

    DevicesPair(Activity host, Palette p, Runnable onPaired) {
        this.host = host;
        this.p = p;
        this.onPaired = onPaired;
        root = UiKit.column(host);
        build();
    }

    View view() {
        return root;
    }

    void relook(Palette next) {
        p = next;
        build();
    }

    private boolean live() {
        return code != null && until > System.currentTimeMillis();
    }

    private void build() {
        root.removeCallbacks(tick);
        root.removeAllViews();
        left = null;
        if (error != null) root.addView(UiKit.text(host, error, 13, p.bad, false), UiKit.wide(host, 0));
        if (code == null) {
            Button make = UiKit.button(host, p, "Pair a device", UiKit.PLAIN, v -> make());
            make.setEnabled(!busy);
            make.setContentDescription("Show a QR code that signs another device in with a device of its own");
            root.addView(make, UiKit.wide(host, 6));
            return;
        }
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.glow(host, p, p.blue, 0.10f, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad, pad, pad);
        card.addView(UiKit.text(host, "Pair a device", 14, p.text, true));
        if (live()) {
            card.addView(new QrView(host, QrCode.of(code.url)), UiKit.wide(host, 8));
            left = UiKit.text(host, "", 12, p.muted, false);
            card.addView(left, UiKit.wide(host, 6));
            LinearLayout actions = UiKit.row(host);
            actions.addView(PaneReplyCopy.button(host, p, "Copy link", () -> code.url));
            Button again = UiKit.button(host, p, "New code", UiKit.PLAIN, v -> make());
            again.setEnabled(!busy);
            actions.addView(again, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
            card.addView(actions, UiKit.wide(host, 8));
            updateLeft();
            root.postDelayed(tick, TICK_MS);
        } else {
            card.addView(UiKit.text(host, "That code has expired.", 12, p.muted, false), UiKit.wide(host, 6));
            Button again = UiKit.button(host, p, "Make a new code", UiKit.PRIMARY, v -> make());
            again.setEnabled(!busy);
            card.addView(again, UiKit.wide(host, 8));
        }
        root.addView(card, UiKit.wide(host, 6));
    }

    private void updateLeft() {
        long seconds = (until - System.currentTimeMillis() + 999) / 1000;
        left.setText("Scan it with the em-pi app or a phone camera. One use; expires in " + DevicesLogic.countdown(seconds) + ".");
    }

    private void tick() {
        if (!live()) {
            build();
            return;
        }
        updateLeft();
        if (++ticks % LOOK_EVERY == 0) onPaired.run();
        root.postDelayed(tick, TICK_MS);
    }

    private void make() {
        busy = true;
        error = null;
        build();
        Bg.run(host, () -> DevicesLogic.parsePairing(NativeApi.post(host, "/api/pair", "{}")), (got, e) -> {
            busy = false;
            if (got != null) {
                code = got;
                until = System.currentTimeMillis() + got.expiresIn * 1000;
                ticks = 0;
            } else {
                error = e.getMessage();
            }
            build();
        });
    }
}
