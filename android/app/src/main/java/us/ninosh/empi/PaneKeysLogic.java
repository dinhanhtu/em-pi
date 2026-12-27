package us.ninosh.empi;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** The pane page's quick keys without any view: the key tables, Ctrl/Alt chords and drag steps (web/src/keys.ts, ui/Composer.tsx, ui/TermKeys.tsx). */
final class PaneKeysLogic {
    /** A key as the row shows it: its label, the name tmux sends it by, and what a screen reader says. */
    static final class Key {
        final String label;
        final String key;
        final String name;

        Key(String label, String key, String name) {
            this.label = label;
            this.key = key;
            this.name = name;
        }
    }

    /** The arrow keys a drag is worth and the part of the drag left over, which carries into the next move. */
    static final class Steps {
        final List<String> keys;
        final float rx;
        final float ry;

        Steps(List<String> keys, float rx, float ry) {
            this.keys = keys;
            this.rx = rx;
            this.ry = ry;
        }
    }

    /** Always in the row. Enter, arrows, ^C, y and n are not here: the pad has the movement keys, and Ctrl then c sends ^C. */
    static final Key[] KEYS = {new Key("Esc", "Escape", "Escape"), new Key("Tab", "Tab", "Tab")};

    /** Behind the more key (\u22ef), first. */
    static final Key[] AFTER_MODS = {
        new Key("\u21e7Tab", "BTab", "Shift Tab"),
        new Key("Space", "Space", "Space"),
        new Key("x", "x", "x"),
        new Key("[", "[", "Left bracket"),
        new Key("]", "]", "Right bracket"),
        new Key("\u232b", "BSpace", "Backspace"),
        new Key("^U", "C-u", "Erase to line start"),
        new Key("^W", "C-w", "Erase a word"),
    };

    /** Behind the more key, after AFTER_MODS; the names are tmux's. */
    static final Key[] MORE = {
        new Key("Home", "Home", "Home"),
        new Key("End", "End", "End"),
        new Key("Del", "DC", "Delete"),
        new Key("PgUp", "PageUp", "Page up"),
        new Key("PgDn", "PageDown", "Page down"),
    };

    /** The key pad in grid order, 3 columns; a blank cell has no key. */
    static final Key[] PAD = {
        new Key("\u232b", "BSpace", "Backspace"),
        new Key("\u2191", "Up", "Up"),
        new Key("^U", "C-u", "Erase to line start"),
        new Key("\u2190", "Left", "Left"),
        new Key("\u23ce", "Enter", "Enter"),
        new Key("\u2192", "Right", "Right"),
        new Key("", "", ""),
        new Key("\u2193", "Down", "Down"),
    };

    /** What a shell needs and a phone keyboard lacks; ^U is not here, the quick keys carry it. */
    static final String[] CTRL = {"C-d", "C-z", "C-l", "C-r", "C-a", "C-e", "C-w"};
    static final String SYMBOLS = "/-|~_\\$&*<>{}";
    static final int F_KEYS = 12;

    /** How long a key must be held before it repeats: shorter stays a tap, so nothing moves unless meant to. */
    static final long HOLD_AFTER_MS = 450;
    static final long HOLD_EVERY_MS = 120;
    /** Dp of drag on the arrow pad that move the cursor one step. */
    static final float PAD_STEP_DP = 24;
    /** The most steps one move may send, so a fast flick cannot flood the pane. */
    private static final int PAD_MAX_STEPS = 6;

    private PaneKeysLogic() {}

    /** One of these repeated is movement; Enter, y, n or ^C repeated would flood the agent with answers. */
    static boolean repeatsOnHold(String key) {
        switch (key) {
            case "Left":
            case "Right":
            case "Up":
            case "Down":
            case "BSpace":
            case "C-w":
            case "DC":
            case "PageUp":
            case "PageDown":
                return true;
            default:
                return false;
        }
    }

    private static boolean letter(String key) {
        return key.length() == 1 && ((key.charAt(0) >= 'a' && key.charAt(0) <= 'z') || (key.charAt(0) >= 'A' && key.charAt(0) <= 'Z'));
    }

    /** The key name to send with the armed modifiers; a modifier that does not fit the key (Ctrl on Tab) is dropped. */
    static String withMods(String key, boolean ctrl, boolean alt) {
        boolean letter = letter(key);
        if (ctrl && letter) return "C-" + key.toLowerCase(Locale.ROOT);
        if (alt && (letter || isAltDigitOrBracket(key) || isAltNamed(key))) return "M-" + key;
        return key;
    }

    private static boolean isAltDigitOrBracket(String key) {
        return key.length() == 1 && "0123456789[]".indexOf(key.charAt(0)) >= 0;
    }

    private static boolean isAltNamed(String key) {
        switch (key) {
            case "Enter":
            case "Escape":
            case "Tab":
            case "Space":
            case "BSpace":
            case "Up":
            case "Down":
            case "Left":
            case "Right":
                return true;
            default:
                return false;
        }
    }

    /**
     * The one character added at the end of the text between `before` and `after`, or "" for any other edit (a paste, a deletion,
     * a correction in the middle): only a lone typed character can become a chord.
     */
    static String typedChar(String before, String after) {
        if (after.length() != before.length() + 1 || !after.startsWith(before)) return "";
        return after.substring(after.length() - 1);
    }

    /** The arrow keys a drag of (dx, dy) pixels is worth: a partial step stays in the leftover. */
    static Steps padSteps(float dx, float dy, float step) {
        int nx = Math.max(-PAD_MAX_STEPS, Math.min(PAD_MAX_STEPS, (int) (dx / step)));
        int ny = Math.max(-PAD_MAX_STEPS, Math.min(PAD_MAX_STEPS, (int) (dy / step)));
        List<String> keys = new ArrayList<>();
        for (int i = 0; i < Math.abs(ny); i++) keys.add(ny < 0 ? "Up" : "Down");
        for (int i = 0; i < Math.abs(nx); i++) keys.add(nx < 0 ? "Left" : "Right");
        return new Steps(keys, dx - nx * step, dy - ny * step);
    }

    /** "C-d" reads "Control D" to a screen reader. */
    static String ctrlName(String key) {
        return "Control " + key.substring(2).toUpperCase(Locale.ROOT);
    }

    /** /api/panes/<id>/key for an agent's pane, /termkey for a shell. */
    static String path(String paneId, boolean shell) {
        return ComposeSend.path(paneId, shell ? "termkey" : "key");
    }

    static String keyBody(String key) {
        return "{\"key\":" + JSONObject.quote(key) + "}";
    }

    /** Punctuation typed as text, not as a key name. */
    static String textBody(String text) {
        return "{\"text\":" + JSONObject.quote(text) + "}";
    }

    /** A command line, which the server types and ends with Enter. */
    static String lineBody(String line) {
        return "{\"line\":" + JSONObject.quote(line) + "}";
    }

    /** The body of /open: the model is left out when none was typed. */
    static String openBody(String agent, String model) {
        String m = model == null ? "" : model.trim();
        return "{\"agent\":" + JSONObject.quote(agent) + (m.isEmpty() ? "" : ",\"model\":" + JSONObject.quote(m)) + "}";
    }
}
