package us.ninosh.empi;

/** How long to wait before reconnecting: 2 s, doubling to a minute. */
final class Backoff {
    private Backoff() {}

    static long delayMs(int failures) {
        int n = Math.max(0, Math.min(failures, 5));
        return Math.min(60_000L, 2_000L << n);
    }
}
