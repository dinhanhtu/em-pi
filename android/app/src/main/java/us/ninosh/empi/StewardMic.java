package us.ninosh.empi;

import android.app.Activity;
import android.util.Base64;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.function.Consumer;

/**
 * Speak the question instead of typing it (web/src/ui/MicButton.tsx): the phone's recorder makes the clip, the host turns it into
 * text (tinyasr on the host by default; Whisper or Gemini when the host offers them and the person picks one). Absent while the host has none.
 */
final class StewardMic {
    private static final String ENGINE_KEY = "stt-engine";
    /** The mic and, when the host offers two engines, the switch between them. */
    final LinearLayout view;
    /** Why the last recording gave nothing; tap to dismiss. */
    final TextView error;
    private final Activity host;
    private final Palette p;
    private final Consumer<String> onText;
    private final Recorder recorder;
    private final Button mic;
    private final Button swap;
    private SttEngines engines = new SttEngines(null);
    /** idle, start, rec or work, as the web's MicPhase. */
    private String phase = "idle";
    private boolean disabled;

    StewardMic(Activity host, Palette p, Runnable askPermission, Consumer<String> onText) {
        this.host = host;
        this.p = p;
        this.onText = onText;
        recorder = new Recorder(host, askPermission);
        view = UiKit.row(host);
        view.setVisibility(View.GONE);
        mic = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> tap());
        mic.setMinWidth(UiKit.dp(host, 44));
        mic.setBackground(null); // flat like the message box's icon buttons: it sits inside the question box
        swap = UiKit.button(host, p, "W", UiKit.PLAIN, v -> {
            PaneListPrefs.setText(host, ENGINE_KEY, engines.next(PaneListPrefs.text(host, ENGINE_KEY, "")));
            draw();
        });
        swap.setMinWidth(UiKit.dp(host, 36));
        swap.setBackground(null);
        view.addView(mic);
        view.addView(swap);
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        error.setOnClickListener(v -> say(null));
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/stt")).optJSONObject("engines"), (offered, e) -> {
            engines = new SttEngines(offered);
            draw();
        });
    }

    private String engine() {
        return engines.use(PaneListPrefs.text(host, ENGINE_KEY, ""));
    }

    void disable(boolean off) {
        disabled = off;
        draw();
    }

    /** Frees the microphone when the desk is left. */
    void release() {
        recorder.release();
    }

    private void say(String text) {
        error.setText(text == null ? "" : text);
        error.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private void draw() {
        view.setVisibility(engines.any() ? View.VISIBLE : View.GONE);
        mic.setText("rec".equals(phase) ? "\u25A0" : "work".equals(phase) || "start".equals(phase) ? "\u2026" : UiKit.picture(host, R.drawable.ic_mic, p.text));
        mic.setTextColor("rec".equals(phase) ? p.bad : p.text);
        mic.setContentDescription(label());
        mic.setEnabled(!disabled && !"work".equals(phase) && !"start".equals(phase));
        // always shown so the person sees which engine hears them; a tap switches only when the host offers another
        swap.setEnabled(engines.canSwitch());
        swap.setText(SttEngines.badge(engine()));
        swap.setContentDescription("Transcribing with " + SttEngines.name(engine()) + (engines.canSwitch() ? "; tap to switch" : ""));
    }

    private String label() {
        switch (phase) {
            case "rec": return "Stop and transcribe";
            case "work": return "Transcribing";
            case "start": return "Starting the microphone";
            default: return "Record a voice message";
        }
    }

    private void tap() {
        if ("idle".equals(phase)) start();
        else if ("rec".equals(phase)) stop();
    }

    private void start() {
        say(null);
        phase = "start"; // opening the microphone takes a moment; more taps must not start it again
        draw();
        Bg.run(host, recorder::start, (why, e) -> {
            if (why == null || !why.isEmpty()) {
                phase = "idle";
                say("The microphone would not start (" + (why == null ? e.getMessage() : why) + ").");
            } else {
                phase = "rec";
            }
            draw();
        });
    }

    private void stop() {
        phase = "work";
        draw();
        String used = engine();
        Bg.run(host, () -> {
            String out = recorder.stop();
            if (out.startsWith("!")) return out;
            // the space keeps a transcript that starts with "!" apart from a recorder failure
            return " " + StewardRaw.transcribe(host, used, Base64.decode(out, Base64.DEFAULT));
        }, (out, e) -> {
            phase = "idle";
            if (out == null) say(e.getMessage());
            else if (out.startsWith("!")) say(out.substring(1));
            else onText.accept(out.substring(1));
            draw();
        });
    }
}
