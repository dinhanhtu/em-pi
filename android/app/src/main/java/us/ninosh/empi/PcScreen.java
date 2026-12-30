package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.io.IOException;
import java.util.List;

/**
 * This PC: the dashboard's pcnode panel as a native page (web PcNode.tsx is only that panel in a frame). It reaches the
 * sidecar through the dashboard's /pcnode proxy, so the sign-in the app already has is all it needs.
 */
final class PcScreen extends PollingScreen {
    private static final long PERIOD_MS = 5000;
    /** One system read costs the PC about two seconds of sampling, so it is asked for less often than the levels. */
    private static final long SYSTEM_MS = 10000;

    interface Hooks {
        void back();
    }

    /** A change the person made: it is sent, the answer checked, and the page read again. */
    interface Write {
        void put(String path, String body);

        void post(String path, String body);

        /** `done` runs when the answer is in, a refusal or not, for a button that waits on a slow write. */
        void post(String path, String body, Runnable done);
    }

    private final Hooks hooks;
    private TextView error;
    private TextView system;
    private PcScreenCard shot;
    private PcLevelsCard levels;
    private PcCaptureCard capture;
    private PcLockCard lockCard;
    private PcPhonesCard phonesCard;
    private PcLogic.State state;
    private PcLogic.Lock lock;
    private PcPhones phones;
    private boolean lockKnown;
    private List<String> systemLines;
    private long systemAt;
    private boolean systemBusy;

    PcScreen(Activity host, Palette p, Hooks hooks) {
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
        bar.addView(UiKit.text(host, "This PC", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        Write write = new Write() {
            @Override
            public void put(String path, String body) {
                send(true, path, body, null);
            }

            @Override
            public void post(String path, String body) {
                send(false, path, body, null);
            }

            @Override
            public void post(String path, String body, Runnable done) {
                send(false, path, body, done);
            }
        };
        shot = new PcScreenCard(host, p, card(), this::say);
        levels = new PcLevelsCard(host, p, card(), card(), write);
        capture = new PcCaptureCard(host, p, card(), this::say);
        lockCard = new PcLockCard(host, p, card(), write);
        phonesCard = new PcPhonesCard(host, p, card(), write);
        Card sys = card();
        sys.body.addView(UiKit.text(host, "System", 16, p.text, true));
        system = UiKit.text(host, "Reading\u2026", 13, p.text, false);
        sys.body.addView(system, UiKit.wide(host, 4));
    }

    private Card card() {
        Card c = new Card(host);
        c.style(p, p.accent, 0f, false);
        column.addView(c, UiKit.wide(host, 10));
        return c;
    }

    private void say(String problem) {
        error.setText(problem == null ? "" : problem);
        error.setVisibility(problem == null ? View.GONE : View.VISIBLE);
    }

    private void send(boolean put, String path, String body, Runnable done) {
        Bg.run(host, () -> put ? NativeApi.put(host, path, body) : NativeApi.post(host, path, body), (answer, e) -> {
            if (done != null) done.run();
            say(e == null ? null : PcLogic.words(e));
            refresh();
        });
    }

    @Override
    protected void fetch() {
        shot.tick();
        Bg.run(host, () -> new String[] {NativeApi.get(host, "/pcnode/api/state"), lockBody()}, (bodies, e) -> {
            if (bodies != null) {
                try {
                    state = PcLogic.parseState(bodies[0]);
                    lockKnown = bodies[1] != null;
                    lock = lockKnown ? PcLogic.parseLock(bodies[1]) : null;
                    phones = lockKnown ? PcPhones.parse(bodies[1]) : null;
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The PC's answer was not understood.", 0));
                    return;
                }
                render();
            }
            finished(e);
            if (e == null) readSystem();
        });
    }

    /** Null when this pcnode has no lock card; any other failure ends the read like the levels would. */
    private String lockBody() throws IOException {
        try {
            return NativeApi.get(host, "/pcnode/api/lock");
        } catch (NativeApi.Refusal r) {
            if (r.status == 404) return null;
            throw r;
        }
    }

    private void readSystem() {
        long now = System.currentTimeMillis();
        if (systemBusy || now - systemAt < SYSTEM_MS) return;
        systemBusy = true;
        systemAt = now;
        Bg.run(host, () -> PcLogic.systemLines(NativeApi.get(host, "/pcnode/api/system")), (lines, e) -> {
            systemBusy = false;
            systemLines = lines;
            if (e != null) system.setText(PcLogic.words(e));
            else system.setText(lines.isEmpty() ? "No reading yet." : String.join("\n", lines));
        });
    }

    @Override
    protected void render() {
        if (state == null) return;
        levels.show(state);
        capture.hasCamera(state.camera);
        lockCard.show(lockKnown ? lock : null);
        phonesCard.show(lockKnown ? phones : null);
        if (systemLines != null && !systemLines.isEmpty()) system.setText(String.join("\n", systemLines));
    }
}
