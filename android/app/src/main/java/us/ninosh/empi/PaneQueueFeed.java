package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The messages waiting to be sent, for every pane (GET /api/queued), read once for all the cards: about every 10 s, every 3 s
 * while one of the cards has its Later panel open. A card asks with {@link #refresh} as it updates and listens for the answer.
 */
final class PaneQueueFeed {
    /** One waiting message; `pictures` counts its files. */
    static final class Item {
        final String id;
        final String paneId;
        final String text;
        final int pictures;
        final long notBefore;
        final long createdAt;

        Item(String id, String paneId, String text, int pictures, long notBefore, long createdAt) {
            this.id = id;
            this.paneId = paneId;
            this.text = text;
            this.pictures = pictures;
            this.notBefore = notBefore;
            this.createdAt = createdAt;
        }
    }

    private static final long SHUT_MS = 10_000;
    private static final long OPEN_MS = 3_000;
    private static final List<Runnable> LISTENERS = new ArrayList<>();
    private static List<Item> items = new ArrayList<>();
    private static String error;
    private static long lastAt;
    private static boolean loading;

    private PaneQueueFeed() {}

    /** The items of a response; one that is damaged is left out. */
    static List<Item> parse(String json) throws JSONException {
        JSONArray all = new JSONObject(json).getJSONArray("items");
        List<Item> out = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null || !(o.opt("id") instanceof String) || !(o.opt("paneId") instanceof String) || !(o.opt("text") instanceof String)) continue;
            out.add(new Item(o.getString("id"), o.getString("paneId"), o.getString("text"), o.optInt("pictures", 0), o.optLong("notBefore", 0), o.optLong("createdAt", 0)));
        }
        return out;
    }

    static synchronized List<Item> of(String paneId) {
        List<Item> out = new ArrayList<>();
        for (Item q : items) if (q.paneId.equals(paneId)) out.add(q);
        return out;
    }

    /** Why the last read failed, or null. */
    static synchronized String error() {
        return error;
    }

    static void listen(Runnable l) {
        LISTENERS.add(l);
    }

    static void unlisten(Runnable l) {
        LISTENERS.remove(l);
    }

    /** Reads again if the last read is older than the interval (shorter when a panel is `open`); `force` skips the wait. */
    static void refresh(Activity host, long now, boolean open, boolean force) {
        synchronized (PaneQueueFeed.class) {
            // A read whose activity died never reports back; after 30 s it no longer blocks the next.
            if ((loading && now - lastAt < 30_000) || (!force && now - lastAt < (open ? OPEN_MS : SHUT_MS))) return;
            loading = true;
            lastAt = now;
        }
        Bg.run(host, () -> parse(NativeApi.get(host, "/api/queued")), (list, e) -> {
            synchronized (PaneQueueFeed.class) {
                loading = false;
                if (e == null) items = list;
                error = e == null ? null : e.getMessage();
            }
            for (Runnable l : new ArrayList<>(LISTENERS)) l.run();
        });
    }
}
