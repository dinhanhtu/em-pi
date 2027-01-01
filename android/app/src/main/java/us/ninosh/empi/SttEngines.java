package us.ninosh.empi;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Which voice engines the host offers and which one a mic uses (web/src/ui/MicButton.tsx does the same). */
final class SttEngines {
    /** The host's order of preference: the first it can run is the default. */
    private static final String[] ORDER = {"tinyasr", "whisper", "gemini"};
    private static final String[] BADGE = {"T", "W", "G"};
    private static final String[] NAME = {"tinyasr", "Whisper", "Gemini"};

    private final List<String> offered = new ArrayList<>();

    /** From the {@code engines} object of GET /api/stt; null (not asked yet, or the ask failed) offers nothing. */
    SttEngines(JSONObject engines) {
        for (String e : ORDER) if (engines != null && engines.optBoolean(e, false)) offered.add(e);
    }

    boolean any() {
        return !offered.isEmpty();
    }

    /** The switch between engines shows only when there is a choice. */
    boolean canSwitch() {
        return offered.size() > 1;
    }

    /** The chosen engine if the host runs it, else the first it does run; "" when it runs none. */
    String use(String chosen) {
        if (offered.contains(chosen)) return chosen;
        return offered.isEmpty() ? "" : offered.get(0);
    }

    /** The engine after the one in use, wrapping round. */
    String next(String chosen) {
        String now = use(chosen);
        return offered.isEmpty() ? "" : offered.get((offered.indexOf(now) + 1) % offered.size());
    }

    static String badge(String engine) {
        int i = indexOf(engine);
        return i < 0 ? "?" : BADGE[i];
    }

    static String name(String engine) {
        int i = indexOf(engine);
        return i < 0 ? engine : NAME[i];
    }

    private static int indexOf(String engine) {
        for (int i = 0; i < ORDER.length; i++) if (ORDER[i].equals(engine)) return i;
        return -1;
    }
}
