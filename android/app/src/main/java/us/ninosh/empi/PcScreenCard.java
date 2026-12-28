package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** The desktop at a glance: one grim shot on demand, or a fresh one with every poll while Live is on (web panel "Screen" card). */
final class PcScreenCard {
    private final Activity host;
    private final Palette p;
    private final Consumer<String> say;
    private final PcPicture picture;
    private final Button refresh;
    private final Button live;
    private boolean asked;
    private boolean on;
    private boolean inFlight;

    PcScreenCard(Activity host, Palette p, Card card, Consumer<String> say) {
        this.host = host;
        this.p = p;
        this.say = say;
        picture = new PcPicture(host, "Desktop screenshot");
        card.body.addView(UiKit.text(host, "Screen", 16, p.text, true));
        card.body.addView(picture.view, UiKit.wide(host, 8));
        refresh = UiKit.button(host, p, "Refresh", UiKit.PLAIN, v -> load());
        live = PcToggle.make(host, p, "Live (5 s)", false, b -> {
            on = !on;
            PcToggle.paint(host, p, b, on);
            if (on) load();
        });
        LinearLayout bar = UiKit.bar(host, refresh, live);
        card.body.addView(bar, UiKit.wide(host, 8));
    }

    /** Called with every poll: the first picture, then one more per poll while Live is on. */
    void tick() {
        if (!asked || on) load();
    }

    private void load() {
        if (inFlight) return;
        inFlight = true;
        asked = true;
        refresh.setText("Refreshing\u2026");
        Bg.run(host, () -> PcPicture.decode(NativeApi.getBytes(host, "/pcnode/screen.png")), (bmp, e) -> {
            inFlight = false;
            refresh.setText("Refresh");
            if (e != null) say.accept(PcLogic.words(e));
            else if (bmp == null) say.accept("The PC's answer was not a picture.");
            else picture.show(bmp);
        });
    }
}
