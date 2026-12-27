package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.LinearLayout;
import android.widget.Spinner;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Reads the steward's reports aloud with the phone's own voice (web/src/speech.ts, StewardTalk's VoiceSettings): speed and
 * voice are chosen once for every report, and a change is tried out at once. A phone with no speech engine says so instead of staying silent.
 */
final class StewardVoice {
    static final String SAMPLE = "This is how the steward sounds.";
    private static final List<String> RATES = Arrays.asList("1", "1.15", "1.3", "1.5", "1.75", "2");
    private static final String DEFAULT_RATE = "1.3";

    /** The speed and voice pickers, or the note that there is no voice. */
    final LinearLayout settings;
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final Speech speech;
    private boolean ready;
    private boolean reading;
    private int utterance;
    private final List<String> voiceNames = new ArrayList<>();

    /** `changed` runs when `reading()` flips, so the speaker button can follow. */
    StewardVoice(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        settings = UiKit.column(host);
        speech = new Speech(host, event -> host.runOnUiThread(() -> end(event)));
        Bg.run(host, () -> {
            boolean ok = "ready".equals(speech.awaitState());
            return ok ? speech.voices(Locale.getDefault().toLanguageTag()) : null;
        }, (voices, e) -> {
            ready = voices != null;
            draw(voices);
        });
    }

    boolean available() {
        return ready;
    }

    boolean reading() {
        return reading;
    }

    /** The end of an utterance arrives as a pushed event; only the last one started ends the reading. */
    private void end(String event) {
        try {
            if (new JSONObject(event).optString("id").equals("steward-" + utterance) && reading) {
                reading = false;
                changed.run();
            }
        } catch (org.json.JSONException ignored) {
            // an event that is not ours
        }
    }

    /** Reads `text` now, replacing what is being read. Nothing happens when the phone has no voice. */
    void speak(String text) {
        if (!ready || text == null || text.isEmpty()) return;
        reading = true;
        String id = "steward-" + (++utterance);
        speech.setRate(Float.parseFloat(rate()));
        speech.speak(text, Locale.getDefault().toLanguageTag(), false, id, PaneListPrefs.text(host, PaneListPrefs.VOICE_NAME, ""));
        changed.run();
    }

    /** The speaker button: stops what is being read, or reads `text`. */
    void toggle(String text) {
        if (reading) stop();
        else speak(text);
    }

    void stop() {
        speech.stop();
        if (reading) {
            reading = false;
            changed.run();
        }
    }

    void shutdown() {
        speech.shutdown();
    }

    private String rate() {
        String r = PaneListPrefs.text(host, PaneListPrefs.RATE, DEFAULT_RATE);
        return RATES.contains(r) ? r : DEFAULT_RATE;
    }

    private void draw(String voicesJson) {
        settings.removeAllViews();
        if (voicesJson == null) {
            settings.addView(UiKit.text(host, "This phone has no speech voice, so reports are shown but not read aloud.", 13, p.muted, false), UiKit.wide(host, 6));
            return;
        }
        List<String> rates = new ArrayList<>();
        for (String r : RATES) rates.add("1".equals(r) ? "Normal" : r + "\u00d7");
        settings.addView(UiKit.text(host, "Speed", 13, p.muted, false), UiKit.wide(host, 8));
        settings.addView(picker(rates, RATES.indexOf(rate()), i -> PaneListPrefs.setText(host, PaneListPrefs.RATE, RATES.get(i))), UiKit.wide(host, 2));
        List<String> labels = new ArrayList<>();
        labels.add("Best available");
        voiceNames.clear();
        voiceNames.add("");
        try {
            JSONArray vs = new JSONArray(voicesJson);
            for (int i = 0; i < vs.length(); i++) {
                voiceNames.add(vs.getJSONObject(i).getString("name"));
                labels.add(vs.getJSONObject(i).getString("label"));
            }
        } catch (org.json.JSONException e) {
            voiceNames.subList(1, voiceNames.size()).clear();
            labels.subList(1, labels.size()).clear();
        }
        if (labels.size() < 3) return; // one voice is no choice
        settings.addView(UiKit.text(host, "Voice", 13, p.muted, false), UiKit.wide(host, 8));
        int at = Math.max(0, voiceNames.indexOf(PaneListPrefs.text(host, PaneListPrefs.VOICE_NAME, "")));
        settings.addView(picker(labels, at, i -> PaneListPrefs.setText(host, PaneListPrefs.VOICE_NAME, voiceNames.get(i))), UiKit.wide(host, 2));
    }

    private interface Pick {
        void at(int index);
    }

    /** A dropdown that tries the choice out as soon as it changes; the first callback at layout time is not a change. */
    private Spinner picker(List<String> items, int selected, Pick pick) {
        Spinner s = new Spinner(host);
        s.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, items));
        s.setSelection(Math.max(0, selected), false);
        s.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int position, long id) {
                pick.at(position);
                speak(SAMPLE);
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        return s;
    }
}
