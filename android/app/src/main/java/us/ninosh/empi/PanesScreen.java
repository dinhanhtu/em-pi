package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/** The phone dashboard's Panes list (mobile/web/src/views/PaneList.tsx) as a native screen: the panes that wait for you come first. */
final class PanesScreen extends PollingScreen implements PaneCard.Callbacks {
    private static final long PERIOD_MS = 3000;

    private static final class Snapshot {
        final List<PaneInfo> panes;
        final Map<String, ApprovalInfo> approvals;

        Snapshot(List<PaneInfo> panes, Map<String, ApprovalInfo> approvals) {
            this.panes = panes;
            this.approvals = approvals;
        }
    }

    private final Consumer<String> openPane;
    private final Map<String, PaneCard> cards = new HashMap<>();
    private List<PaneInfo> panes = new ArrayList<>();
    private Map<String, ApprovalInfo> approvals = new HashMap<>();
    private boolean loaded;
    private String query = "";
    private boolean showAll;
    private LinearLayout list;
    private List<String> order;
    private TextView count;
    private TextView empty;
    private final Runnable badgeChanged;

    PanesScreen(Activity host, Palette p, Consumer<String> openPane, Runnable badgeChanged) {
        super(host, p, PERIOD_MS);
        this.openPane = openPane;
        this.badgeChanged = badgeChanged;
        build();
    }

    @Override
    int badge() {
        return PaneOrder.waiting(panes);
    }

    @Override
    protected void header() {
        EditText search = UiKit.field(host, p, "Search panes", false);
        search.setSingleLine();
        search.setText(query);
        search.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                query = s.toString();
                render();
            }
        });
        column.addView(search, UiKit.wide(host, 4));

        LinearLayout bar = UiKit.row(host);
        count = UiKit.text(host, "", 14, p.muted, true);
        bar.addView(count, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Button all = UiKit.button(host, p, showAll ? "All panes" : "Agents only", UiKit.PLAIN, null);
        all.setOnClickListener(v -> {
            showAll = !showAll;
            all.setText(showAll ? "All panes" : "Agents only");
            render();
        });
        bar.addView(all);
        bar.addView(UiKit.button(host, p, "Refresh", UiKit.PLAIN, v -> refresh()), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 8));

        // a build only happens for a new look: the old cards carry the old colours, so they are made again by the next render
        if (list != null) list.removeAllViews();
        cards.clear();
        order = null;
        list = UiKit.column(host);
        empty = UiKit.text(host, "", 15, p.muted, false);
        empty.setPadding(0, UiKit.dp(host, 24), 0, 0);
        column.addView(list, UiKit.wide(host, 10));
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> {
            List<PaneInfo> read = PaneInfo.parse(NativeApi.get(host, "/api/panes"));
            Map<String, ApprovalInfo> open = new HashMap<>();
            for (PaneInfo pane : read) {
                if (!pane.needsYou() || !pane.canApprove()) continue;
                try {
                    ApprovalInfo a = ApprovalInfo.parse(NativeApi.get(host, "/api/panes/" + pane.id.replace("%", "%25") + "/approval"));
                    if (a != null) open.put(pane.id, a);
                } catch (IOException e) {
                    // a pane that closed meanwhile, or a blip: its card offers Yes/No until the next read
                }
            }
            return new Snapshot(read, open);
        }, (s, e) -> {
            if (s != null) {
                panes = s.panes;
                approvals = s.approvals;
                loaded = true;
                render();
                badgeChanged.run();
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        long now = System.currentTimeMillis();
        List<PaneInfo> shown = PaneOrder.search(PaneOrder.sort(PaneOrder.only(panes, showAll)), query);
        int waiting = PaneOrder.waiting(panes);
        count.setText(!loaded ? "Loading\u2026" : waiting > 0 ? waiting + " waiting for you" : "Nothing is waiting");
        count.setTextColor(waiting > 0 ? p.warn : p.muted);

        List<String> ids = new ArrayList<>();
        Map<String, PaneInfo> byId = new HashMap<>();
        for (PaneInfo pane : panes) byId.put(pane.id, pane);
        cards.keySet().retainAll(byId.keySet());
        for (PaneInfo pane : shown) {
            ids.add(pane.id);
            PaneCard c = cards.get(pane.id);
            if (c == null) {
                c = new PaneCard(host, p, this);
                cards.put(pane.id, c);
            }
            c.update(pane, approvals.get(pane.id), now);
        }
        if (ids.equals(order)) return;
        order = ids;
        list.removeAllViews();
        if (ids.isEmpty()) {
            empty.setText(!loaded ? "" : query.trim().isEmpty() ? showAll ? "No panes are open." : "No agent is running in a pane." : "No pane matches.");
            empty.setVisibility(empty.getText().length() == 0 ? View.GONE : View.VISIBLE);
            list.addView(empty);
            return;
        }
        for (String id : ids) list.addView(cards.get(id).card, UiKit.wide(host, 10));
    }

    @Override
    public void open(String paneId) {
        openPane.accept(paneId);
    }

    @Override
    public void changed() {
        refresh();
    }
}
