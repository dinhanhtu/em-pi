package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The Sound card (output and input level, mute) and the Display card (brightness and each monitor on or off) of the web panel. */
final class PcLevelsCard {
    private final Activity host;
    private final Palette p;
    private final PcScreen.Write write;
    private final PcSlider output;
    private final PcSlider input;
    private final PcSlider brightness;
    private final LinearLayout monitors;
    private PcLogic.State state;

    PcLevelsCard(Activity host, Palette p, Card sound, Card display, PcScreen.Write write) {
        this.host = host;
        this.p = p;
        this.write = write;
        output = new PcSlider(host, p, "Output", pct -> write.put("/pcnode/api/volume", PcLogic.volumeBody(PcLogic.SINK, pct)), () -> mute(PcLogic.SINK, true));
        input = new PcSlider(host, p, "Input", pct -> write.put("/pcnode/api/volume", PcLogic.volumeBody(PcLogic.SOURCE, pct)), () -> mute(PcLogic.SOURCE, false));
        brightness = new PcSlider(host, p, "Brightness", pct -> write.put("/pcnode/api/brightness", PcLogic.brightnessBody(pct)), null);
        sound.body.addView(UiKit.text(host, "Sound", 16, p.text, true));
        sound.body.addView(output.view(), UiKit.wide(host, 4));
        sound.body.addView(input.view(), UiKit.wide(host, 4));
        display.body.addView(UiKit.text(host, "Display", 16, p.text, true));
        display.body.addView(brightness.view(), UiKit.wide(host, 4));
        monitors = UiKit.column(host);
        display.body.addView(monitors, UiKit.wide(host, 4));
    }

    /** The mute button says what a tap does, so the tap flips what the last poll read. */
    private void mute(String device, boolean sink) {
        if (state == null) return;
        PcLogic.Level now = sink ? state.sink : state.source;
        write.put("/pcnode/api/volume", PcLogic.muteBody(device, !now.muted));
    }

    void show(PcLogic.State s) {
        state = s;
        output.show(s.sink.pct, s.sink.muted);
        input.show(s.source.pct, s.source.muted);
        brightness.show(s.brightness, false);
        monitors.removeAllViews();
        for (PcLogic.Monitor m : s.monitors) monitors.addView(monitor(m), UiKit.wide(host, 4));
    }

    private LinearLayout monitor(PcLogic.Monitor m) {
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = UiKit.text(host, m.name + " \u00b7 " + (m.off ? "Off" : "On"), 14, p.text, false);
        row.addView(name, new LinearLayout.LayoutParams(0, -2, 1f));
        row.addView(UiKit.button(host, p, m.off ? "Turn on" : "Turn off", UiKit.PLAIN, v -> write.post("/pcnode/api/display", PcLogic.displayBody(m.name, m.off))));
        return row;
    }
}
