package us.ninosh.empi;

import android.content.Context;

import java.util.ArrayList;
import java.util.List;

/**
 * The count on the top bar's snooze moon: alerts a snooze held back since the Recent alerts screen was last opened (web
 * alertsSeen.ts). The rest were sent to the phone when they happened, so only held ones can have been missed.
 */
final class AlertsBadge {
    private static final String SEEN = "alerts-seen";
    /** The web reads the list once a minute for the same badge. */
    private static final long EVERY_MS = 60000;

    private List<AlertsLogic.Alert> alerts = new ArrayList<>();
    private long polledAt;

    /** Whether the list should be read again, and counts the read as started. */
    boolean due(long now) {
        if (now - polledAt < EVERY_MS) return false;
        polledAt = now;
        return true;
    }

    /** Keeps the last read; returns whether the count it gives changed. */
    boolean read(List<AlertsLogic.Alert> list, Context ctx) {
        int before = held(ctx);
        alerts = list;
        return held(ctx) != before;
    }

    int held(Context ctx) {
        return AlertsLogic.heldSince(alerts, Session.prefs(ctx).getLong(SEEN, 0));
    }

    /** Looking at the list is what clears the badge. */
    static void markSeen(Context ctx, long now) {
        Session.prefs(ctx).edit().putLong(SEEN, now).apply();
    }
}
