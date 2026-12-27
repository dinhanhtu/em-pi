package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.WeakHashMap;
import java.util.function.Supplier;

/**
 * Speak and VI/EN under a transcript message (web Bubbles.tsx EntryFoot, SpeakButton.tsx and useVi.ts). Every Speak button is
 * one reader of the shared {@link Speaker}, which says which of them is reading; one listener repaints them all.
 */
final class PaneTxVoice {
    /** VI for one message: starts in English, and a translation only counts for the text it was made from. */
    static final class Vi {
        boolean on;
        private boolean busy;
        String from;
        String text;

        /** The words to show: the translation while VI is on and current, else the message itself. */
        String shown(String source) {
            return on && text != null && source.equals(from) ? text : source;
        }
    }

    private final Activity host;
    private final Supplier<String> project;
    private final Runnable repaint = this::paintAll;
    /** Each Speak button with what it reads; weak, since a redraw drops the views without telling us. */
    private final Map<Button, String> readers = new WeakHashMap<>();
    private final Map<String, Vi> langs = new HashMap<>();
    private Speaker speaker;

    /** `project` is the session's; the translator needs it, so VI is not offered without one. */
    PaneTxVoice(Activity host, Supplier<String> project) {
        this.host = host;
        this.project = project;
    }

    /** A new session: no message is on VI. */
    void forget() {
        langs.clear();
    }

    /** The reader is going away: it stops reading if it was one of ours. */
    void release() {
        if (speaker == null) return;
        speaker.unlisten(repaint);
        for (Button b : readers.keySet()) if (speaker.speaking(b)) speaker.stop();
        readers.clear();
        speaker = null;
    }

    Vi vi(String entryId) {
        return langs.computeIfAbsent(entryId, k -> new Vi());
    }

    /** Null when the text has nothing to read. The button is hidden while the phone and host have no voice. */
    Button speak(Palette p, String text) {
        String words = SpeakText.spoken(text);
        if (words.isEmpty()) return null;
        if (speaker == null) {
            speaker = Speaker.shared(host);
            speaker.listen(repaint);
        }
        Button b = UiKit.button(host, p, "Speak", UiKit.PLAIN, null);
        PaneTxFoot.quiet(host, p, b);
        b.setOnClickListener(v -> {
            if (speaker.speaking(b)) speaker.stop();
            else speaker.speak(b, words);
        });
        readers.put(b, words);
        paint(b);
        return b;
    }

    /** The VI/EN button; `redraw` runs when the words to show change. Null when there is no project to translate with. */
    Button lang(Palette p, Vi vi, String text, Runnable redraw) {
        if (project.get().isEmpty()) return null;
        Button b = UiKit.button(host, p, "VI", UiKit.PLAIN, null);
        PaneTxFoot.quiet(host, p, b);
        Runnable label = () -> {
            b.setText(vi.on ? "EN" : "VI");
            b.setContentDescription(vi.on ? "Read this message in English" : "Read this message in Vietnamese");
        };
        Runnable done = () -> {
            label.run();
            redraw.run();
        };
        b.setOnClickListener(v -> {
            vi.on = !vi.on;
            if (vi.on && !text.equals(vi.from)) translate(vi, text, done);
            else done.run();
        });
        label.run();
        // the effect in useVi.ts: a message that changed while VI was on is translated again
        if (vi.on && !text.equals(vi.from)) translate(vi, text, done);
        return b;
    }

    private void translate(Vi vi, String source, Runnable done) {
        String name = project.get();
        if (vi.busy) return;
        if (source.trim().isEmpty() || name.isEmpty()) {
            vi.on = false;
            done.run();
            return;
        }
        vi.busy = true;
        Bg.run(host, () -> {
            String body = new JSONObject().put("text", source).put("project", name).toString();
            return new JSONObject(NativeApi.post(host, "/api/translate", body)).optString("vi", "");
        }, (out, err) -> {
            vi.busy = false;
            // a helper that is down keeps the English words, and the next tap tries again
            if (err != null || out == null || out.isEmpty()) vi.on = false;
            else {
                vi.from = source;
                vi.text = out;
            }
            done.run();
        });
    }

    private void paintAll() {
        for (Button b : new ArrayList<>(readers.keySet())) paint(b);
    }

    private void paint(Button b) {
        boolean reading = speaker.speaking(b);
        b.setVisibility(speaker.can() ? View.VISIBLE : View.GONE);
        b.setText(reading ? "Stop" : "Speak");
        b.setContentDescription(reading ? "Stop reading this message" : "Read this message aloud");
    }
}
