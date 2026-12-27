package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONObject;

/** The pane's account read (GET /api/panes/<id>/account) kept fresh while the steward is open: the model and context for its line and the choices for its actions. */
final class PaneStewFeed {
    private static final long EVERY_MS = 20_000;

    private final Activity host;
    private final Runnable changed;
    private String id = "";
    private JSONObject data;
    private boolean loading;
    private boolean again;
    private long readAt;

    /** `changed` runs after each read has landed. */
    PaneStewFeed(Activity host, Runnable changed) {
        this.host = host;
        this.changed = changed;
    }

    /** The latest read of the pane being watched, or null before the first. */
    JSONObject data() {
        return data;
    }

    /** Reads again when the last read is older than 20 s. */
    void poll(String paneId, long now) {
        follow(paneId);
        if (!loading && now - readAt >= EVERY_MS) start();
    }

    /** Something just changed on the agent: reads again now, even when a read is on its way (it may predate the change). */
    void refresh(String paneId) {
        follow(paneId);
        if (loading) again = true;
        else start();
    }

    private void follow(String paneId) {
        if (paneId.equals(id)) return;
        id = paneId;
        data = null;
        readAt = 0;
    }

    private void start() {
        loading = true;
        String asked = id;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, PaneHeadHttp.path(asked, "account"))), (v, e) -> {
            loading = false;
            readAt = System.currentTimeMillis();
            if (v != null && asked.equals(id)) data = v;
            changed.run();
            if (again) {
                again = false;
                start();
            }
        });
    }
}
