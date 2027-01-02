package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

/**
 * The wording button of the steward's question box: the message box's tones, To English and Check in the same popover. A reworded
 * question replaces the box's text only if the person has not typed meanwhile.
 */
final class StewardWording {
    final Button button;
    /** Why the last reword gave nothing; tap to dismiss. */
    final TextView error;
    private final Activity host;
    private final Palette p;
    private final EditText box;
    private boolean working;
    private boolean disabled;

    StewardWording(Activity host, Palette p, EditText box, ComposeCheckView check) {
        this.host = host;
        this.box = box;
        ComposeWordingMenu menu = new ComposeWordingMenu(host, p, new ComposeWordingMenu.Pick() {
            @Override
            public void reword(String tone) {
                StewardWording.this.reword(tone, null);
            }

            @Override
            public void check() {
                check.run();
            }

            @Override
            public void toEnglish() {
                StewardWording.this.reword("neutral", "English");
            }
        });
        this.p = p;
        button = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> menu.show(v));
        button.setMinWidth(UiKit.dp(host, 44));
        button.setBackground(null); // flat like the message box's icon buttons: it sits inside the box
        button.setContentDescription("Wording: reword or check this question");
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        error.setOnClickListener(v -> say(null));
        draw();
    }

    /** The steward is writing a report: the box waits, as the mic does. */
    void disable(boolean off) {
        disabled = off;
        draw();
    }

    private void draw() {
        button.setEnabled(!disabled && !working);
        button.setText(working ? "\u2026" : UiKit.picture(host, R.drawable.ic_wand, p.text));
    }

    private void say(String text) {
        error.setText(text == null ? "" : text);
        error.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private void reword(String tone, String language) {
        String text = box.getText().toString();
        if (working) return;
        if (text.trim().isEmpty()) {
            say("Type a question to reword first.");
            return;
        }
        working = true;
        say(null);
        draw();
        Bg.run(host, () -> WordingCall.reword(host, text, tone, language), (reply, e) -> {
            working = false;
            draw();
            if (reply == null) say(ComposeSend.error(e));
            else if (!box.getText().toString().equals(text)) say("The question changed meanwhile, so it was not replaced.");
            else ComposeCheckView.fill(box, reply);
        });
    }
}
