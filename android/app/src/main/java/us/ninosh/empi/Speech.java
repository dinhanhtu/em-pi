package us.ninosh.empi;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * The phone's own voice for the dashboard: an Android WebView has no speechSynthesis, so the page's reports and alerts
 * would stay silent. The page side is web/src/speech.ts, reached through {@link AppBridge}; the end of each utterance is pushed to it as a "speech" event.
 */
final class Speech extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    private final Consumer<String> push;
    private final CountDownLatch started = new CountDownLatch(1);
    private final TextToSpeech tts;
    private volatile String state = "pending";
    private volatile boolean closed;

    /** `push` takes the JSON of an event for the page. */
    Speech(Context ctx, Consumer<String> push) {
        this.push = push;
        tts = new TextToSpeech(ctx, this);
    }

    @Override
    public void onInit(int status) {
        boolean ok = status == TextToSpeech.SUCCESS;
        if (ok) tts.setOnUtteranceProgressListener(this);
        state = ok ? "ready" : "unavailable";
        started.countDown();
    }

    /** "ready" or "unavailable" (no engine on the phone) once the engine has started; "pending" if it is still starting after a few seconds. */
    String awaitState() {
        try {
            started.await(3, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return state;
    }

    /** The installed voices for `lang` (a language tag), best first, as JSON: [{name, label}]. The name goes back to speak(). */
    String voices(String lang) {
        JSONArray out = new JSONArray();
        if (!"ready".equals(state)) return out.toString();
        for (Voice v : forLanguage(lang)) {
            try {
                String label = v.getLocale().getDisplayName() + " \u00b7 " + quality(v.getQuality()) + (v.isNetworkConnectionRequired() ? " \u00b7 online" : "") + " \u00b7 " + v.getName();
                out.put(new JSONObject().put("name", v.getName()).put("label", label));
            } catch (JSONException e) {
                // a name that cannot be put in JSON is not offered
            }
        }
        return out.toString();
    }

    /**
     * Reads `text` with the voice called `voice`, else the best installed voice for the page's language (a phone's default is
     * often its plainest one), else the engine's own. It replaces what is being read, or follows it when `append` is set.
     * The page hears "done" or "error" with `id` when it ends or is cut.
     */
    void speak(String text, String lang, boolean append, String id, String voice) {
        if (!"ready".equals(state) || text == null || text.isEmpty()) return;
        // One call takes a bounded length; a report is a paragraph, so clipping is the rare case.
        int max = TextToSpeech.getMaxSpeechInputLength();
        String body = text.length() > max ? text.substring(0, max) : text;
        Voice pick = null;
        List<Voice> ranked = forLanguage(lang);
        if (voice != null && !voice.isEmpty()) {
            for (Voice v : ranked) if (v.getName().equals(voice)) pick = v;
        }
        if (pick == null && !ranked.isEmpty()) pick = ranked.get(0);
        if (pick != null) tts.setVoice(pick);
        else if (lang != null && !lang.isEmpty()) tts.setLanguage(Locale.forLanguageTag(lang)); // a missing voice keeps the current one
        tts.speak(body, append ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH, null, id);
    }

    /** Installed voices that speak `lang`'s language, highest quality first, one that works offline before one that does not. */
    private List<Voice> forLanguage(String lang) {
        List<Voice> found = new ArrayList<>();
        java.util.Set<Voice> all = tts.getVoices();
        if (all == null || lang == null || lang.isEmpty()) return found;
        String language = Locale.forLanguageTag(lang).getLanguage();
        for (Voice v : all) {
            if (v.getLocale().getLanguage().equals(language) && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) found.add(v);
        }
        found.sort((x, y) -> y.getQuality() != x.getQuality() ? y.getQuality() - x.getQuality()
                : x.isNetworkConnectionRequired() == y.isNetworkConnectionRequired() ? x.getName().compareTo(y.getName()) : x.isNetworkConnectionRequired() ? 1 : -1);
        return found;
    }

    private static String quality(int q) {
        return q >= Voice.QUALITY_VERY_HIGH ? "very high" : q >= Voice.QUALITY_HIGH ? "high" : q >= Voice.QUALITY_NORMAL ? "normal" : "low";
    }

    /** How fast to read, as a multiple of normal (1 is the engine's own pace); it applies to what is spoken next. */
    void setRate(float rate) {
        if (rate >= 0.5f && rate <= 3f) tts.setSpeechRate(rate);
    }

    void stop() {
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

    private void emit(String type, String id) {
        if (!closed) push.accept(AppMessage.event("speech", type, id));
    }
}
