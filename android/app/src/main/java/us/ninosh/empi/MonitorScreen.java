package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
    }

    private final Hooks hooks;
    private final Handler soon = new Handler(Looper.getMainLooper());
    private final MonitorLive extras = new MonitorLive();
    private MonitorLogic.Day day;
    private MonitorPlan.State plan;
    private Map<String, PaneInfo> live = new HashMap<>();
    private String raw = "";
    private String drawn = "";
    private boolean polled;
    private boolean settingsOpen;
    private boolean moreOpen;
    private TextView error;
    private LinearLayout results;
    private MonitorTalk talk;
    private MonitorSettings settings;
    private MonitorCalls calls;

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
        LinearLayout.LayoutParams title = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        title.weight = 1;
        bar.addView(UiKit.text(host, "Monitor", 18, p.text, true), title);
        // the Stats link folds behind one chip, as on the Panes list
        Button more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        Button stats = UiKit.button(host, p, "Open Stats: resources, tokens and quota", UiKit.PLAIN, v -> hooks.openStats());
        stats.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            stats.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 0));
        column.addView(stats, UiKit.wide(host, 6));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 6));
        talk = new MonitorTalk(host, p, this::discuss);
        calls = new MonitorCalls(host, error, () -> {
            raw = "";
            refresh();
        });
        settings = new MonitorSettings(host, p, () -> calls.saveSettings(settings), this::toggleSettings, ids -> calls.post("/api/monitor/panes", MonitorPlanEdit.scopeJson(ids)));
        extras.clear();
        drawn = "";
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> MonitorLive.load(host), (bodies, e) -> {
            String body = bodies == null ? "" : bodies[0] + "\n" + bodies[1] + "\n" + bodies[2];
            if (bodies != null && !body.equals(raw)) {
                try {
                    day = MonitorLogic.parse(bodies[0]);
                    plan = MonitorPlan.parse(bodies[1]);
                    live = MonitorLive.byId(bodies[2]);
                    raw = body;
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
        settings.busy(busy);
        String key = raw + "|" + now / 60000;
        // a poll must not rebuild the page under a keyboard that is open
        if (key.equals(drawn) || fromPoll && host.getCurrentFocus() instanceof EditText) return;
        drawn = key;
        settings.update(plan.settings, day.panes);
        results.removeAllViews();
        results.addView(UiKit.text(host, MonitorLogic.head(day), 13, p.text, true));
        if (!day.failedBoards.isEmpty()) results.addView(UiKit.text(host, "Could not read the boards of " + String.join(", ", day.failedBoards) + ".", 12, p.muted, false), UiKit.wide(host, 4));
        results.addView(UiKit.text(host, "To settle today", 16, p.text, true), UiKit.wide(host, 14));
        if (day.issues.isEmpty()) results.addView(UiKit.text(host, "Nothing needs you.", 13, p.muted, false), UiKit.wide(host, 4));
        for (MonitorLogic.Issue i : day.issues) results.addView(MonitorIssueRow.build(host, p, i, hooks::openPane), UiKit.wide(host, 6));
        results.addView(MonitorPlanView.build(host, p, plan, now, this), UiKit.wide(host, 14));
        results.addView(UiKit.text(host, "Projects", 16, p.text, true), UiKit.wide(host, 14));
        for (MonitorLogic.Project pr : day.projects) results.addView(MonitorProjectCard.build(host, p, pr, day, live, now, hooks::openPane), UiKit.wide(host, 6));
    }

    /** Draws the page again from what it already has. */
    private void again() {
        drawn = "";
        render();
    }

    @Override
    public void planNow() {
        calls.plan(settings);
    }

    @Override
    public void auto(boolean start) {
        calls.auto(settings, start);
    }

    @Override
    public void edit(MonitorPlan.Line line, String field) {
        calls.post("/api/monitor/plan/line", MonitorPlanEdit.lineJson(line.index, field));
    }

    @Override
    public void send(MonitorPlan.Work work, String planDay) {
        box(work.paneId).send(work, planDay, this::again);
    }

    @Override
    public List<MonitorLogic.Pane> panes() {
        return day.panes;
    }

    @Override
    public MonitorSendBox box(String paneId) {
        return extras.box(host, p, paneId, plan.plan.madeAt);
    }

    @Override
    public void toggleSettings() {
        settingsOpen = !settingsOpen;
        again();
    }

    @Override
    public View settings() {
        return settingsOpen ? settings.view : null;
    }

    @Override
    public View talk() {
        return talk.view;
    }

    private void discuss() {
        String text = talk.text();
        if (text.isEmpty()) return;
        calls.discuss(text);
        talk.clear();
    }
}
