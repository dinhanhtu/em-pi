package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

/**
 * What a pane with no agent offers when it is not a shell either (web OpenAgent): open omp, agy or claude in it with full permissions,
 * on the model typed (the agent's own default when none). `opened` runs once the server started the agent.
 */
final class PaneKeysOpenAgent {
    private static final String[] AGENTS = {"omp", "agy", "claude"};
    private static final String HINT = "omp takes a listed name (qwen, glm and deepseek are on the Alibaba Token Plan); claude takes sonnet, opus or haiku; agy its gemini names.";

    private final Activity host;
    private final String paneId;
    private final boolean nvim;
    private final Runnable opened;
    private final LinearLayout root;
    private Palette p;
    private BulkModelField field;
    private String model = "";
    private String error;
    private String opening;

    PaneKeysOpenAgent(Activity host, Palette p, String paneId, boolean nvim, Runnable opened) {
        this.host = host;
        this.p = p;
        this.paneId = paneId;
        this.nvim = nvim;
        this.opened = opened;
        root = UiKit.column(host);
        build();
    }

    View view() {
        return root;
    }

    /** The box and buttons hold their colours from construction: a new look builds them again with the model typed and any error shown. */
    void relook(Palette next) {
        p = next;
        build();
    }

    private void build() {
        root.removeAllViews();
        int pad = UiKit.dp(host, 12);
        root.setPadding(pad, UiKit.dp(host, 10), pad, UiKit.dp(host, 10));
        root.setBackground(UiKit.shape(host, p.surface, p.border, 1, 0));
        String where = nvim ? "in a toggleterm float" : "in this terminal";
        root.addView(UiKit.text(host, "No agent here. Open one with full permissions " + where + ":", 13, p.muted, false), UiKit.wide(host, 0));
        field = new BulkModelField(host, p, "Model (optional)", "the agent's own default", () -> model = field.value());
        field.set(model);
        field.enable(opening == null);
        root.addView(field.view, UiKit.wide(host, 8));
        root.addView(UiKit.text(host, HINT, 12, p.muted, false), UiKit.wide(host, 4));
        if (error != null) root.addView(UiKit.text(host, error, 13, p.bad, false), UiKit.wide(host, 6));
        LinearLayout buttons = UiKit.row(host);
        for (String agent : AGENTS) {
            Button b = UiKit.button(host, p, agent.equals(opening) ? "Opening\u2026" : agent, UiKit.PRIMARY, v -> open(agent));
            b.setTypeface(Typeface.MONOSPACE);
            b.setEnabled(opening == null);
            buttons.addView(b, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        }
        root.addView(buttons, UiKit.wide(host, 8));
    }

    private void open(String agent) {
        if (opening != null) return;
        String typed = model;
        opening = agent;
        error = null;
        build();
        Bg.run(host, () -> NativeApi.post(host, ComposeSend.path(paneId, "open"), PaneKeysLogic.openBody(agent, typed)), (v, e) -> {
            opening = null;
            error = e == null ? null : ComposeSend.error(e);
            build();
            if (e == null) opened.run();
        });
    }
}
