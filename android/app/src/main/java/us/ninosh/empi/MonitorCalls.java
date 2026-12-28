package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.TextView;

import org.json.JSONObject;

/** The Monitor's writes: each runs in the background, shows what went wrong in `error`, and then has the page read the day again. */
final class MonitorCalls {
    private final Activity host;
    private final TextView error;
    private final Runnable reload;

    MonitorCalls(Activity host, TextView error, Runnable reload) {
        this.host = host;
        this.error = error;
        this.reload = reload;
    }

    void post(String path, String json) {
        post(new String[][] {{path, json}});
    }

    void post(String[]... calls) {
        Bg.run(host, () -> {
            for (String[] c : calls) NativeApi.post(host, c[0], c[1]);
            return "";
        }, (v, e) -> {
            error.setVisibility(e == null ? View.GONE : View.VISIBLE);
            if (e != null) error.setText(e instanceof NativeApi.Refusal ? e.getMessage() : "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage()));
            reload.run();
        });
    }

    void saveSettings(MonitorSettings s) {
        post(settingsCall(s));
    }

    /** A model typed in the settings is saved before the plan is written with it. */
    private String[][] withModel(MonitorSettings s, String[] call) {
        return s.modelChanged() ? new String[][] {settingsCall(s), call} : new String[][] {call};
    }

    private static String[] settingsCall(MonitorSettings s) {
        return new String[] {"/api/monitor/settings", s.json()};
    }

    void plan(MonitorSettings s) {
        post(withModel(s, new String[] {"/api/monitor/plan", "{}"}));
    }

    void auto(MonitorSettings s, boolean start) {
        String[] call = {"/api/monitor/auto", "{\"action\":\"" + (start ? "start" : "stop") + "\"}"};
        post(start ? withModel(s, call) : new String[][] {call});
    }

    void discuss(String text) {
        post("/api/monitor/plan/discuss", "{\"message\":" + JSONObject.quote(text) + "}");
    }
}
