package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Supplier;

/**
 * The router chip and its proposal card on the steward box (web/src/ui/StewardRoute.tsx): one tap asks the host's small model
 * where the typed message belongs, the card proposes, and only Confirm acts, through the send and open routes that already exist.
 * While the host model server is down nothing shows.
 */
final class StewardRoute {
    /** The Route button, for the ask row. */
    final Button button;
    /** The proposal, for under the row. */
    final LinearLayout panel;
    private final Activity host;
    private final Palette p;
    private final Supplier<String> question;
    private final Consumer<String> openPane;
    private boolean up;
    private boolean busy;
    private boolean disabled;
    private StewardRouteLogic.Proposal proposal;
    private String routed = "";
    private String outcome;
    private String notice;

    StewardRoute(Activity host, Palette p, Supplier<String> question, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.question = question;
        this.openPane = openPane;
        button = UiKit.button(host, p, "Route", UiKit.PLAIN, v -> route());
        button.setBackground(null); // flat: it sits inside the question box
        button.setVisibility(View.GONE);
        panel = UiKit.column(host);
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/router/status")).optBoolean("up"), (ok, e) -> {
            up = ok != null && ok;
            draw();
        });
    }

    /** The router's one-line health, for the settings; "router down (unreachable)" when it cannot be read. */
    static void health(Activity host, Consumer<String> line) {
        Bg.run(host, () -> StewardRouteLogic.healthLine(new JSONObject(NativeApi.get(host, "/api/router/status"))),
                (s, e) -> line.accept(s != null ? s : StewardRouteLogic.healthLine(downStatus())));
    }

    private static JSONObject downStatus() {
        try {
            return new JSONObject().put("up", false).put("lastError", "unreachable");
        } catch (org.json.JSONException e) {
            return new JSONObject();
        }
    }

    /** Call when the question text or the working state changes. */
    void refresh(boolean disabled) {
        this.disabled = disabled;
        button.setEnabled(!disabled && !busy && !question.get().trim().isEmpty());
    }

    private void draw() {
        refresh(disabled);
        button.setVisibility(up && proposal == null ? View.VISIBLE : View.GONE);
        button.setText(busy ? "Routing\u2026" : "Route");
        panel.removeAllViews();
        if (notice != null) panel.addView(UiKit.text(host, notice, 13, p.muted, false), UiKit.wide(host, 6));
        if (proposal == null || !"proposed".equals(proposal.state)) return;
        List<String> args = "confirm".equals(proposal.danger) ? StewardRouteLogic.displayArgs(proposal) : new ArrayList<>();
        String forwarded = "";
        try {
            StewardRouteLogic.Exec x = StewardRouteLogic.execRequest(proposal, routed);
            if (x != null && x.body != null && proposal.decision != null && "forward".equals(proposal.decision.optString("do"))) forwarded = x.body.optString("text", routed);
        } catch (org.json.JSONException ignored) {
            // a decision that cannot be run has no text to show; Confirm says why
        }
        String line = (args.isEmpty() ? "" : String.join("  ", args) + (forwarded.isEmpty() ? "" : "\n")) + forwarded;
        panel.addView(StewardCardBox.build(host, p, proposal.label == null ? "Routing proposal" : proposal.label, line, outcome, StewardCardBox.NOTE_BAD,
                outcome == null ? (busy ? "Working\u2026" : "Confirm") : null, !busy, this::confirm, this::cancel));
    }

    private void route() {
        busy = true;
        outcome = null;
        notice = null;
        proposal = null;
        routed = question.get().trim();
        draw();
        Bg.run(host, () -> new StewardRouteLogic.Proposal(new JSONObject(NativeApi.post(host, "/api/router", new JSONObject().put("text", routed).toString()))), (pr, e) -> {
            busy = false;
            if (pr == null) {
                notice = e.getMessage();
            } else if (!"proposed".equals(pr.state)) {
                notice = StewardRouteLogic.reasonLine(pr);
                if ("off".equals(pr.state) && "down".equals(pr.reason)) up = false;
            } else {
                proposal = pr;
            }
            draw();
        });
    }

    private void confirm() {
        StewardRouteLogic.Proposal pr = proposal;
        busy = true;
        draw();
        Bg.run(host, () -> {
            JSONArray live = new JSONArray(NativeApi.get(host, "/api/panes"));
            List<String> ids = new ArrayList<>();
            for (int i = 0; i < live.length(); i++) ids.add(live.getJSONObject(i).optString("paneId"));
            String refusal = StewardRouteLogic.refusalFor(pr, ids);
            if (refusal != null) return new String[] {refusal, null}; // the target vanished: nothing is typed anywhere
            StewardRouteLogic.Exec x = StewardRouteLogic.execRequest(pr, routed);
            if (x == null) return new String[] {StewardRouteLogic.reasonLine(pr), null};
            NativeApi.post(host, "/api/router/confirm", StewardRouteLogic.confirmBody(pr.id, pr.decision).toString());
            if ("GET".equals(x.method)) NativeApi.get(host, x.url);
            else NativeApi.post(host, x.url, x.body == null ? "{}" : x.body.toString());
            switch (x.kind) {
                case "doc": return new String[] {"Opened " + x.doc + ".", x.pane};
                case "send": return new String[] {"Sent.", null};
                case "open": return new String[] {"Opening the project\u2026", null};
                default: return new String[] {"Called.", null};
            }
        }, (r, e) -> {
            busy = false;
            outcome = r != null ? r[0] : e.getMessage();
            draw();
            if (r != null && r[1] != null) openPane.accept(r[1]);
        });
    }

    private void cancel() {
        StewardRouteLogic.Proposal pr = proposal;
        Bg.run(host, () -> {
            try {
                NativeApi.post(host, "/api/router/confirm", StewardRouteLogic.confirmBody(pr == null ? "" : pr.id, null).toString());
            } catch (java.io.IOException ignored) {
                // a cancel the server did not hear leaves its proposal to expire
            }
            return Boolean.TRUE;
        }, (v, e) -> { });
        proposal = null;
        outcome = null;
        draw();
    }
}
