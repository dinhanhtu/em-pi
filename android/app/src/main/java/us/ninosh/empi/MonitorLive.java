package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONException;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** What the Monitor page reads each poll beside the day and the plan: the panes' live activity, and the Send options kept for each pane of the plan. */
final class MonitorLive {
    private final Map<String, MonitorSendBox> boxes = new HashMap<>();

    /** The day, the plan and the pane list as the server sent them. */
    static String[] load(Activity host) throws IOException {
        return new String[] {NativeApi.get(host, "/api/monitor"), NativeApi.get(host, "/api/monitor/plan"), panes(host)};
    }

    /** The activity strips are a bonus: without the pane list the page still shows the day. */
    private static String panes(Activity host) {
        try {
            return NativeApi.get(host, "/api/panes");
        } catch (IOException unreachable) {
            return "[]";
        }
    }

    static Map<String, PaneInfo> byId(String json) {
        Map<String, PaneInfo> out = new HashMap<>();
        try {
            for (PaneInfo i : PaneInfo.parse(json)) out.put(i.id, i);
        } catch (JSONException notPanes) {
            // no strips this time
        }
        return out;
    }

    /** One per pane and plan, so a new plan starts clean. */
    MonitorSendBox box(Activity host, Palette p, String paneId, long madeAt) {
        String key = paneId + "|" + madeAt;
        MonitorSendBox b = boxes.get(key);
        if (b == null) {
            b = new MonitorSendBox(host, p, paneId);
            boxes.put(key, b);
        }
        return b;
    }

    void clear() {
        boxes.clear();
    }
}
