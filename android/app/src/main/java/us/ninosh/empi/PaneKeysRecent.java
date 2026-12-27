package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** The shell's recent commands (web recentChips): one chip after the keys, which opens into the commands themselves and a forget button. */
final class PaneKeysRecent {
    private static final String STORE = "shell-recent";
    private static final int CHIP_CHARS = 28;

    private final Activity host;
    private final PaneKeysRow row;
    private final LinearLayout tail;
    private final Consumer<String> pick;
    private Palette p;
    private List<String> commands;
    private boolean open;

    /** The chips go into the tail of `row`, its end; a picked command goes to `pick`. */
    PaneKeysRecent(Activity host, Palette p, PaneKeysRow row, Consumer<String> pick) {
        this.host = host;
        this.p = p;
        this.row = row;
        this.tail = row.tail();
        this.pick = pick;
        commands = ComposeHistory.unpackRecent(PaneListPrefs.text(host, STORE, "[]"));
        show();
    }

    /** The commands run lately, newest first. */
    List<String> commands() {
        return commands;
    }

    void remember(String command) {
        commands = ComposeHistory.pushRecent(commands, command);
        PaneListPrefs.setText(host, STORE, ComposeHistory.packRecent(commands));
        show();
    }

    void relook(Palette next) {
        p = next;
        show();
    }

    private void forget() {
        commands = new ArrayList<>();
        PaneListPrefs.setText(host, STORE, ComposeHistory.packRecent(commands));
        open = false;
        show();
    }

    private void show() {
        tail.removeAllViews();
        if (commands.isEmpty()) return;
        if (!open) {
            Button chip = PaneKeysButtons.key(host, p, "\u21ba Recent (" + commands.size() + ") \u25be", "Recent commands. Tap to list");
            PaneKeysButtons.style(host, p, chip, true);
            chip.setOnClickListener(v -> {
                open = true;
                show();
                row.reveal(tail);
            });
            tail.addView(chip, PaneKeysButtons.gap(host));
            return;
        }
        for (String cmd : commands) {
            String label = cmd.length() > CHIP_CHARS ? cmd.substring(0, CHIP_CHARS - 1) + "\u2026" : cmd;
            Button b = PaneKeysButtons.key(host, p, label, cmd);
            b.setOnClickListener(v -> {
                open = false;
                show();
                pick.accept(cmd);
            });
            tail.addView(b, PaneKeysButtons.gap(host));
        }
        Button forget = PaneKeysButtons.key(host, p, "\u00d7", "Forget recent commands");
        forget.setOnClickListener(v -> forget());
        tail.addView(forget, PaneKeysButtons.gap(host));
    }
}
