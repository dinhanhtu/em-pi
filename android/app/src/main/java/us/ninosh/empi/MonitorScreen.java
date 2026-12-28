package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;


/** The whole day on one page: the panes' state, what needs the person, tomorrow's plan with Send, and the projects (web Monitor.tsx). */
final class MonitorScreen extends PollingScreen implements MonitorPlanView.Actions {
    private static final long PERIOD_MS = 10000;
    /** While a plan is being written or an auto run goes, the answer is worth fetching sooner. */
    private static final long BUSY_MS = 3000;

    interface Hooks {
        void back();

        void openPane(String id);

        /** The Stats screen: resources, tokens and quota. */
        void openStats();

        /** The dashboard's Monitor page, for what this screen leaves there. */
        void openWeb();
    }

    private final Hooks hooks;
    private final Handler soon = new Handler(Looper.getMainLooper());
    private MonitorLogic.Day day;
    private MonitorPlan.State plan;
    private String raw = "";
    private String drawn = "";
    private boolean polled;
    private TextView error;
    private LinearLayout results;
    private MonitorTalk talk;

    MonitorScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        bar.addView(UiKit.text(host, "Monitor", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 6));
        talk = new MonitorTalk(host, p, this::discuss);
        drawn = "";
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> new String[] {NativeApi.get(host, "/api/monitor"), NativeApi.get(host, "/api/monitor/plan")}, (bodies, e) -> {
            if (bodies != null && !(bodies[0] + "\n" + bodies[1]).equals(raw)) {
                try {
                    day = MonitorLogic.parse(bodies[0]);
                    plan = MonitorPlan.parse(bodies[1]);
                    raw = bodies[0] + "\n" + bodies[1];
                    polled = true;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
            soon.removeCallbacksAndMessages(null);
            if (plan != null && plan.busy()) soon.postDelayed(this::refresh, BUSY_MS);
        });
    }

    @Override
    protected void render() {
        boolean fromPoll = polled;
        polled = false;
        if (day == null || plan == null) {
            results.removeAllViews();
            results.addView(PaneTxFoot.note(host, "Loading the day\u2026", p.muted));
            return;
        }
        long now = System.currentTimeMillis();
        boolean busy = plan.busy();
        talk.busy(busy);
        String key = raw + "|" + now / 60000;
        // a poll must not rebuild the page under a keyboard that is open
        if (key.equals(drawn) || fromPoll && host.getCurrentFocus() instanceof EditText) return;
        drawn = key;
        results.removeAllViews();
        results.addView(UiKit.text(host, MonitorLogic.head(day), 13, p.text, true));
        if (!day.failedBoards.isEmpty()) results.addView(UiKit.text(host, "Could not read the boards of " + String.join(", ", day.failedBoards) + ".", 12, p.muted, false), UiKit.wide(host, 4));
        results.addView(UiKit.text(host, "To settle today", 16, p.text, true), UiKit.wide(host, 14));
        if (day.issues.isEmpty()) results.addView(UiKit.text(host, "Nothing needs you.", 13, p.muted, false), UiKit.wide(host, 4));
        for (MonitorLogic.Issue i : day.issues) results.addView(issue(i), UiKit.wide(host, 6));
        results.addView(MonitorPlanView.build(host, p, plan, now, this, talk.view), UiKit.wide(host, 14));
        results.addView(UiKit.text(host, "Projects", 16, p.text, true), UiKit.wide(host, 14));
        for (MonitorLogic.Project pr : day.projects) results.addView(MonitorProjectCard.build(host, p, pr, day, now, hooks::openPane), UiKit.wide(host, 6));
        results.addView(UiKit.text(host, "Resources, tokens and quota", 16, p.text, true), UiKit.wide(host, 14));
        results.addView(UiKit.button(host, p, "Open Stats", UiKit.PLAIN, v -> hooks.openStats()), UiKit.wide(host, 6));
    }

    private View issue(MonitorLogic.Issue i) {
        LinearLayout card = UiKit.row(host);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setBackground(UiKit.shape(host, p.surface, i.high ? p.bad : p.border, 1, 12));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        card.setMinimumHeight(UiKit.dp(host, 48));
        card.addView(UiKit.text(host, i.text, 14, p.text, false));
        if (PaneIds.valid(i.paneId)) {
            card.setClickable(true);
            card.setContentDescription("Open the pane: " + i.text);
            card.setOnClickListener(v -> hooks.openPane(i.paneId));
        }
        return card;
    }

    @Override
    public void planNow() {
        post("/api/monitor/plan", "{}");
    }

    @Override
    public void auto(boolean start) {
        post("/api/monitor/auto", "{\"action\":\"" + (start ? "start" : "stop") + "\"}");
    }

    @Override
    public void skip(MonitorPlan.Line line, boolean skip) {
        post("/api/monitor/plan/line", "{\"index\":" + line.index + ",\"skip\":" + skip + "}");
    }

    @Override
    public void send(MonitorPlan.Work work, String planDay) {
        String question = "Type this day's plan into " + work.pane + "?";
        new AlertDialog.Builder(host).setMessage(question)
            .setPositiveButton("Send", (dlg, w) -> {
                String text = MonitorPlanText.sendText(work, MonitorPlanText.dayLabel(planDay));
                try {
                    post("/api/panes/" + Uri.encode(work.paneId) + "/reply", new JSONObject().put("text", text).toString());
                } catch (JSONException impossible) {
                    // a string put into an object cannot fail to encode
                }
            })
            .setNegativeButton("Cancel", null).show();
    }

    @Override
    public void openWeb() {
        hooks.openWeb();
    }

    private void discuss() {
        String text = talk.text();
        if (text.isEmpty()) return;
        try {
            post("/api/monitor/plan/discuss", new JSONObject().put("message", text).toString());
            talk.clear();
        } catch (JSONException impossible) {
            // a string put into an object cannot fail to encode
        }
    }

    private void post(String path, String json) {
        Bg.run(host, () -> NativeApi.post(host, path, json), (v, e) -> {
            error.setVisibility(e == null ? View.GONE : View.VISIBLE);
            if (e != null) error.setText(e instanceof NativeApi.Refusal ? e.getMessage() : "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage()));
            raw = "";
            refresh();
        });
    }
}
