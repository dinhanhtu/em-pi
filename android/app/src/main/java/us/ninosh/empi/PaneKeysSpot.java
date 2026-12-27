package us.ninosh.empi;

/** Where the floating key pad was left (web `pane-key-pad-at:<pane>`, "dx,dy" from its resting place) and keeping it on the screen. */
final class PaneKeysSpot {
    static final String KEY = "pane-key-pad-at:";

    private PaneKeysSpot() {}

    /** The saved "dx,dy"; anything unreadable is the resting place. */
    static int[] parse(String saved) {
        String[] parts = saved == null ? new String[0] : saved.split(",");
        if (parts.length != 2) return new int[] {0, 0};
        try {
            return new int[] {Integer.parseInt(parts[0].trim()), Integer.parseInt(parts[1].trim())};
        } catch (NumberFormatException e) {
            return new int[] {0, 0};
        }
    }

    static String pack(int dx, int dy) {
        return dx + "," + dy;
    }

    /** `pos` for something `size` long, kept inside [lo, hi]; one too long for the room sits at `lo`. */
    static int clamp(int pos, int size, int lo, int hi) {
        return Math.max(lo, Math.min(pos, hi - size));
    }
}
