package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The events waiting to be sent: a batch goes at 20, and a batch that could not be sent goes back in front, up to 200 in all. */
final class UsageQueue {
    static final int FLUSH_AT = 20;
    static final int MAX_BATCH = 50;
    static final int KEEP = 200;

    /** What happened: `kind` is one of the server's view, dwell, tap, rage, error, apifail. */
    static final class Event {
        final long at;
        final String kind;
        final String label;
        final long ms;

        Event(long at, String kind, String label, long ms) {
            this.at = at;
            this.kind = kind;
            this.label = label;
            this.ms = ms;
        }
    }

    private final List<Event> events = new ArrayList<>();

    /** True when enough are waiting to send. */
    synchronized boolean add(Event e) {
        if (events.size() >= KEEP) events.remove(0);
        events.add(e);
        return events.size() >= FLUSH_AT;
    }

    synchronized List<Event> take() {
        int n = Math.min(MAX_BATCH, events.size());
        List<Event> batch = new ArrayList<>(events.subList(0, n));
        events.subList(0, n).clear();
        return batch;
    }

    synchronized void putBack(List<Event> batch) {
        events.addAll(0, batch);
        if (events.size() > KEEP) events.subList(KEEP, events.size()).clear();
    }

    synchronized void clear() {
        events.clear();
    }

    /** The body of POST /api/usage. */
    static String json(List<Event> batch) {
        try {
            JSONArray list = new JSONArray();
            for (Event e : batch) {
                JSONObject o = new JSONObject().put("t", e.at).put("k", e.kind).put("l", e.label);
                if (e.ms > 0) o.put("ms", e.ms);
                list.put(o);
            }
            return new JSONObject().put("events", list).toString();
        } catch (JSONException e) {
            // only a NaN number can fail, and none is put here
            throw new IllegalStateException(e);
        }
    }
}
