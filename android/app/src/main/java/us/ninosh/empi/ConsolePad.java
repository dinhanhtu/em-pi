package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.IntConsumer;

/**
 * The terminal's key pad (PaneKeysFloat) over the command box, with its keys doing what they mean there: the left and right arrows
 * move the caret (right at the end takes the suggestion), up and down step through past commands, the backspace and ^U edit, and the
 * return runs the command. The Pad key of the row shows and hides it; the choice is kept on this phone.
 */
final class ConsolePad {
    static final String FLAG = "console-pad";
    private static final String SPOT = "console";

    private final Activity host;
    private final Palette p;
    private final ComposeField input;
    private final IntConsumer older;
    private final Runnable run;
    private final View anchor;
    private final Button toggle;
    private PaneKeysFloat floating;

    ConsolePad(Activity host, Palette p, ComposeField input, IntConsumer older, Runnable run) {
        this.host = host;
        this.p = p;
        this.input = input;
        this.older = older;
        this.run = run;
        anchor = new View(host);
        toggle = PaneKeysButtons.key(host, p, "Pad", "Key pad: arrows, backspace and return for the command");
        toggle.setOnClickListener(v -> {
            PaneListPrefs.setFlag(host, FLAG, !PaneListPrefs.flag(host, FLAG, false));
            show();
        });
        show();
    }

    /** Zero height: the pad floats over it, so it costs the page nothing. Put it above the command box. */
    View anchor() {
        return anchor;
    }

    Button toggle() {
        return toggle;
    }

    LinearLayout.LayoutParams anchorParams() {
        return new LinearLayout.LayoutParams(-1, 0);
    }

    private void show() {
        boolean on = PaneListPrefs.flag(host, FLAG, false);
        if (floating != null) floating.close();
        floating = on ? new PaneKeysFloat(host, p, anchor, SPOT, key -> key, this::press) : null;
        PaneKeysButtons.style(host, p, toggle, on);
    }

    private void press(String key) {
        switch (key) {
            case "Up":
                older.accept(1);
                return;
            case "Down":
                older.accept(-1);
                return;
            case "Enter":
                run.run();
                return;
            default:
                break;
        }
        String text = input.getText().toString();
        int s = input.getSelectionStart();
        int t = input.getSelectionEnd();
        if (s < 0 || t < 0) s = t = text.length();
        if ("Right".equals(key) && ConsolePadLogic.atEnd(text, s, t) && input.accept()) return;
        ConsoleFiles.Edit e = ConsolePadLogic.edit(text, s, t, key);
        if (e == null) return;
        if (!e.value.equals(text)) input.setText(e.value);
        input.setSelection(e.caret);
    }
}
