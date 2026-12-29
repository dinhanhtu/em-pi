package us.ninosh.empi;

import android.Manifest;
import android.app.Activity;
import android.util.Base64;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONObject;

import java.io.InputStream;

/** The message box's mic: records with {@link Recorder}, has the host turn it into English text (/api/stt) and hands the text back (web MicButton). */
final class ComposeMic {
    /** Where the words, or the reason there are none, go. */
    interface Out {
        void text(String words);

        void error(String message);
    }

    private static final int PERMISSION_REQUEST = 4418;
    private static final long ASK_AGAIN_MS = 60_000;

    // What the host can run, asked once for every card: null while unknown. A failed ask is retried a minute later.
    private static volatile boolean whisper;
    private static volatile boolean gemini;
    private static volatile boolean known;
    private static volatile long askedAt;

    private final Activity host;
    private final Palette p;
    private final Out out;
    private final ComposeStore store;
    private final Recorder recorder;
    private final LinearLayout root;
    private final Button mic;
    private final Button swap;
    private boolean recording;
    private boolean working;

    ComposeMic(Activity host, Palette p, ComposeStore store, Out out) {
        this.host = host;
        this.p = p;
        this.out = out;
        this.store = store;
        recorder = new Recorder(host, () -> host.requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, PERMISSION_REQUEST));
        root = UiKit.row(host);
        mic = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> tap());
        mic.setMinWidth(UiKit.dp(host, 44));
        mic.setContentDescription("Dictate");
        swap = UiKit.button(host, p, "W", UiKit.PLAIN, v -> {
            store.setEngine("whisper".equals(use()) ? "gemini" : "whisper");
            show();
        });
        swap.setMinWidth(UiKit.dp(host, 36));
        root.addView(mic);
        root.addView(swap);
        show();
    }

    View view() {
        return root;
    }

    /** Asks the host what it can run if nobody has lately; a card calls this on every refresh. */
    void refresh() {
        long now = System.currentTimeMillis();
        if (known || now - askedAt < ASK_AGAIN_MS) {
            show();
            return;
        }
        askedAt = now;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/stt")).optJSONObject("engines"), (engines, e) -> {
            if (e == null && engines != null) {
                whisper = engines.optBoolean("whisper", false);
                gemini = engines.optBoolean("gemini", false);
                known = true;
            }
            show();
        });
    }

    /** Frees the recorder when the card goes away. */
    void release() {
        recorder.release();
    }

    /** The engine that is asked for: the chosen one if this host runs it, else whichever it does run. */
    private String use() {
        boolean wantGemini = "gemini".equals(store.engine());
        if (wantGemini && gemini) return "gemini";
        if (!wantGemini && whisper) return "whisper";
        return whisper ? "whisper" : "gemini";
    }

    private void show() {
        boolean any = whisper || gemini;
        root.setVisibility(any ? View.VISIBLE : View.GONE);
        swap.setVisibility(whisper && gemini ? View.VISIBLE : View.GONE);
        swap.setText("whisper".equals(use()) ? "W" : "G");
        mic.setEnabled(!working);
        mic.setText(working ? "\u2026" : recording ? "\u25A0" : UiKit.picture(host, R.drawable.ic_mic, p.text));
        mic.setTextColor(recording ? p.bad : p.text);
        mic.setContentDescription(recording ? "Stop and transcribe" : "Dictate");
    }

    private void tap() {
        if (working) return;
        if (!recording) {
            String why = recorder.start();
            if (!why.isEmpty()) {
                out.error(why);
                return;
            }
            recording = true;
            show();
            return;
        }
        recording = false;
        String clip = recorder.stop();
        if (clip.startsWith("!")) {
            out.error(clip.substring(1));
            show();
            return;
        }
        working = true;
        show();
        String engine = use();
        Bg.run(host, () -> transcribe(Base64.decode(clip, Base64.DEFAULT), engine), (words, e) -> {
            working = false;
            show();
            if (e == null) out.text(words);
            else if (e instanceof NativeApi.Refusal) out.error(e.getMessage());
            else out.error("Could not reach the server.");
        });
    }

    private String transcribe(byte[] audio, String engine) throws Exception {
        String answer = ComposeHttp.upload(host, "/api/stt?engine=" + engine, "audio/mp4", new ComposeHttp.Body() {
            @Override
            public InputStream open() {
                return new java.io.ByteArrayInputStream(audio);
            }

            @Override
            public long length() {
                return audio.length;
            }
        });
        String words = new JSONObject(answer).optString("text", "").trim();
        if (words.isEmpty()) throw new NativeApi.Refusal("Could not make out any words.", 200);
        return words;
    }
}
