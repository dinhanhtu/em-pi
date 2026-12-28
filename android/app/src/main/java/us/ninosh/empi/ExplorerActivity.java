package us.ninosh.empi;

import android.app.Activity;
import android.view.View;

import java.util.List;

/** What the pane's agent is doing, over a folder (web ExplorerView.tsx's ActivityStrip); it takes the pane from the same list the Panes screen reads. */
final class ExplorerActivity {
    private final Activity host;
    private final PaneHeadActivity strip;

    ExplorerActivity(Activity host, Palette p) {
        this.host = host;
        strip = new PaneHeadActivity(host, p);
        strip.view().setVisibility(View.GONE);
    }

    View view() {
        return strip.view();
    }

    /** A read that fails leaves the strip as it was: it is a glance, and the folder's own read reports an unreachable server. */
    void refresh(String paneId) {
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (panes, e) -> {
            if (e != null || panes == null) return;
            PaneInfo pane = pick(panes, paneId);
            if (pane == null) strip.view().setVisibility(View.GONE);
            else strip.update(pane, System.currentTimeMillis());
        });
    }

    /** The pane with this id, or null once it is closed. */
    static PaneInfo pick(List<PaneInfo> panes, String id) {
        for (PaneInfo pane : panes) if (pane.id.equals(id)) return pane;
        return null;
    }
}
