package us.ninosh.empi;

/** Text handed to the share sheet. An intent travels through Binder, which fails on a large payload, so it is cut. */
final class ShareText {
    static final int MAX = 100_000;

    private ShareText() {}

    /** The text to share: null when there is none, else at most {@link #MAX} characters, keeping the end (the newest lines). */
    static String clip(String text) {
        if (text == null || text.isEmpty()) return null;
        return text.length() <= MAX ? text : text.substring(text.length() - MAX);
    }
}
