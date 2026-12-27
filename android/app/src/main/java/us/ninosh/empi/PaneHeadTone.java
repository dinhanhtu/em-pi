package us.ninosh.empi;

/** The colour of a quota or context tone: calm text when fine, the palette's warn and bad otherwise. */
final class PaneHeadTone {
    private PaneHeadTone() {}

    static int color(Palette p, int tone) {
        return tone == PaneHeadFormat.BAD ? p.bad : tone == PaneHeadFormat.WARN ? p.warn : p.muted;
    }
}
