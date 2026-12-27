package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;

/**
 * One report or answer from the steward and its follow-up (web/src/ui/useSteward.ts): POST starts a job on the server, which
 * is read once a second until it is done, failed, or 100 s have passed. A newer request or {@link #stop} drops an older one.
 */
final class StewardJob {
    private static final long POLL_MS = 1000;
    private static final long GIVE_UP_MS = 100_000;

    /** A message the steward proposes to pass on to an agent; nothing is sent until the person approves each. */
    static final class Send {
        final String paneId;
        final String name;
        final String text;

        Send(String paneId, String name, String text) {
            this.paneId = paneId;
            this.name = name;
            this.text = text;
        }
    }

    static final class Report {
        /** "idle", "working", "done" or "failed". */
        final String state;
        final String text;
        final String error;
        /** When it was written (ms), or 0. */
        final long at;
        /** What was asked; "" for the plain report. */
        final String asked;
        final List<Send> sends;
        /** Projects the question named that have no agent open: each is a card that opens one on a tap. */
        final List<String> opens;

        Report(String state, String text, String error, long at, String asked, List<Send> sends, List<String> opens) {
            this.state = state;
            this.text = text;
            this.error = error;
            this.at = at;
            this.asked = asked;
            this.sends = sends;
            this.opens = opens;
        }

        static final Report NONE = new Report("idle", "", null, 0, "", Collections.emptyList(), Collections.emptyList());

        boolean working() {
            return "working".equals(state);
        }
    }

    private final Activity host;
    private final String endpoint;
    private final Consumer<Report> shown;
    private Report report = Report.NONE;
    private int gen;

    /** `shown` hears every change of the report, on the main thread. */
    StewardJob(Activity host, String endpoint, Consumer<Report> shown) {
        this.host = host;
        this.endpoint = endpoint;
        this.shown = shown;
    }

    Report report() {
        return report;
    }

    private void set(Report r) {
        report = r;
        shown.accept(r);
    }

    /** Leaving the screen: a poll still running ends without showing anything. */
    void stop() {
        gen++;
    }

    /** Shows a result that needed no model: a command sent on, or one ready to send. */
    void show(String asked, String text, List<Send> sends) {
        gen++;
        set(new Report("done", text, null, System.currentTimeMillis(), asked, sends, Collections.emptyList()));
    }

    void fail(String asked, String error) {
        gen++;
        set(new Report("failed", "", error, 0, asked, Collections.emptyList(), Collections.emptyList()));
    }

    /** Asks for a report ("" for the plain one) or an answer; `done` gets the text, or null when it failed or was dropped. */
    void run(String ask, String model, String focus, Consumer<String> done) {
        int mine = ++gen;
        set(new Report("working", report.text, null, report.at, ask, Collections.emptyList(), Collections.emptyList()));
        Bg.run(host, () -> {
            JSONObject body = new JSONObject().put("ask", ask).put("focus", focus);
            if (!model.isEmpty()) body.put("model", model);
            String id = new JSONObject(NativeApi.post(host, endpoint, body.toString())).getString("id");
            long until = System.currentTimeMillis() + GIVE_UP_MS;
            while (gen == mine && System.currentTimeMillis() < until) {
                Thread.sleep(POLL_MS);
                if (gen != mine) return null;
                JSONObject j = new JSONObject(NativeApi.get(host, "/api/steward/" + id));
                String state = j.optString("state");
                if ("done".equals(state)) return j;
                if ("failed".equals(state)) throw new IOException(j.optString("error", "The steward could not answer."));
            }
            if (gen == mine) throw new IOException("The steward took too long.");
            return null;
        }, (j, e) -> {
            if (gen != mine) {
                done.accept(null);
                return;
            }
            if (j == null) {
                set(new Report("failed", "", e == null ? "The steward could not answer." : e.getMessage(), 0, ask, Collections.emptyList(), Collections.emptyList()));
                done.accept(null);
                return;
            }
            String text = j.optString("text", "");
            set(new Report("done", text, null, System.currentTimeMillis(), ask, sends(j.optJSONArray("sends")), strings(j.optJSONArray("opens"))));
            done.accept(text);
        });
    }

    private static List<Send> sends(JSONArray a) {
        List<Send> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject s = a.optJSONObject(i);
            if (s != null && PaneIds.valid(s.optString("paneId"))) out.add(new Send(s.optString("paneId"), s.optString("name"), s.optString("text")));
        }
        return out;
    }

    private static List<String> strings(JSONArray a) {
        List<String> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        return out;
    }
}
