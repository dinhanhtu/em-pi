package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/** A failed run that ran into its agent's quota: one tap picks another agent the routine offers and runs the failed step again. */
final class RoutineAgentSwitch {
    private static final long LOOK_AGAIN_MS = 2_500;

    private RoutineAgentSwitch() {}

    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, Runnable reload) {
        if (c.agents == null) return;
        b.addView(UiKit.text(host, c.agents.current + " looks out of quota. Run it again with another agent:", 13, p.muted, false), UiKit.wide(host, 4));
        TextView error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        LinearLayout bar = UiKit.row(host);
        for (String agent : c.agents.others) {
            Button go = UiKit.button(host, p, "Retry with " + agent, UiKit.PLAIN, null);
            go.setOnClickListener(v -> start(host, c.name, agent, bar, go, error, reload));
            bar.addView(go, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
        }
        b.addView(bar, UiKit.wide(host, 4));
        b.addView(error, UiKit.wide(host, 2));
    }

    private static void start(Activity host, String name, String agent, LinearLayout bar, Button go, TextView error, Runnable reload) {
        for (int i = 0; i < bar.getChildCount(); i++) bar.getChildAt(i).setEnabled(false);
        go.setText("Starting\u2026");
        error.setVisibility(View.GONE);
        String base = "/api/routines/" + Uri.encode(name);
        String pick = "{\"key\":\"agent\",\"value\":" + JSONObject.quote(agent) + "}";
        Bg.run(host, () -> {
            NativeApi.post(host, base + "/option", pick);
            return NativeApi.post(host, base + "/retry", "{}");
        }, (res, e) -> {
            if (e == null) {
                // the engine takes a moment to write its first step; look again after it has
                bar.postDelayed(reload, LOOK_AGAIN_MS);
                return;
            }
            error.setText(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
            error.setVisibility(View.VISIBLE);
            go.setText("Retry with " + agent);
            for (int i = 0; i < bar.getChildCount(); i++) bar.getChildAt(i).setEnabled(true);
        });
    }
}
