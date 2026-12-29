package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * The steward's choices, folded away because they are set once (web/src/ui/StewardTalk.tsx): what every report covers, the model,
 * how it is read, and the switches. Model and focus are shared by every steward on the device and copied to the server for
 * the plain-words notifications, which fire when the app is closed.
 */
final class StewardSettings {
    private static final String MODEL_HINT = "Suggested " + StewardLogic.SUGGESTED_MODEL
            + ": your tiny role, about 3 s a report, none of the Anthropic quota the agents run on. Empty uses omp's default model. The same choice serves every steward on this device.";

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final StewardVoice voice;
    private final BulkModelField model;
    private final LinearLayout toggles;
    private final TextView health;
    private boolean tellDirect;
    private boolean notify;
    private final Runnable push = this::pushNotify;

    StewardSettings(Activity host, Palette p, StewardVoice voice) {
        this.host = host;
        this.p = p;
        this.voice = voice;
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
        view.addView(UiKit.text(host, "What every report should cover", 13, p.muted, false), UiKit.wide(host, 8));
        GhostBox ghost = new GhostBox(host, p, "for example: failing tests, anything I must decide", false).checked();
        EditText focus = ghost.field();
        focus.setFilters(new InputFilter[] {new InputFilter.LengthFilter(300)});
        focus.setText(PaneListPrefs.text(host, PaneListPrefs.STEWARD_FOCUS, ""));
        focus.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                PaneListPrefs.setText(host, PaneListPrefs.STEWARD_FOCUS, s.toString());
                changed();
            }
        });
        view.addView(ghost.view(), UiKit.wide(host, 2));
        model = new BulkModelField(host, p, "Steward's model", "omp's own default", this::modelChanged);
        model.set(PaneListPrefs.text(host, PaneListPrefs.STEWARD_MODEL, StewardLogic.SUGGESTED_MODEL));
        view.addView(model.view, UiKit.wide(host, 8));
        view.addView(UiKit.text(host, MODEL_HINT, 13, p.muted, false), UiKit.wide(host, 4));
        health = UiKit.text(host, "", 13, p.muted, false);
        view.addView(health, UiKit.wide(host, 8));
        view.addView(voice.settings, UiKit.wide(host, 0));
        toggles = UiKit.row(host);
        view.addView(wrap(toggles), UiKit.wide(host, 10));
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/steward-notify")).optBoolean("on"), (on, e) -> {
            notify = on != null && on;
            drawToggles();
        });
        Bg.run(host, () -> StewardTell.direct(host), (on, e) -> {
            tellDirect = on != null && on;
            drawToggles();
        });
        drawToggles();
    }

    private static View wrap(LinearLayout row) {
        HorizontalScrollView s = new HorizontalScrollView(row.getContext());
        s.setHorizontalScrollBarEnabled(false);
        s.addView(row);
        return s;
    }

    /** Called when the settings open, so the router's health is as fresh as the page the web draws it on. */
    void show(boolean open) {
        view.setVisibility(open ? View.VISIBLE : View.GONE);
        if (!open) return;
        StewardRoute.health(host, health::setText);
        drawToggles(); // the voice engine may have come up since the toggles were drawn
    }

    String model() {
        return model.value().trim();
    }

    String focus() {
        return PaneListPrefs.text(host, PaneListPrefs.STEWARD_FOCUS, "").trim();
    }

    private void modelChanged() {
        PaneListPrefs.setText(host, PaneListPrefs.STEWARD_MODEL, model.value());
        changed();
    }

    /** The server keeps its own copy of the model and focus: again, a moment after the last keystroke, while notifications are on. */
    private void changed() {
        view.removeCallbacks(push);
        if (notify) view.postDelayed(push, 800);
    }

    private void pushNotify() {
        sendNotify(notify);
    }

    private void sendNotify(boolean next) {
        String m = model();
        String f = focus();
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/steward-notify", new JSONObject().put("on", next).put("model", m).put("focus", f).toString())), (j, e) -> {
            if (j != null) notify = next; // a failure leaves the switch as it was
            drawToggles();
        });
    }

    private void drawToggles() {
        toggles.removeAllViews();
        if (voice.available()) add("Speak updates", PaneListPrefs.flag(host, PaneListPrefs.STEWARD_VOICE, true), () -> flip(PaneListPrefs.STEWARD_VOICE, true));
        add("Report when a pane needs me", PaneListPrefs.flag(host, PaneListPrefs.STEWARD_AUTO, false), () -> flip(PaneListPrefs.STEWARD_AUTO, false));
        if (voice.available()) {
            add("Read a needs-you pane when opened", PaneListPrefs.flag(host, PaneListPrefs.READ_OPEN, true), () -> flip(PaneListPrefs.READ_OPEN, true));
            add("Read new messages in an open pane", PaneListPrefs.flag(host, PaneListPrefs.READ_NEW, false), () -> flip(PaneListPrefs.READ_NEW, false));
        }
        add("Send commands without asking", tellDirect, () -> Bg.run(host, () -> StewardTell.setDirect(host, !tellDirect), (on, e) -> {
            if (on != null) tellDirect = on;
            drawToggles();
        }));
        add("Notify in plain words", notify, () -> sendNotify(!notify));
    }

    private void flip(String key, boolean initial) {
        PaneListPrefs.setFlag(host, key, !PaneListPrefs.flag(host, key, initial));
        drawToggles();
    }

    private void add(String label, boolean on, Runnable tap) {
        toggles.addView(PaneListChips.chip(host, p, label, on, v -> tap.run()), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
    }
}
