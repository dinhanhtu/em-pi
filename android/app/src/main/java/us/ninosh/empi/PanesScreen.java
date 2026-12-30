package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * The phone dashboard's Panes list (mobile/web/src/views/PaneList.tsx) as a native screen: the system strip, the steward
 * desk, the filter and project chips, the bulk model picker, and the cards, those waiting for you first.
 */
final class PanesScreen extends PollingScreen implements PaneCard.Callbacks {
    private static final long PERIOD_MS = 3000;

    /** What the screen needs from the app around it, beyond showing a pane. */
    interface Hooks extends StewardHost {
        /** The "+ Project" chip: the dashboard's projects page. */
        void openProjects();

        /** The "Tasks" chip: the tasks on every project's board. */
        void openTasks();

        /** The "Alerts" chip: the notifications of the last week. */
        void openAlerts();

        /** The "Gemini" chip: the notes Chat Gemini finds through the connector. */
        void openGeminiNotes();

        /** The "Devices" chip: the paired devices and the connection. */
        void openDevices();

        /** The "Sessions" chip: past agent sessions, newest first. */
        void openSessions();

        /** The "Monitor" chip: the whole day on one page. */
        void openMonitor();

        /** The "This PC" chip: volume, brightness, lock and the screen of the PC. */
        void openPc();

        /** The "Console" chip: a command in a project folder of this PC. */
        void openConsole();

        /** The "Pinned" chip: the list of every pinned message. */
        void openPins();
    }

    private final Consumer<String> openPane;
    private final Hooks hooks;
    private final Runnable badgeChanged;
    private final AlertsBadge alertsBadge = new AlertsBadge();
    private final PaneListFilter filter = new PaneListFilter();
    private final Map<String, PaneCard> cards = new HashMap<>();
    private List<PaneInfo> panes = new ArrayList<>();
    private boolean loaded;
    private PaneListFilter.Result last;
    private List<String> order;
    private LinearLayout list;
    private TextView loading;
    private TextView ptyNote;
    private LinearLayout emptyBox;
    private TextView emptyText;
    private Button showShells;
    private StewardDesk desk;
    private PaneListBar bar;
    private BulkModelView bulk;
    private AttentionPopup popup;
    private String lastBackend;

    PanesScreen(Activity host, Palette p, Consumer<String> openPane, Runnable badgeChanged) {
        this(host, p, openPane, badgeChanged, null);
    }

    /** `hooks` null: no file picker, no microphone prompt and no "+ Project" page, so those parts stay out of sight. */
    PanesScreen(Activity host, Palette p, Consumer<String> openPane, Runnable badgeChanged, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.openPane = openPane;
        this.badgeChanged = badgeChanged;
        this.hooks = hooks != null ? hooks : new Hooks() {
            @Override
            public void openProjects() {}

            @Override
            public void openTasks() {}

            @Override
            public void openAlerts() {}

            @Override
            public void openGeminiNotes() {}

            @Override
            public void openDevices() {}

            @Override
            public void openSessions() {}

            @Override
            public void openMonitor() {}

            @Override
            public void openPc() {}

            @Override
            public void openConsole() {}

            @Override
            public void openPins() {}

            @Override
            public void openPane(String paneId) {
                openPane.accept(paneId);
            }

            @Override
            public boolean canPickFile() {
                return false;
            }

            @Override
            public void pickFile(Consumer<Uri> got) {}

            @Override
            public void askMicrophone() {}
        };
        build();
    }

    @Override
    int badge() {
        return PaneOrder.waiting(panes);
    }

    /** How many alerts a snooze held back since the Recent alerts were last opened, for the top bar's moon. */
    int heldAlerts() {
        return alertsBadge.held(host);
    }

    /** How many notes wait for Chat Gemini, for the top bar's sparkle. */
    int geminiWaiting() {
        return bar.geminiWaiting();
    }

    /** Leaving the Panes tab: nothing is read aloud or recorded, a report still being written is dropped, and the full-screen popup closes. */
    void stopSteward() {
        if (desk != null) desk.stop();
        if (popup != null) popup.dismiss();
    }

    /** The activity is going away: the speech engine is released too. */
    void shutdown() {
        if (desk != null) desk.shutdown();
        if (popup != null) popup.dismiss();
        Speaker.release();
    }

    /** Called by the global bottom PC strip after reading /api/system so the pty notice stays current. */
    void setBackend(String backend) {
        lastBackend = backend;
        if (ptyNote != null) ptyNote.setVisibility("pty".equals(backend) ? View.VISIBLE : View.GONE);
    }

    @Override
    protected void header() {
        if (desk != null) desk.shutdown();
        PaneListSwipe swipe = new PaneListSwipe(host, this::swiped);
        column.addView(swipe, UiKit.wide(host, 0));
        desk = new StewardDesk(host, p, hooks);
        desk.view.setVisibility(View.GONE);
        swipe.addView(desk.view, UiKit.wide(host, 8));
        ptyNote = UiKit.text(host, "Panes run inside this dashboard: tmux is not installed. They stop when it restarts, and no desktop terminal can attach. Install tmux to keep panes across restarts.", 13, p.warn, false);
        ptyNote.setVisibility("pty".equals(lastBackend) ? View.VISIBLE : View.GONE);
        swipe.addView(ptyNote, UiKit.wide(host, 8));
        bar = new PaneListBar(host, p, filter, new PaneListBar.Host() {
            @Override
            public void changed() {
                render();
            }

            @Override
            public void openProjects() {
                hooks.openProjects();
            }

            @Override
            public void openTasks() {
                hooks.openTasks();
            }

            @Override
            public void openAlerts() {
                hooks.openAlerts();
            }

            @Override
            public void openGeminiNotes() {
                hooks.openGeminiNotes();
            }

            @Override
            public void openDevices() {
                hooks.openDevices();
            }

            @Override
            public void openSessions() {
                hooks.openSessions();
            }

            @Override
            public void openMonitor() {
                hooks.openMonitor();
            }

            @Override
            public void openPc() {
                hooks.openPc();
            }

            @Override
            public void openConsole() {
                hooks.openConsole();
            }

            @Override
            public void openPins() {
                hooks.openPins();
            }
        });
        bulk = new BulkModelView(host, p, this::refresh);
        bar.bulkSlot.addView(bulk.panel);
        swipe.addView(bar.view, UiKit.wide(host, 8));
        loading = UiKit.text(host, "Loading panes\u2026", 15, p.muted, false);
        swipe.addView(loading, UiKit.wide(host, 8));
        emptyBox = UiKit.column(host);
        emptyText = UiKit.text(host, "", 15, p.muted, false);
        emptyBox.addView(emptyText);
        showShells = UiKit.button(host, p, "", UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, PaneListPrefs.SHOW_ALL, true);
            render();
        });
        emptyBox.addView(showShells, UiKit.wide(host, 8));
        emptyBox.setVisibility(View.GONE);
        swipe.addView(emptyBox, UiKit.wide(host, 16));

        // a build only happens for a new look: the old cards carry the old colours, so they are made again by the next render
        for (PaneCard old : cards.values()) old.release();
        cards.clear();
        order = null;
        list = UiKit.column(host);
        swipe.addView(list, UiKit.wide(host, 10));
    }

    /** A sideways swipe moves the project filter one chip, with All projects before the first. */
    private void swiped(int step) {
        if (last == null) return;
        List<String> keys = PaneListBar.keys(last);
        int to = PaneListSwipe.stepProject(keys, last.project, step);
        if (to == PaneListSwipe.STAY) return;
        bar.swiped();
        bar.pick(to < 0 ? null : keys.get(to));
    }

    @Override
    protected void fetch() {
        if (alertsBadge.due(System.currentTimeMillis())) {
            Bg.run(host, () -> AlertsLogic.parse(NativeApi.get(host, "/api/alerts")), (list, none) -> {
                if (list != null && alertsBadge.read(list, host)) badgeChanged.run();
            });
        }
        Bg.run(host, () -> GeminiNotesLogic.waiting(NativeApi.get(host, "/api/gemini-notes?count=1")), (n, none) -> {
            if (n != null && n >= 0 && bar.geminiWaiting(n)) {
                render();
                badgeChanged.run();
            }
        });
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (read, e) -> {
            if (read != null) {
                panes = read;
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
        boolean showAll = PaneListPrefs.flag(host, PaneListPrefs.SHOW_ALL, false);
        PaneListFilter.Result r = filter.apply(panes, showAll);
        last = r;
        loading.setVisibility(loaded ? View.GONE : View.VISIBLE);
        bulk.update(r.visible);
        boolean anyAgent = false;
        for (PaneInfo pane : panes) anyAgent |= pane.agent != null;
        desk.view.setVisibility(anyAgent ? View.VISIBLE : View.GONE);
        desk.update(panes, now);
        boolean byProject = PaneListPrefs.flag(host, PaneListPrefs.BY_PROJECT, false);
        bar.update(r, showAll, byProject, PaneListPrefs.collapseReplies(host), PaneListPrefs.flag(host, PaneListPrefs.SWIPE_HINT, false), bulk.any() ? bulk.chip : null);

        Map<String, PaneInfo> byId = new HashMap<>();
        for (PaneInfo pane : panes) byId.put(pane.id, pane);
        for (Iterator<Map.Entry<String, PaneCard>> it = cards.entrySet().iterator(); it.hasNext();) {
            Map.Entry<String, PaneCard> gone = it.next();
            if (byId.containsKey(gone.getKey())) continue;
            gone.getValue().release();
            it.remove();
        }
        List<PaneListGroups.Group> groups = byProject && r.project == null ? PaneListGroups.group(r.visible) : null;
        List<String> rows = new ArrayList<>();
        if (groups != null) {
            for (PaneListGroups.Group g : groups) {
                rows.add("group:" + g.key + "|" + g.title + "|" + g.panes.size() + "|" + g.waiting);
                for (PaneInfo pane : g.panes) rows.add(pane.id);
            }
        } else {
            for (PaneInfo pane : r.visible) rows.add(pane.id);
        }
        for (PaneInfo pane : r.visible) {
            PaneCard c = cards.get(pane.id);
            if (c == null) {
                c = new PaneCard(host, p, this);
                cards.put(pane.id, c);
            }
            c.update(pane, now);
        }
        if (popup != null) popup.refresh(now);
        drawEmpty(r, showAll);
        if (rows.equals(order)) return;
        order = rows;
        list.removeAllViews();
        if (groups != null) {
            for (PaneListGroups.Group g : groups) {
                list.addView(groupHeader(g), UiKit.wide(host, 12));
                for (PaneInfo pane : g.panes) list.addView(cards.get(pane.id).card, UiKit.wide(host, 10));
            }
            return;
        }
        for (PaneInfo pane : r.visible) list.addView(cards.get(pane.id).card, UiKit.wide(host, 10));
    }

    private View groupHeader(PaneListGroups.Group g) {
        LinearLayout row = UiKit.row(host);
        row.addView(UiKit.text(host, g.title, 15, p.text, true), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        row.addView(UiKit.text(host, g.panes.size() + (g.waiting > 0 ? " \u00b7 " + g.waiting + " need you" : ""), 13, g.waiting > 0 ? p.warn : p.muted, false));
        return row;
    }

    private void drawEmpty(PaneListFilter.Result r, boolean showAll) {
        boolean none = loaded && r.visible.isEmpty();
        emptyBox.setVisibility(none ? View.VISIBLE : View.GONE);
        if (!none) return;
        emptyText.setText(filter.emptyText(r, showAll));
        showShells.setVisibility(r.hiddenShellHits > 0 ? View.VISIBLE : View.GONE);
        showShells.setText("Show " + r.hiddenShellHits + " shell pane" + (r.hiddenShellHits == 1 ? "" : "s"));
    }

    @Override
    public void open(String paneId) {
        openPane.accept(paneId);
    }

    @Override
    public void changed() {
        refresh();
    }

    @Override
    public void popup(String paneId) {
        if (popup == null) popup = new AttentionPopup(host, p, new AttentionPopup.Host() {
            @Override
            public PaneInfo pane(String id) {
                return PanesScreen.this.pane(id);
            }

            @Override
            public List<String> walk() {
                return walkOrder();
            }

            @Override
            public void open(String id) {
                openPane.accept(id);
            }

            @Override
            public void changed() {
                refresh();
            }
        });
        popup.show(paneId);
    }

    /** The agent panes in the order the list shows them: what a swipe on a pane's page steps through. */
    List<String> walkOrder() {
        List<String> ids = new ArrayList<>();
        if (order == null) return ids;
        for (String row : order) {
            if (row.startsWith("group:")) continue;
            PaneInfo pane = pane(row);
            if (pane != null && pane.agent != null) ids.add(row);
        }
        return ids;
    }

    private PaneInfo pane(String id) {
        for (PaneInfo pane : panes) if (pane.id.equals(id)) return pane;
        return null;
    }
}
