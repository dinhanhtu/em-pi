package us.ninosh.empi;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.util.Locale;

/**
 * The phone's own voice for the dashboard: an Android WebView has no speechSynthesis, so the page's reports and alerts
 * would stay silent. The page side is web/src/speech.ts; the end of each utterance reaches it as an "empi-speech" DOM event.
 */
final class Speech extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    static final String NAME = "EmPiSpeech";

    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final TextToSpeech tts;
    private volatile String state = "pending";
    private volatile boolean closed;

    Speech(Context ctx, WebView web) {
        this.web = web;
        tts = new TextToSpeech(ctx, this);
    }

    @Override
    public void onInit(int status) {
        boolean ok = status == TextToSpeech.SUCCESS;
        if (ok) tts.setOnUtteranceProgressListener(this);
        state = ok ? "ready" : "unavailable";
    }

    /** "pending" until the engine has started, then "ready" or "unavailable" (no engine on the phone). */
    @JavascriptInterface
    public String state() {
        return state;
    }

    /**
     * Reads `text` in the page's language when the engine has it, else in the engine's own. It replaces what is being read,
     * or follows it when `append` is set. The page hears "done" or "error" with `id` when it ends or is cut.
     */
    @JavascriptInterface
    public void speak(String text, String lang, boolean append, String id) {
        if (!"ready".equals(state) || text == null || text.isEmpty()) return;
        // One call takes a bounded length; a report is a paragraph, so clipping is the rare case.
        int max = TextToSpeech.getMaxSpeechInputLength();
        String body = text.length() > max ? text.substring(0, max) : text;
        if (lang != null && !lang.isEmpty()) tts.setLanguage(Locale.forLanguageTag(lang)); // a missing voice keeps the current one
        tts.speak(body, append ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH, null, id);
    }

    @JavascriptInterface
    public void stop() {
        tts.stop();
    }

    void shutdown() {
        closed = true;
        tts.shutdown();
    }

    @Override
    public void onStart(String id) {}

    @Override
    public void onDone(String id) {
        emit("done", id);
    }

    @Override
    @SuppressWarnings("deprecation") // still abstract; onError(String, int) delegates here
    public void onError(String id) {
        emit("error", id);
    }

    @Override
    public void onStop(String id, boolean interrupted) {
        emit("error", id);
    }

    // Callbacks arrive on a TTS binder thread; a WebView must be touched on the main thread. The id is the page's own
    // counter ("s12"), so it is safe to put in the script.
    private void emit(String type, String id) {
        main.post(() -> {
            if (closed) return;
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('empi-speech',{detail:{type:'" + type + "',id:'" + id.replaceAll("[^A-Za-z0-9]", "") + "'}}))", null);
        });
    }
}
