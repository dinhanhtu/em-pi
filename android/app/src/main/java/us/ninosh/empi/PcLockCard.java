package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.TextView;

/** The PC's screen lock: its state, Lock now and Unlock, and the two proximity switches (web panel "Lock" card). Pairing and the grace time stay on the dashboard. */
final class PcLockCard {
    private final Activity host;
    private final Palette p;
    private final TextView status;
    private final Button enable;
    private final Button auto;
    private PcLogic.Lock lock;

    PcLockCard(Activity host, Palette p, Card card, PcScreen.Write write, Runnable openWeb) {
        this.host = host;
        this.p = p;
        card.body.addView(UiKit.text(host, "Lock", 16, p.text, true));
        status = UiKit.text(host, "Reading\u2026", 13, p.muted, false);
        card.body.addView(status, UiKit.wide(host, 4));
        Button now = UiKit.button(host, p, "Lock now", UiKit.PLAIN, v -> write.post("/pcnode/api/lock", PcLogic.lockBody("lock")));
        Button off = UiKit.button(host, p, "Unlock", UiKit.PLAIN, v -> write.post("/pcnode/api/lock", PcLogic.lockBody("unlock")));
        card.body.addView(UiKit.bar(host, now, off), UiKit.wide(host, 8));
        enable = PcToggle.make(host, p, "Proximity lock", false, b -> write.post("/pcnode/api/lock", PcLogic.lockBody(lock != null && lock.enabled ? "disable" : "enable")));
        auto = PcToggle.make(host, p, "Auto-unlock", false, b -> write.post("/pcnode/api/lock", PcLogic.lockFlagBody("auto_unlock", lock == null || !lock.autoUnlock)));
        card.body.addView(UiKit.bar(host, enable, auto), UiKit.wide(host, 8));
        card.body.addView(UiKit.text(host, "Auto-unlock dismisses the lock without the password when your phone returns. Keep it off if that is a risk.", 12, p.muted, false), UiKit.wide(host, 4));
        card.body.addView(UiKit.button(host, p, "Pairing and lock time on the dashboard", UiKit.PLAIN, v -> openWeb.run()), UiKit.wide(host, 8));
    }

    /** `l` null: this PC's pcnode has no lock card (an older one), and the buttons would only fail. */
    void show(PcLogic.Lock l) {
        lock = l;
        status.setText(l == null ? "This PC's panel has no lock." : PcLogic.lockLine(l));
        PcToggle.paint(host, p, enable, l != null && l.enabled);
        PcToggle.paint(host, p, auto, l != null && l.autoUnlock);
    }
}
