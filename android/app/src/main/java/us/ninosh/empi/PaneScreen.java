package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * One pane's own page (web/src/views/PaneView.tsx): the header with the steward chip and More, the tools tray, the pane's
 * transcript or terminal screen, and below them its permission dialog, question and message box. A page belongs to one pane:
 * walking to another pane makes a new page, so what follows a pane id (the approval and question sections) never changes id.
 */
final class PaneScreen implements AskHost, ComposeBox.Host, PaneScreenTray.Actions {
    /** What the page needs from the app around it. */
    interface Hooks {
        /** Back to the tab it came from. */
        void back();

        /** Another pane of the walk; `order` is the walk it belongs to. */
        void open(String paneId, List<String> order);

        /** One of the dashboard's own pages for this pane ("console/<id>", "git/<id>", "explorer/<id>"). */
        void dashboard(String view);
    }

    private static final long TICK_MS = 500;
    private static final long SCREEN_MS = 1500;
    private static final long PANES_MS = 3000;
    private static final long SESSION_MS = 5000;
    private static final long BADGE_MS = 5000;
    private static final long GHOST_MS = 3000;

    /** When a read is next due, and whether one is still on its way (reads never overlap themselves). */
    private static final class Poll {
        final long every;
        long at;
        boolean busy;

        Poll(long every) {
            this.every = every;
        }

        boolean due(long now) {
            return !busy && now - at >= every;
        }

        void force() {
            at = 0;
        }
    }

    /** A scroll box that never takes more than a share of the screen, so the transcript above it always keeps room. */
    static final class CappedScroll extends ScrollView {
        CappedScroll(Context ctx) {
            super(ctx);
        }

        @Override
        protected void onMeasure(int width, int height) {
            int cap = (int) (getResources().getDisplayMetrics().heightPixels * 0.55f);
            int room = MeasureSpec.getMode(height) == MeasureSpec.UNSPECIFIED ? cap : Math.min(cap, MeasureSpec.getSize(height));
            super.onMeasure(width, MeasureSpec.makeMeasureSpec(room, MeasureSpec.AT_MOST));
        }
    }

    private final Activity host;
    private final Palette p;
    private final String id;
    private final String base;
    private final List<String> order;
    private final Hooks hooks;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Poll screenPoll = new Poll(SCREEN_MS);
    private final Poll panesPoll = new Poll(PANES_MS);
    private final Poll sessionPoll = new Poll(SESSION_MS);
    private final Poll badgePoll = new Poll(BADGE_MS);
    private final Poll ghostPoll = new Poll(GHOST_MS);
    private final Runnable tick = this::tick;
    private final java.util.function.Consumer<String> toConsole = this::sendToConsole;
    private final PaneScreenTray.State tray = new PaneScreenTray.State();

    private final PaneListSwipe root;
    private final LinearLayout page;
    private final TextView title;
    private final TextView label;
    private final LinearLayout head;
    private final Button more;
    private final TextView error;
    private final LinearLayout hint;
    private final LinearLayout waitingRow;
    private final TextView waitingText;
    private final FrameLayout body;
    private final TextView bodyNote;
    private final TextView recap;
    private final LinearLayout bottom;
    private final PaneStewSteward steward;
    private final PaneStewStatusBar statusBar;
    private final PaneQueuePanel queue;
    private final PaneTermScreen term;
    private final PaneTxView tx;
    private final PaneTxImages images;
    private final PaneHeadNameBox nameBox;
    /** Built compact (see {@link PaneMini}); the Mini switch rebuilds the page. */
    private final boolean mini;
    private final PaneStewSteward.Hooks stewHooks = new PaneStewSteward.Hooks() {
        @Override
        public void renamed() {
            reloadNow();
        }

        @Override
        public void agentActed(boolean paneClosed) {
            if (paneClosed) showClosed(PaneScreenLogic.CLOSED);
            else reloadNow();
        }

        @Override
        public void changed() {
            reloadNow();
        }
    };
    private final FrameLayout agentSlot;
    private PaneStewAgentControls agentControls;
    private String controlsFor;
    private final PaneScreenTray trayView;
    private final List<PaneSection> sections = new ArrayList<>();

    private List<PaneInfo> panes = new ArrayList<>();
    private JSONObject data;
    private String ghost;
    private String recapText;
    private String sessionId;
    private String openedSession;
    private boolean sessionStopped;
    private boolean sessionFailed;
    private boolean peeking;
    private int pendingConsole;
    private String message;
    private String bottomKey;
    private ApprovalSection approval;
    private AskSection ask;
    private ComposeBox compose;
    private ComposeGhostRow ghostRow;
    private PaneKeysShell shell;
    private PaneKeysOpenAgent openAgent;
    private String lastText;
    private boolean shown;
    private boolean released;
    private boolean closed;

    PaneScreen(Activity host, Palette p, String id, List<String> order, Hooks hooks) {
        this.host = host;
        this.p = p;
        this.id = id;
        this.base = "/api/panes/" + android.net.Uri.encode(id);
        this.order = order;
        this.hooks = hooks;
        ConsoleDraft.target(toConsole);
        mini = PaneMini.on(host);
        int pad = UiKit.dp(host, 10);
        root = new PaneListSwipe(host, this::swiped);
        root.setPadding(pad, mini ? UiKit.dp(host, 2) : pad / 2, pad, 0);
        page = UiKit.column(host);
        root.addView(page, new LinearLayout.LayoutParams(-1, -1));

        head = UiKit.row(host);
        head.setGravity(android.view.Gravity.CENTER_VERTICAL);
        View back = UiKit.iconButton(host, p, "\u2039", "Back to panes", v -> hooks.back());
        head.addView(back, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 10), 0));
        LinearLayout words = UiKit.column(host);
        title = UiKit.text(host, "Pane", mini ? 16 : 18, p.text, true);
        title.setSingleLine();
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        label = UiKit.text(host, id, 12, p.muted, false);
        label.setSingleLine();
        label.setEllipsize(android.text.TextUtils.TruncateAt.END);
        words.addView(title);
        words.addView(label);
        head.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        tx = new PaneTxView(host, p, id, path -> {
            // the Explorer comes back to the place a pane was last left on, so a path is that place
            int slash = path.path.lastIndexOf('/');
            ExplorerPlace.keep(id, path.dir ? path.path : slash < 0 ? "" : path.path.substring(0, slash), path.dir ? null : path.path);
            hooks.dashboard("explorer/" + id);
        });
        // The totals chip shares the header row with the steward's, so the page spends no line on it.
        head.addView(tx.chip(), UiKit.lp(-2, -2, UiKit.dp(host, 4), 0, 0, 0));
        steward = new PaneStewSteward(host, p, stewHooks);
        head.addView(steward.chip(), UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        more = UiKit.button(host, p, mini ? "Tools" : "More", UiKit.PLAIN, v -> {
            tray.more = !tray.more;
            tray.settings = false;
            drawTray();
        });
        head.addView(more, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        page.addView(head, UiKit.wide(host, 0));
        page.addView(steward.view(), UiKit.wide(host, mini ? 3 : 6));
        page.addView(tx.detail(), UiKit.wide(host, mini ? 3 : 6));

        hint = UiKit.row(host);
        hint.addView(UiKit.text(host, "Swipe left or right for the next or previous pane.", 13, p.muted, false), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        hint.addView(UiKit.button(host, p, "Got it", UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, PaneListPrefs.PANE_SWIPE_HINT, true);
            drawHint();
        }));
        page.addView(hint, UiKit.wide(host, mini ? 3 : 6));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        page.addView(error, UiKit.wide(host, mini ? 3 : 6));

        nameBox = new PaneHeadNameBox(host, p, new PaneHeadNameBox.Listener() {
            @Override
            public void save(String next) {
                nameBox.busy(true);
                act(() -> NativeApi.post(host, base + "/name", "{\"name\":" + JSONObject.quote(next) + "}"), () -> {
                    nameBox.busy(false);
                    settings(false);
                });
            }

            @Override
            public void cancel() {
                settings(false);
            }

            @Override
            public void invalid(String why) {
                say(why);
            }
        });
        agentSlot = new FrameLayout(host);
        trayView = new PaneScreenTray(host, p, this, nameBox.view(), agentSlot);
        page.addView(trayView.view(), UiKit.wide(host, mini ? 3 : 6));

        queue = new PaneQueuePanel(host, p);
        queue.useOutsideToggle();
        page.addView(queue.view(), UiKit.wide(host, mini ? 3 : 6));
        sections.add(queue);

        waitingRow = UiKit.row(host);
        waitingRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
        waitingRow.setBackground(UiKit.shape(host, p.wash(p.warn, 0.18f), p.warn, 1, 10));
        waitingRow.setPadding(pad, pad / 2, pad / 2, pad / 2);
        waitingText = UiKit.text(host, "", 14, p.text, true);
        waitingRow.addView(waitingText, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        waitingRow.addView(UiKit.button(host, p, "Open", UiKit.PLAIN, v -> openWaiting()));
        waitingRow.setVisibility(View.GONE);
        page.addView(waitingRow, UiKit.wide(host, mini ? 3 : 6));

        statusBar = new PaneStewStatusBar(host, p);
        statusBar.view().setVisibility(View.GONE);
        page.addView(statusBar.view(), UiKit.wide(host, mini ? 3 : 6));

        body = new FrameLayout(host);
        term = new PaneTermScreen(host, p);
        bodyNote = UiKit.text(host, "Loading\u2026", 15, p.muted, false);
        body.addView(tx.view(), new FrameLayout.LayoutParams(-1, -1));
        body.addView(term.view(), new FrameLayout.LayoutParams(-1, -1));
        body.addView(bodyNote, new FrameLayout.LayoutParams(-1, -2));
        page.addView(body, new LinearLayout.LayoutParams(-1, 0, 1f));

        images = new PaneTxImages(host, p);
        images.setPane(id);
        page.addView(images.view(), UiKit.wide(host, 4));

        bottom = UiKit.column(host);
        CappedScroll bottomScroll = new CappedScroll(host);
        bottomScroll.addView(bottom, new ViewGroup.LayoutParams(-1, -2));
        page.addView(bottomScroll, UiKit.wide(host, 4));
        recap = UiKit.text(host, "", 13, p.muted, false);
        recap.setVisibility(View.GONE);

        term.setWrap(PaneListPrefs.flag(host, PaneListPrefs.SCREEN_WRAP, false));
        term.setBump(bump());
        draw();
    }

    View view() {
        return root;
    }

    /** The page is on screen: it reads and keeps reading until {@link #hide}. */
    void show() {
        shown = true;
        screenPoll.force();
        panesPoll.force();
        sessionPoll.force();
        badgePoll.force();
        ghostPoll.force();
        tx.show();
        images.show();
        steward.show();
        handler.removeCallbacks(tick);
        tick();
    }

    void hide() {
        shown = false;
        handler.removeCallbacks(tick);
        tx.hide();
        images.hide();
        steward.hide();
    }

    /** The agent's own switches (pin, compact, ask) belong to the kind of agent, which is only known after the first screen read. */
    private void placeAgentControls() {
        String a = agent();
        if (a == null ? controlsFor == null : a.equals(controlsFor)) return;
        if (agentControls != null) agentControls.release();
        agentSlot.removeAllViews();
        agentControls = null;
        controlsFor = a;
        if (a == null) return;
        agentControls = new PaneStewAgentControls(host, p, id, a, stewHooks);
        agentSlot.addView(agentControls.view());
    }

    /** A reply's Run: the command waits for this pane's Console, which opens over the page. */
    private void sendToConsole(String code) {
        ConsoleDraft.stash(id, code);
        hooks.dashboard("console/" + id);
    }

    /** The page is replaced: everything it listened to or held is let go. */
    void release() {
        released = true;
        ConsoleDraft.release(toConsole);
        hide();
        steward.release();
        if (agentControls != null) agentControls.release();
        tx.release();
        images.release();
        queue.release();
        dropBottom();
    }

    // ---------------------------------------------------------------- reading

    private void tick() {
        if (!shown || released) return;
        long now = System.currentTimeMillis();
        if (!closed) {
            if (screenPoll.due(now)) readScreen();
            if (panesPoll.due(now)) readPanes();
            if (wantsReading() && !sessionStopped && sessionPoll.due(now)) readSession();
            if (badgePoll.due(now)) readBadge();
            if (wantsGhost() && ghostPoll.due(now)) readGhost();
        }
        handler.postDelayed(tick, TICK_MS);
    }

    /** After something was written: the screen and the pane list are read again now rather than at their next turn. */
    private void reloadNow() {
        screenPoll.force();
        panesPoll.force();
        handler.removeCallbacks(tick);
        tick();
    }

    private void readScreen() {
        screenPoll.busy = true;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, base + "/screen?lines=120&color=1")), (o, e) -> {
            screenPoll.busy = false;
            screenPoll.at = System.currentTimeMillis();
            if (released || closed) return;
            if (e != null) {
                String gone = PaneScreenLogic.closedText(e.getMessage());
                if (gone != null) showClosed(gone);
                else {
                    say(e instanceof NativeApi.Refusal ? e.getMessage() : "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage()));
                }
                return;
            }
            data = o;
            if (message == null) error.setVisibility(View.GONE);
            draw();
        });
    }

    private void readPanes() {
        panesPoll.busy = true;
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (read, e) -> {
            panesPoll.busy = false;
            panesPoll.at = System.currentTimeMillis();
            if (released || closed || read == null) return;
            panes = read;
            draw();
        });
    }

    private void readSession() {
        sessionPoll.busy = true;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, base + "/session")), (o, e) -> {
            sessionPoll.busy = false;
            sessionPoll.at = System.currentTimeMillis();
            if (released || closed) return;
            if (e != null) {
                sessionFailed = sessionId == null;
                // the session file itself is gone: asking again only fails again; a blip may still pass
                if (e instanceof NativeApi.Refusal && ((NativeApi.Refusal) e).status == 404) sessionStopped = true;
            } else {
                sessionFailed = false;
                sessionId = o.optString("id", "").isEmpty() ? null : o.optString("id");
            }
            draw();
        });
    }

    private void readBadge() {
        badgePoll.busy = true;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, base + "/console/badge")), (o, e) -> {
            badgePoll.busy = false;
            badgePoll.at = System.currentTimeMillis();
            if (released || closed || o == null) return;
            pendingConsole = o.optInt("pending", 0);
            drawTray();
        });
    }

    private void readGhost() {
        ghostPoll.busy = true;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, base + "/ghost")), (o, e) -> {
            ghostPoll.busy = false;
            ghostPoll.at = System.currentTimeMillis();
            if (released || closed || o == null) return;
            ghost = o.isNull("ghost") ? null : o.optString("ghost", null);
            recapText = o.isNull("recap") ? null : o.optString("recap", null);
            draw();
        });
    }

    // ---------------------------------------------------------------- what the data says

    private String agent() {
        return data == null || data.isNull("agent") ? null : data.optString("agent", null);
    }

    private boolean interactive() {
        return data != null && data.optBoolean("interactive");
    }

    private String launch() {
        return data == null || data.isNull("launch") ? null : data.optString("launch", null);
    }

    private boolean wantsReading() {
        return agent() != null && !peeking;
    }

    /** An agent with no session to read (Codex, Gemini...) shows its screen instead. */
    private boolean reading() {
        return wantsReading() && !(sessionFailed && sessionId == null);
    }

    private boolean wantsGhost() {
        String a = agent();
        return interactive() && ("omp".equals(a) || "claude".equals(a) || "agy".equals(a));
    }

    private boolean pinned() {
        return data != null && !data.isNull("pinnedAt");
    }

    private String givenName() {
        return data == null || data.isNull("name") ? "" : data.optString("name", "");
    }

    private boolean flag(String key) {
        return PaneListPrefs.flag(host, key, false);
    }

    private int bump() {
        try {
            return PaneScreenLogic.clampBump(Integer.parseInt(PaneListPrefs.text(host, PaneListPrefs.SCREEN_BUMP, "0")));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** The pane as the sections read it: its row of the list (git, context, last reply) or, before that arrives, what the screen read says. */
    private PaneInfo info() {
        PaneInfo row = null;
        for (PaneInfo pane : panes) if (pane.id.equals(id)) row = pane;
        if (row == null) {
            if (data == null) return null;
            try {
                JSONObject o = new JSONObject();
                o.put("paneId", id);
                o.put("target", id);
                o.put("cwd", "");
                o.put("status", data.optString("agentStatus", "idle"));
                o.put("lastChange", data.optLong("since", 0));
                o.put("runStart", data.optLong("runStart", 0));
                if (!data.isNull("agent")) o.put("agent", data.optString("agent"));
                if (!data.isNull("name")) o.put("name", data.optString("name"));
                List<PaneInfo> one = PaneInfo.parse(new JSONArray().put(o).toString());
                row = one.isEmpty() ? null : one.get(0);
                if (row == null) return null;
            } catch (JSONException e) {
                return null;
            }
        }
        try {
            if (data != null) row.raw.put("busy", data.optBoolean("busy"));
            row.raw.put("ghost", ghost == null ? JSONObject.NULL : ghost);
        } catch (JSONException e) {
            return row;
        }
        return row;
    }

    private String neighbour(int by) {
        List<String> walk = order;
        if (walk == null || !walk.contains(id)) {
            walk = new ArrayList<>();
            for (PaneInfo pane : PaneOrder.sort(panes)) if (pane.agent != null) walk.add(pane.id);
        }
        return PaneWalk.neighbour(walk, id, by);
    }

    private List<String> walk() {
        if (order != null && order.contains(id)) return order;
        List<String> ids = new ArrayList<>();
        for (PaneInfo pane : PaneOrder.sort(panes)) if (pane.agent != null) ids.add(pane.id);
        return ids;
    }

    // ---------------------------------------------------------------- drawing

    private void draw() {
        if (released || closed) return;
        long now = System.currentTimeMillis();
        PaneInfo info = info();
        if (data != null) {
            String name = givenName();
            title.setText(name.isEmpty() ? data.optString("project", "Pane") : name);
            label.setText(data.optString("label", id));
        }
        boolean agentPane = interactive() && agent() != null;
        steward.chip().setVisibility(agentPane ? View.VISIBLE : View.GONE);
        steward.view().setVisibility(agentPane ? View.VISIBLE : View.GONE);
        statusBar.view().setVisibility(interactive() && agent() == null ? View.VISIBLE : View.GONE);
        if (data != null) {
            String status = data.optString("agentStatus", "idle");
            long since = data.isNull("since") ? 0 : data.optLong("since", 0);
            long runStart = data.isNull("runStart") ? 0 : data.optLong("runStart", 0);
            statusBar.update(status, since, runStart);
        }
        if (info != null) {
            buildBottom();
            steward.update(info, now);
            for (PaneSection s : sections) s.update(info, now);
            if (shell != null) shell.update(info, now);
        }
        drawBody();
        drawWaiting();
        drawHint();
        drawRecap();
        drawTray();
    }

    private void drawBody() {
        boolean reading = reading();
        boolean ready = data != null;
        if (reading && sessionId != null && !sessionId.equals(openedSession)) {
            openedSession = sessionId;
            tx.open(sessionId, true, data != null && "attention".equals(data.optString("agentStatus", "idle")));
        }
        boolean showTx = ready && reading && sessionId != null;
        boolean showTerm = ready && !reading;
        tx.visible(showTx);
        term.view().setVisibility(showTerm ? View.VISIBLE : View.GONE);
        bodyNote.setVisibility(showTx || showTerm ? View.GONE : View.VISIBLE);
        bodyNote.setText(!ready ? "Loading\u2026" : "Looking for this pane's session\u2026");
        images.view().setVisibility(agent() != null && !reading ? View.VISIBLE : View.GONE);
        if (showTerm) {
            String lines = data.optString("lines", "");
            String text = agent() == null ? PaneTermScreen.trimBlankTail(lines) : lines;
            if (!text.equals(lastText)) {
                lastText = text;
                term.setText(text);
            }
        }
    }

    private void drawWaiting() {
        PaneScreenLogic.Waiting w = PaneScreenLogic.otherWaiting(panes, id);
        waitingRow.setVisibility(w == null ? View.GONE : View.VISIBLE);
        if (w == null) return;
        waitingText.setText(w.label);
        waitingRow.setTag(w.paneId);
    }

    private void openWaiting() {
        Object to = waitingRow.getTag();
        if (to instanceof String) hooks.open((String) to, walk());
        else hooks.back();
    }

    private void drawHint() {
        boolean can = neighbour(-1) != null || neighbour(1) != null;
        hint.setVisibility(can && !PaneListPrefs.flag(host, PaneListPrefs.PANE_SWIPE_HINT, false) ? View.VISIBLE : View.GONE);
    }

    private void drawRecap() {
        boolean on = recapText != null && !recapText.isEmpty() && data != null && !data.optBoolean("busy");
        recap.setVisibility(on ? View.VISIBLE : View.GONE);
        if (on) recap.setText(recapText);
    }

    private void drawTray() {
        int waiting = PaneQueueFeed.of(id).size();
        int hidden = pendingConsole + waiting;
        more.setText(tray.more ? "Less" : (mini ? "Tools" : "More") + (hidden > 0 ? " (" + hidden + ")" : ""));
        tray.agent = agent() != null;
        tray.interactive = interactive();
        tray.reading = reading();
        tray.finding = term.finding();
        tray.watching = data != null && data.optBoolean("watching");
        tray.pinned = pinned();
        tray.later = queue.isOpen();
        tray.laterCount = waiting;
        tray.wrap = PaneListPrefs.flag(host, PaneListPrefs.SCREEN_WRAP, false);
        tray.mini = mini;
        tray.noUsage = !Usage.on();
        tray.back = flag(PaneListPrefs.BACK_AFTER_SEND);
        tray.next = flag(PaneListPrefs.NEXT_AFTER_SEND);
        tray.bump = bump();
        tray.hasPrev = neighbour(-1) != null;
        tray.hasNext = neighbour(1) != null;
        tray.consoleCount = pendingConsole;
        tray.canClear = agent() != null || "shell".equals(launch());
        PaneInfo info = info();
        tray.gitLabel = PaneScreenLogic.gitChip(info == null ? null : info.raw.optJSONObject("git"));
        nameBox.view().setVisibility(data != null && !(interactive() && agent() != null) ? View.VISIBLE : View.GONE);
        placeAgentControls();
        trayView.update(tray);
    }

    /** The parts under the body depend on what kind of pane this is, so they are made when that first shows and again if it changes. */
    private void buildBottom() {
        String key = interactive() + "|" + agent() + "|" + launch();
        if (key.equals(bottomKey)) return;
        bottomKey = key;
        dropBottom();
        bottom.removeAllViews();
        sections.clear();
        sections.add(queue);
        String a = agent();
        if (interactive()) {
            if (canApprove(a)) {
                approval = new ApprovalSection(host, p, this);
                bottom.addView(approval.view(), UiKit.wide(host, 4));
                sections.add(approval);
            }
            if ("omp".equals(a) || "claude".equals(a) || "agy".equals(a)) {
                ask = new AskSection(host, p, this);
                bottom.addView(ask.view(), UiKit.wide(host, 4));
                sections.add(ask);
            }
            bottom.addView(recap, UiKit.wide(host, 4));
            compose = new ComposeBox(host, p, this, "", new PaneKeysMods(), term::follow);
            if (mini) compose.compact();
            ghostRow = new ComposeGhostRow(host, p, compose, this::reloadNow);
            bottom.addView(ghostRow.view(), UiKit.wide(host, 4));
            bottom.addView(compose.view(), UiKit.wide(host, 4));
            sections.add(ghostRow);
            sections.add(compose);
            return;
        }
        String where = launch();
        if (where == null || "shell".equals(where)) {
            shell = new PaneKeysShell(host, p, term::follow);
            bottom.addView(shell.view(), UiKit.wide(host, 4));
        }
        if (where != null) {
            openAgent = new PaneKeysOpenAgent(host, p, id, "nvim".equals(where), this::reloadNow);
            bottom.addView(openAgent.view(), UiKit.wide(host, 4));
        }
    }

    private void dropBottom() {
        if (approval != null) approval.release();
        if (ask != null) ask.release();
        if (compose != null) compose.release();
        if (ghostRow != null) ghostRow.release();
        if (shell != null) shell.release();
        approval = null;
        ask = null;
        compose = null;
        ghostRow = null;
        shell = null;
        openAgent = null;
    }

    private static boolean canApprove(String agent) {
        return "omp".equals(agent) || "claude".equals(agent) || "gemini".equals(agent) || "opencode".equals(agent);
    }

    /** The pane is gone for good: the page says so with one way out and stops asking. */
    private void showClosed(String why) {
        if (closed) return;
        closed = true;
        handler.removeCallbacks(tick);
        page.removeAllViews();
        head.removeView(steward.chip());
        head.removeView(more);
        page.addView(head, UiKit.wide(host, 0));
        TextView notice = UiKit.text(host, why, 15, p.text, false);
        notice.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 12), UiKit.dp(host, 12), UiKit.dp(host, 12));
        notice.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        page.addView(notice, UiKit.wide(host, 16));
        Button leave = UiKit.button(host, p, "Back to panes", UiKit.PRIMARY, v -> hooks.back());
        page.addView(leave, UiKit.wide(host, 12));
    }

    // ---------------------------------------------------------------- doing

    /** A write: its failure is the banner's text, its success reads the pane again. */
    private interface Write {
        String run() throws IOException;
    }

    private void act(Write write, Runnable then) {
        message = null;
        error.setVisibility(View.GONE);
        Bg.run(host, write::run, (out, e) -> {
            if (released) return;
            if (e != null) say(e.getMessage() == null ? "Not reachable." : e.getMessage());
            else {
                if (then != null) then.run();
                reloadNow();
            }
        });
    }

    private void act(Write write) {
        act(write, null);
    }

    private void say(String text) {
        message = text;
        error.setText(text);
        error.setVisibility(View.VISIBLE);
    }

    private void leave() {
        String to = PaneScreenLogic.afterSend(flag(PaneListPrefs.BACK_AFTER_SEND), flag(PaneListPrefs.NEXT_AFTER_SEND), neighbour(1));
        if (to == null) return;
        if (to.isEmpty()) hooks.back();
        else hooks.open(to, walk());
    }

    private void swiped(int step) {
        String to = neighbour(step);
        if (to == null) return;
        PaneListPrefs.setFlag(host, PaneListPrefs.PANE_SWIPE_HINT, true);
        hooks.open(to, walk());
    }

    /** The page's own back: the tools tray first if it is open, else out to the list. Returns whether the page took it. */
    boolean back() {
        if (closed) return false;
        if (tx.back()) return true;
        if (tray.settings) {
            settings(false);
            return true;
        }
        if (tray.more) {
            tray.more = false;
            drawTray();
            return true;
        }
        return false;
    }

    @Override
    public void walk(int by) {
        String to = neighbour(by);
        if (to != null) hooks.open(to, walk());
    }

    @Override
    public void place(String which) {
        hooks.dashboard(which + "/" + id);
    }

    @Override
    public void settings(boolean open) {
        tray.settings = open;
        if (open) nameBox.open(givenName());
        drawTray();
    }

    private void shut() {
        tray.settings = false;
        tray.more = false;
    }

    @Override
    public void flipTranscript() {
        peeking = !peeking;
        shut();
        draw();
    }

    @Override
    public void search() {
        if (term.finding()) term.closeFind();
        else term.openFind();
        drawTray();
    }

    @Override
    public void notifyWhenDone() {
        boolean on = data == null || !data.optBoolean("watching");
        act(() -> NativeApi.post(host, base + "/watch", "{\"on\":" + on + "}"));
    }

    @Override
    public void later() {
        queue.setOpen(!queue.isOpen());
        shut();
        drawTray();
    }

    @Override
    public void pin() {
        boolean pin = !pinned();
        tray.settings = false;
        act(() -> NativeApi.post(host, base + "/pin", "{\"pinned\":" + pin + "}"));
    }

    @Override
    public void mini() {
        PaneMini.set(host, !mini);
        hooks.open(id, order);
    }

    @Override
    public void usageLog() {
        Usage.setOn(host, !Usage.on());
        tray.settings = false;
        drawTray();
    }

    @Override
    public void wrap() {
        boolean on = !PaneListPrefs.flag(host, PaneListPrefs.SCREEN_WRAP, false);
        PaneListPrefs.setFlag(host, PaneListPrefs.SCREEN_WRAP, on);
        term.setWrap(on);
        tray.settings = false;
        drawTray();
    }

    @Override
    public void backAfterSend() {
        boolean on = !(flag(PaneListPrefs.BACK_AFTER_SEND) && !flag(PaneListPrefs.NEXT_AFTER_SEND));
        PaneListPrefs.setFlag(host, PaneListPrefs.BACK_AFTER_SEND, on);
        PaneListPrefs.setFlag(host, PaneListPrefs.NEXT_AFTER_SEND, false);
        tray.settings = false;
        drawTray();
    }

    @Override
    public void nextAfterSend() {
        boolean on = !(flag(PaneListPrefs.BACK_AFTER_SEND) && flag(PaneListPrefs.NEXT_AFTER_SEND));
        PaneListPrefs.setFlag(host, PaneListPrefs.BACK_AFTER_SEND, on);
        PaneListPrefs.setFlag(host, PaneListPrefs.NEXT_AFTER_SEND, true);
        tray.settings = false;
        drawTray();
    }

    @Override
    public void bump(int to) {
        int next = PaneScreenLogic.clampBump(to);
        PaneListPrefs.setText(host, PaneListPrefs.SCREEN_BUMP, Integer.toString(next));
        term.setBump(next);
        drawTray();
    }

    @Override
    public void clear() {
        tray.settings = false;
        drawTray();
        new AlertDialog.Builder(host).setMessage("Clear the screen? This also erases this pane's scrollback.")
                .setPositiveButton("Clear the screen", (d, w) -> act(() -> NativeApi.post(host, base + "/clear", "{}")))
                .setNegativeButton("Cancel", null).show();
    }

    // ---------------------------------------------------------------- AskHost, ComposeBox.Host

    @Override
    public String approvalId() {
        return approval == null ? null : approval.openId();
    }

    /** A message went out or a prompt was answered: the pane is read again, and the page may move on (after an answer too: most were followed by Back). */
    @Override
    public void changed() {
        if (released) return;
        reloadNow();
        leave();
    }

    @Override
    public void shownChanged() {
        if (!released) draw();
    }
}
