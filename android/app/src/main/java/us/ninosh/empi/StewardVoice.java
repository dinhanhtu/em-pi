package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.LinearLayout;
import android.widget.Spinner;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.List;

/**
 * Reads the steward's reports aloud through the shared {@link Speaker} (web/src/speech.ts, StewardTalk's VoiceSettings), so they
 * obey the same voice and speed as a card's Speak button: speed and voice are chosen once, and a change is tried out at once.
 * A phone with no speech engine and a host with no voice says so instead of staying silent.
 */
final class StewardVoice {
    static final String SAMPLE = "This is how the steward sounds.";

    /** The speed and voice pickers, or the note that there is no voice. */
    final LinearLayout settings;
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final Speaker speaker;
    private final Runnable listener = this::speakerChanged;
    private final List<String> voiceNames = new ArrayList<>();
    private String drawn;

    /** `changed` runs when `reading()` flips or a voice comes up, so the speaker button can follow. */
    StewardVoice(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        settings = UiKit.column(host);
        speaker = Speaker.shared(host);
        speaker.listen(listener);
        draw();
    }

    boolean available() {
        return speaker.can();
    }

    boolean reading() {
        return speaker.speaking(this);
    }

    private void speakerChanged() {
        draw();
        changed.run();
    }

    /** Reads `text` now, replacing what is being read. Nothing happens when there is no voice. */
    void speak(String text) {
        speaker.speak(this, text);
    }

    /** The speaker button: stops what is being read, or reads `text`. */
    void toggle(String text) {
        if (reading()) stop();
        else speak(text);
    }

    void stop() {
        speaker.stop();
    }

    /** Leaving the screen for good: the reader itself stays, it is shared with the cards. */
    void shutdown() {
        speaker.unlisten(listener);
        if (reading()) speaker.stop();
    }

    private void draw() {
        boolean device = speaker.deviceReady();
        boolean hostVoice = speaker.hostVoice();
        String key = device + "," + hostVoice + "," + speaker.deviceSettled();
        if (key.equals(drawn)) return;
        drawn = key;
        settings.removeAllViews();
        if (!device && !hostVoice) {
            if (speaker.deviceSettled()) settings.addView(UiKit.text(host, "This phone has no speech voice, so reports are shown but not read aloud.", 13, p.muted, false), UiKit.wide(host, 6));
            return;
        }
        List<String> rates = new ArrayList<>();
        for (String r : Speaker.RATES) rates.add("1".equals(r) ? "Normal" : r + "\u00d7");
        int rateAt = Speaker.RATES.indexOf(Speaker.rateChoice(host));
        settings.addView(UiKit.text(host, "Speed", 13, p.muted, false), UiKit.wide(host, 8));
        settings.addView(picker(rates, rateAt, i -> PaneListPrefs.setText(host, PaneListPrefs.RATE, Speaker.RATES.get(i))), UiKit.wide(host, 2));
        List<String> labels = new ArrayList<>();
        labels.add("Best available");
        voiceNames.clear();
        voiceNames.add("");
        if (hostVoice) {
            voiceNames.add(ServerVoice.NAME);
            labels.add("Natural voice (from the host)");
        }
        try {
            JSONArray vs = new JSONArray(speaker.deviceVoices());
            for (int i = 0; i < vs.length(); i++) {
                String name = vs.getJSONObject(i).getString("name");
                labels.add(vs.getJSONObject(i).getString("label"));
                voiceNames.add(name);
            }
        } catch (JSONException e) {
            // a voice list that cannot be read offers no phone voices
            voiceNames.subList(hostVoice ? 2 : 1, voiceNames.size()).clear();
            labels.subList(hostVoice ? 2 : 1, labels.size()).clear();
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
