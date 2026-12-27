package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * One model for every omp or Claude Code pane the list shows (web/src/ui/BulkModel.tsx): the server types `/model <name>`
 * into each and answers per pane; a pane that is working is left alone. The chip goes in the chip row, the box and the
 * result in {@link #panel}, below it.
 */
final class BulkModelView {
    /** The "Model · N" chip; its holder stays the same view while the chip inside is made again for a new count or state. */
    final FrameLayout chip;
    final LinearLayout panel;
    private final Activity host;
    private final Palette p;
    private final Runnable onDone;
    private final BulkModelField field;
    private final Card card;
    private final LinearLayout box;
    private final TextView targets;
    private final TextView summary;
    private final android.widget.Button go;
    private List<PaneInfo> panes = new ArrayList<>();
    private boolean open;
    private boolean running;

    BulkModelView(Activity host, Palette p, Runnable onDone) {
        this.host = host;
        this.p = p;
        this.onDone = onDone;
        chip = new FrameLayout(host);
        panel = UiKit.column(host);
        box = UiKit.column(host);
        card = new Card(host);
        card.style(p, p.border, 0, false);
        card.body.addView(box);
        targets = UiKit.text(host, "", 13, p.muted, false);
        box.addView(targets);
        field = new BulkModelField(host, p, "Model for these panes", "their model now", this::draw);
        box.addView(field.view, UiKit.wide(host, 8));
        box.addView(UiKit.text(host, "Typed as /model <name> in each pane listed here. A pane that is working keeps its model: change it once idle.", 13, p.muted, false), UiKit.wide(host, 4));
        LinearLayout actions = UiKit.row(host);
        go = UiKit.button(host, p, "", UiKit.PRIMARY, v -> run());
        actions.addView(go);
        actions.addView(UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> {
            open = false;
            draw();
        }), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        box.addView(actions, UiKit.wide(host, 8));
        panel.addView(card, UiKit.wide(host, 8));
        summary = UiKit.text(host, "", 14, p.text, false);
        summary.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        summary.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 10), UiKit.dp(host, 12), UiKit.dp(host, 10));
        panel.addView(summary, UiKit.wide(host, 8));
        summary.setVisibility(View.GONE);
        draw();
    }

    /** The panes the list shows that take /model; the chip appears only while there are some. */
    void update(List<PaneInfo> visible) {
        List<PaneInfo> next = new ArrayList<>();
        for (PaneInfo pane : visible) if ("omp".equals(pane.agent) || "claude".equals(pane.agent)) next.add(pane);
        boolean same = next.size() == panes.size();
        panes = next;
        if (!same || chip.getChildCount() == 0) draw();
    }

    boolean any() {
        return !panes.isEmpty();
    }

    private void draw() {
        chip.removeAllViews();
        chip.addView(PaneListChips.chip(host, p, "Model \u00b7 " + panes.size(), open, v -> {
            open = !open;
            draw();
        }));
        card.setVisibility(open ? View.VISIBLE : View.GONE);
        StringBuilder names = new StringBuilder();
        for (PaneInfo pane : panes) names.append(names.length() == 0 ? "" : "\n").append(pane.title());
        targets.setText(names);
        int n = panes.size();
        go.setText(running ? "Changing\u2026" : "Change it on " + n + (n == 1 ? " pane" : " panes"));
        go.setEnabled(!running && !field.value().trim().isEmpty());
        field.enable(!running);
        summary.setVisibility(summary.getText().length() > 0 && !open ? View.VISIBLE : View.GONE);
    }

    private void run() {
        String model = field.value().trim();
        if (running || model.isEmpty()) return;
        running = true;
        summary.setText("");
        draw();
        JSONArray ids = new JSONArray();
        Map<String, String> titles = new HashMap<>();
        for (PaneInfo pane : panes) {
            ids.put(pane.id);
            titles.put(pane.id, pane.title());
        }
        Bg.run(host, () -> {
            JSONObject body = new JSONObject().put("model", model).put("panes", ids);
            return BulkModelLogic.summary(new JSONObject(NativeApi.post(host, "/api/panes/model", body.toString())).getJSONArray("results"), titles);
        }, (text, e) -> {
            running = false;
            if (text != null) {
                summary.setText(text);
                open = false;
                onDone.run();
            } else {
                summary.setText(e.getMessage() == null ? "" : e.getMessage());
            }
            draw();
        });
    }
}
