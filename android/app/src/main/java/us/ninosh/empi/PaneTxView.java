package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** A session's transcript, the body of a pane page (web TranscriptBody.tsx): totals bar, messages that follow the end while the reader is there, older ones above, the newest merged in every few seconds. */
final class PaneTxView implements PaneTxModel.Listener {
    private static final long LIVE_MS = 4000;

    private final Activity host;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final PaneTxModel model;
    private final FrameLayout root;
    private final PaneTxFollow follow;
    private final PaneTxMemory memory;
    private final LinearLayout head;
    private final PaneTxList list;
    private final LinearLayout foot;
    private final TextView parent;
    private final TextView away;
    private final LinearLayout items;
    private final PaneTxTrail trail = new PaneTxTrail();
    private final PaneTxSelect select;
    private final PaneTxBar bar;
    private final PaneTxCopyAll copyAll;
    private final PaneTxSearch search;
    private final PaneTxMarks marks;
    private final PaneTxPins pins;
    private final PaneTxPinsPanel pinned;
    private final PaneTxReader reader;
    private final Runnable tick = this::tick;
    private Palette p;
    private Button latest;
    private boolean live;
    private boolean homeLive;
    private boolean shown;
    private boolean selecting;
    private Runnable pageRead;

    /** `pane` is the pane whose session this shows: the pictures in an agent's reply are files on its host. `paths` opens a project path a reply names; null where no pane's project is in reach. */
    PaneTxView(Activity host, Palette p, String pane, PaneReplySpans.Paths paths) {
        this.host = host;
        this.p = p;
        model = new PaneTxModel(host, this);
        reader = new PaneTxReader(host);
        root = new FrameLayout(host);
        search = new PaneTxSearch(host, p, this::pick);
        pins = new PaneTxPins(host, p, this::pinsChanged);
        pinned = new PaneTxPinsPanel(host, p, pins, (id, at) -> pick(id, at, null));
        LinearLayout col = UiKit.column(host);
        parent = UiKit.text(host, "", 13, p.accentText, false);
        parent.setPadding(UiKit.dp(host, 14), UiKit.dp(host, 8), UiKit.dp(host, 14), UiKit.dp(host, 8));
        parent.setVisibility(View.GONE);
        parent.setOnClickListener(v -> go(model.page.parentId));
        away = UiKit.text(host, "\u2039 Back", 13, p.accentText, true);
        away.setPadding(UiKit.dp(host, 14), UiKit.dp(host, 8), UiKit.dp(host, 14), UiKit.dp(host, 8));
        away.setVisibility(View.GONE);
        away.setOnClickListener(v -> back());
        bar = new PaneTxBar(host, p, this::top, () -> search.open(model.id()), pinned::open, this::startSelecting, this::go);
        copyAll = new PaneTxCopyAll(host, p);
        ScrollView scroll = new ScrollView(host);
        LinearLayout content = UiKit.column(host);
        int side = UiKit.dp(host, 12);
        content.setPadding(side, UiKit.dp(host, 8), side, UiKit.dp(host, 72));
        head = UiKit.column(host);
        items = UiKit.column(host);
        list = new PaneTxList(host, p, items, pane, pins, paths);
        select = new PaneTxSelect(host, p, items, this::stopSelecting);
        marks = new PaneTxMarks(host, p, items, scroll, content, list::hitBlock, "none loaded");
        foot = UiKit.column(host);
        content.addView(head);
        content.addView(items);
        content.addView(foot);
        scroll.addView(content);
        col.addView(away);
        col.addView(parent);
        col.addView(select.view());
        col.addView(marks.view());
        col.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));
        root.addView(search.view(), new FrameLayout.LayoutParams(-1, -1));
        root.addView(pinned.view(), new FrameLayout.LayoutParams(-1, -1));
        follow = new PaneTxFollow(host, scroll, content, this::reached);
        memory = new PaneTxMemory(host, scroll, items, list, follow, model);
        makeLatest();
        paint();
    }

    View view() {
        return root;
    }

    /** The session's header as the server last sent it; null before the first page lands. */
    PaneTxPage page() {
        return model.page;
    }

    /** Runs on the main thread each time the session's header may have changed (a page landed). */
    void onPage(Runnable read) {
        pageRead = read;
    }

    /** The transcript is what the page shows, or the terminal screen is: the chip in the header goes with it. */
    void visible(boolean on) {
        root.setVisibility(on ? View.VISIBLE : View.GONE);
        bar.cover(!on);
        if (on) marks.rescan(); // hidden texts are not searched
    }

    /** The totals chip, for the page's header row. */
    View chip() {
        return bar.chip();
    }

    /** What the chip opens, for the place under the header. */
    View detail() {
        return bar.detail();
    }

    /** A different session starts over; the same one is left as it is. `needsYou` is whether the agent is waiting for the person now: only then is its last message read aloud. */
    void open(String sessionId, boolean isLive, boolean needsYou) {
        homeLive = isLive;
        if (trail.away()) {
            trail.rehome(sessionId);
            return;
        }
        live = isLive;
        if (sessionId.equals(model.id())) return;
        start(sessionId);
        reader.begin(needsYou);
    }

    /** A session read from the all-sessions pin list: it opens at the pinned message `hit` and does not follow the end. */
    void openAt(String sessionId, String hit, long at) {
        openAt(sessionId, hit, at, null);
    }

    /** As above, from a search of what was said: `query`, when given, is marked in every message drawn. */
    void openAt(String sessionId, String hit, long at, String query) {
        homeLive = false;
        live = false;
        start(sessionId, hit, at, query);
    }

    private void start(String sessionId) {
        start(sessionId, null, null, null);
    }

    /** A search result or a jump: the message is outlined, and the session opens at it, not where it was left. `query` is marked in every message drawn. */
    private void pick(String hit, long at, String query) {
        memory.leave();
        list.hit(hit);
        marks.show(query);
        model.load(at, PaneTxModel.Mode.START);
    }

    private void start(String sessionId, String hit, Long at, String query) {
        selecting = false;
        select.stop();
        model.reset(sessionId);
        reader.begin(false);
        marks.clear();
        if (query != null) marks.show(query);
        copyAll.setSession(sessionId);
        pins.open(sessionId);
        follow.followEnd();
        list.reset();
        list.hit(hit);
        memory.begin(at == null);
        refresh();
        if (at == null) model.load(null, PaneTxModel.Mode.REPLACE);
        else model.load(at, PaneTxModel.Mode.START);
    }

    /** A parent or sub-agent link: read that session here, with the way back to this one. */
    private void go(String sessionId) {
        if (sessionId == null || sessionId.isEmpty() || sessionId.equals(model.id())) return;
        trail.leave(model.id());
        live = false;
        start(sessionId);
    }

    private void startSelecting() {
        selecting = true;
        select.start();
        chrome();
    }

    private void stopSelecting() {
        selecting = false;
        select.stop();
        // Drawing the messages afresh makes the text plain again and drops the selection.
        list.reset();
        refresh();
    }

    void show() {
        shown = true;
        handler.removeCallbacks(tick);
        handler.post(tick);
    }

    void hide() {
        shown = false;
        memory.flush();
        handler.removeCallbacks(tick);
    }

    void release() {
        hide();
        bar.release();
        search.release();
        list.release();
        reader.release();
    }

    /** Closes the search, the pinned list or select mode, else goes back along the sub-agent links; false when there was nothing to undo, so the page may go back. */
    boolean back() {
        if (pinned.isOpen()) {
            pinned.close();
            return true;
        }
        if (search.isOpen()) {
            search.close();
            return true;
        }
        if (selecting) {
            stopSelecting();
            return true;
        }
        if (!trail.away()) return false;
        String to = trail.back();
        live = !trail.away() && homeLive;
        start(to);
        return true;
    }

    private void pinsChanged() {
        pinned.update();
        chrome();
    }

    void relook(Palette next) {
        p = next;
        list.relook(p);
        bar.relook(p);
        copyAll.relook(p);
        search.relook(p);
        select.relook(p);
        away.setTextColor(p.accentText);
        pins.relook(p);
        pinned.relook(p);
        marks.relook(p);
        root.removeView(latest);
        makeLatest();
        paint();
        refresh();
    }

    private void paint() {
        root.setBackgroundColor(p.page);
        parent.setTextColor(p.accentText);
    }

    private void makeLatest() {
        latest = UiKit.button(host, p, "Latest", UiKit.PRIMARY, v -> {
            model.forgetAutoLoads();
            memory.forget();
            list.hit(null);
            marks.clear();
            model.load(null, PaneTxModel.Mode.REPLACE);
        });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
        lp.setMargins(0, 0, UiKit.dp(host, 12), UiKit.dp(host, 14));
        // Under the search and pinned panels, over the messages.
        root.addView(latest, 1, lp);
        latest.setVisibility(View.GONE);
    }

    /** With older messages not loaded, the session's real first message, not just the oldest one loaded. */
    private void top() {
        memory.leave();
        if (model.cursor != null) model.load(0L, PaneTxModel.Mode.START);
        else follow.scrollToTop();
    }

    private void tick() {
        if (!shown) return;
        if (live && !selecting && model.later == null && !model.gone && !memory.seeking()) model.load(null, PaneTxModel.Mode.MERGE);
        handler.postDelayed(tick, LIVE_MS);
    }

    @Override
    public void changed(PaneTxModel.Mode how) {
        if (how == PaneTxModel.Mode.REPLACE) {
            // Coming back to a spot, the end is not where the first page should put the reader.
            if (memory.seeking()) follow.unpin();
            else follow.followEnd();
        } else if (how == PaneTxModel.Mode.START) follow.startAtTop();
        else if (how == PaneTxModel.Mode.OLDER) follow.holdPlace();
        refresh();
        if (memory.seeking()) memory.step();
        else if (model.error == null && !model.gone) model.pageBackIfSparse();
    }

    /** Reaching the top reads on backwards by itself. */
    private void reached(PaneTxLogic.Ends ends) {
        Long older = follow.userMoved() && !selecting ? PaneTxLogic.olderOnTop(ends, model.cursor, model.busy, model.gone) : null;
        if (older != null) model.load(older, PaneTxModel.Mode.OLDER);
        if (!selecting) memory.moved(ends);
        chrome();
    }

    /** The session's project and title, which a pin, the translator and a downloaded file's name need. */
    private void describe() {
        if (model.page == null) return;
        if (pageRead != null) pageRead.run();
        pins.describe(model.page.project, model.page.title);
        copyAll.setTitle(model.page.title);
    }

    private void chrome() {
        latest.setVisibility(!selecting && (follow.away() || model.later != null) ? View.VISIBLE : View.GONE);
        // Out of the steward bubble's column when it has been dragged to the bottom-right.
        FrameLayout.LayoutParams at = (FrameLayout.LayoutParams) latest.getLayoutParams();
        int clear = StewardBubble.clearRight(host, 12);
        if (at.rightMargin != clear) {
            at.rightMargin = clear;
            latest.setLayoutParams(at);
        }
        away.setVisibility(trail.away() ? View.VISIBLE : View.GONE);
        describe();
        if (model.entries.isEmpty() || selecting) bar.hide();
        else bar.update(model.page == null ? null : model.page.totals, model.page == null ? null : model.page.children, follow.down() || model.cursor != null, model.busy, pins.list().size());
        boolean sub = model.page != null && model.page.parentId != null;
        parent.setVisibility(sub ? View.VISIBLE : View.GONE);
        if (sub) parent.setText(model.page.parentLine());
    }

    private void refresh() {
        head.removeAllViews();
        foot.removeAllViews();
        if (model.error != null) head.addView(PaneTxFoot.note(host, "Could not load transcript: " + model.error, p.bad));
        if (!model.entries.isEmpty()) head.addView(copyAll.view(), UiKit.lp(-2, -2, 0, 0, 0, UiKit.dp(host, 8)));
        if (model.cursor != null) head.addView(more("Load earlier", model.cursor, PaneTxModel.Mode.OLDER), UiKit.lp(-1, -2, 0, 0, 0, UiKit.dp(host, 8)));
        describe();
        if (list.draw(model.entries)) marks.rescan();
        reader.entries(model.entries, model.page != null, live);
        if (selecting) select.enable();
        if (model.gone && !model.entries.isEmpty()) foot.addView(PaneTxFoot.note(host, "This session is no longer there \u2014 these are its last messages.", p.muted));
        if (model.later != null) foot.addView(more("Load later", model.later, PaneTxModel.Mode.LATER), UiKit.lp(-1, -2, 0, UiKit.dp(host, 8), 0, 0));
        if (model.page != null && model.entries.isEmpty()) foot.addView(PaneTxFoot.note(host, "Nothing to show yet.", p.muted));
        if (model.busy && model.entries.isEmpty()) foot.addView(PaneTxFoot.note(host, "Loading\u2026", p.muted));
        chrome();
    }

    private Button more(String label, Long at, PaneTxModel.Mode mode) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, v -> model.load(at, mode));
        b.setEnabled(!model.busy);
        return b;
    }
}
