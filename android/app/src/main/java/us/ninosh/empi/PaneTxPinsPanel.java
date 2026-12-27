package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;

import java.util.List;

/** The session's pinned messages over the transcript (web PinsPanel.tsx): tap one to open the session at it, Unpin to let it go. */
final class PaneTxPinsPanel {
    /** The search field is only worth its room once there are this many. */
    private static final int SEARCHABLE = 4;

    interface Picker {
        /** Open the session at the message that starts at byte offset `at`. */
        void pick(String id, long at);
    }

    private final Activity host;
    private final PaneTxPins pins;
    private final Picker picker;
    private final LinearLayout panel;
    private Palette p;
    private EditText input;
    private LinearLayout results;
    private String query = "";

    PaneTxPinsPanel(Activity host, Palette p, PaneTxPins pins, Picker picker) {
        this.host = host;
        this.p = p;
        this.pins = pins;
        this.picker = picker;
        panel = UiKit.column(host);
        panel.setClickable(true);
        panel.setVisibility(View.GONE);
        build();
    }

    View view() {
        return panel;
    }

    boolean isOpen() {
        return panel.getVisibility() == View.VISIBLE;
    }

    void open() {
        pins.reload();
        panel.setVisibility(View.VISIBLE);
        render();
    }

    void close() {
        panel.setVisibility(View.GONE);
        InputMethodManager imm = (InputMethodManager) host.getSystemService(Activity.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(input.getWindowToken(), 0);
    }

    void relook(Palette next) {
        p = next;
        build();
    }

    /** The list changed under an open panel. */
    void update() {
        if (isOpen()) render();
    }

    private void build() {
        panel.removeAllViews();
        panel.setBackgroundColor(p.bg);
        LinearLayout bar = UiKit.row(host);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(UiKit.dp(host, 14), UiKit.dp(host, 8), UiKit.dp(host, 8), UiKit.dp(host, 8));
        bar.addView(UiKit.text(host, "Pinned messages", 16, p.text, true), new LinearLayout.LayoutParams(0, -2, 1));
        Button x = UiKit.button(host, p, "\u2715", UiKit.PLAIN, v -> close());
        x.setContentDescription("Close pinned messages");
        bar.addView(x);
        panel.addView(bar);
        input = UiKit.field(host, p, "Search the pinned messages", false);
        input.setContentDescription("Search the pinned messages");
        input.setSingleLine(true);
        input.setText(query);
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void afterTextChanged(Editable s) {
                query = s.toString();
                render();
            }
        });
        panel.addView(input, UiKit.lp(-1, -2, UiKit.dp(host, 12), 0, UiKit.dp(host, 12), UiKit.dp(host, 8)));
        ScrollView scroll = new ScrollView(host);
        results = UiKit.column(host);
        results.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), UiKit.dp(host, 24));
        scroll.addView(results);
        panel.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        render();
    }

    private void render() {
        results.removeAllViews();
        List<PaneTxPin> all = pins.list();
        input.setVisibility(all.size() >= SEARCHABLE || !query.isEmpty() ? View.VISIBLE : View.GONE);
        if (all.isEmpty()) {
            results.addView(PaneTxFoot.note(host, "Nothing pinned in this session. Tap Pin under a message to keep it here.", p.muted));
            return;
        }
        List<PaneTxPin> shown = PaneTxPin.filter(all, query);
        if (input.getVisibility() == View.VISIBLE) results.addView(UiKit.text(host, shown.size() + "/" + all.size(), 12, p.muted, false));
        if (shown.isEmpty()) results.addView(PaneTxFoot.note(host, "No pinned message matches.", p.muted));
        for (PaneTxPin pin : shown) {
            LinearLayout item = UiKit.column(host);
            item.addView(PaneTxHitCard.make(host, p, pin.hit(), "", () -> {
                close();
                picker.pick(pin.id, pin.at);
            }));
            Button unpin = UiKit.button(host, p, "Unpin", UiKit.PLAIN, v -> pins.unpin(pin));
            unpin.setContentDescription("Unpin this message");
            item.addView(unpin, UiKit.lp(-2, -2, 0, 0, 0, 0));
            results.addView(item, UiKit.wide(host, 8));
        }
    }
}
