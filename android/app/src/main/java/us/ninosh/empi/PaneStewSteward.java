package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.List;

/**
 * The agent's state at a glance for one pane (web/src/ui/Steward.tsx): a status chip that opens the details, a report in plain words
 * that a cheap model writes on request or when a run ends and that can be read aloud, and what can be done to the agent. The
 * steward only reports; it types nothing into the pane. The chip goes in the page's top row, the rest under it.
 */
final class PaneStewSteward implements PaneSection {
    interface Hooks {
        /** The pane's name was saved: the page reads the list again. */
        void renamed();

        /** A Session action went through; `paneClosed` means the pane is gone and the page should be left. */
        void agentActed(boolean paneClosed);

        /** The pane's model, context or account was changed by a typed command. */
        void changed();
    }

    private static final String OPEN = "steward-open";

    private final Activity host;
    private final Hooks hooks;
    private final StewardHost app;
    private final PaneStewFeed feed;
    private final PaneStewChip chipBox;
    private final LinearLayout root;
    private Palette p;
    private PaneInfo pane;
    private long now;
    private String before;
    private boolean shown;
    private boolean open;
    private boolean accountOpened;
    private StewardJob job;
    private StewardVoice voice;
    private PaneStewHead head;
    private PaneHeadAccount details;
    private PaneStewActions actions;
    private PaneStewReport report;
    private LinearLayout talkBox;
    private StewardTalk talk;

    /** Without an app around it the details have no question box. */
    PaneStewSteward(Activity host, Palette p, Hooks hooks) {
        this(host, p, hooks, null);
    }

    /** `app` is what the question box needs: the file picker, the microphone prompt and opening a pane. */
    PaneStewSteward(Activity host, Palette p, Hooks hooks, StewardHost app) {
        this.host = host;
        this.p = p;
        this.hooks = hooks;
        this.app = app;
        open = PaneListPrefs.flag(host, OPEN, false);
        feed = new PaneStewFeed(host, this::draw);
        chipBox = new PaneStewChip(host, () -> {
            open = !open;
            PaneListPrefs.setFlag(host, OPEN, open);
            reloadAccount();
            draw();
        });
        root = UiKit.column(host);
        build();
    }

    /** The status chip, for the page's top row. */
    View chip() {
        return chipBox.view();
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo next, long at) {
        boolean other = pane == null || !pane.id.equals(next.id);
        pane = next;
        now = at;
        if (other) bind();
        announce();
        if (open && shown) feed.poll(pane.id, at);
        draw();
    }

    void show() {
        shown = true;
        reloadAccount();
    }

    /** The page is paused: nothing is read aloud or recorded, and the account is no longer polled. */
    void hide() {
        shown = false;
        voice.stop();
        releaseTalk();
    }

    void relook(Palette next) {
        p = next;
        build();
        if (pane != null) {
            bindParts();
            draw();
        }
    }

    void release() {
        hide();
        if (job != null) job.stop();
        voice.shutdown();
        if (actions != null) actions.release();
    }

    /** The views are made again for a new palette or pane. The voice is too: its settings view can only live in one question box. */
    private void build() {
        releaseTalk();
        if (voice != null) {
            voice.stop();
            voice.shutdown();
        }
        root.removeAllViews();
        accountOpened = false;
        talk = null;
        voice = new StewardVoice(host, p, this::drawHead);
        head = new PaneStewHead(host, p);
        details = new PaneHeadAccount(host, p);
        report = new PaneStewReport(host, p);
        talkBox = UiKit.column(host);
        root.addView(head.view(), UiKit.wide(host, 0));
        root.addView(details.view(), UiKit.wide(host, 0));
        root.addView(report.view(), UiKit.wide(host, 0));
        root.addView(talkBox, UiKit.wide(host, 4));
    }

    /** A different pane: its steward endpoint, its account and its own actions. */
    private void bind() {
        if (job != null) job.stop();
        job = new StewardJob(host, PaneHeadHttp.path(pane.id, "steward"), this::reported);
        before = null;
        build();
        bindParts();
    }

    private void bindParts() {
        if (actions != null) actions.release();
        actions = new PaneStewActions(host, p, pane, hooks, this::commandDone, () -> voice.available());
        root.addView(actions.view(), root.indexOfChild(details.view()) + 1, UiKit.wide(host, 0));
    }

    private void announce() {
        String line = PaneStewLogic.announce(before, pane.status, pane.title());
        before = pane.status;
        if (line == null) return;
        if (PaneListPrefs.flag(host, PaneListPrefs.STEWARD_AUTO, false)) {
            if (!job.report().working()) ask("");
        } else if (speaks()) {
            voice.speak(line);
        }
    }

    private boolean speaks() {
        return voice.available() && PaneListPrefs.flag(host, PaneListPrefs.STEWARD_VOICE, true);
    }

    private void say(String text) {
        if (text != null && !text.isEmpty() && speaks()) voice.speak(text);
    }

    private void ask(String q) {
        String model = PaneListPrefs.text(host, PaneListPrefs.STEWARD_MODEL, StewardLogic.SUGGESTED_MODEL).trim();
        job.run(q, model, PaneListPrefs.text(host, PaneListPrefs.STEWARD_FOCUS, "").trim(), this::say);
    }

    private void reported(StewardJob.Report r) {
        if (talk != null) talk.working(r.working());
        report.show(r, open, now == 0 ? System.currentTimeMillis() : now);
    }

    private void reloadAccount() {
        if (open && shown && pane != null) feed.refresh(pane.id);
    }

    /** A command was typed into the pane: its account is read again and the page told. */
    private void commandDone() {
        if (pane != null) feed.refresh(pane.id);
        hooks.changed();
    }

    private List<PaneHeadFormat.Part> parts() {
        return PaneStewLogic.glance(feed.data(), pane.raw == null ? null : pane.raw.optJSONObject("git"));
    }

    private String readable() {
        StewardJob.Report r = job.report();
        return "done".equals(r.state) && !r.text.isEmpty() ? r.text : PaneStewLogic.plainReport(pane.title(), pane.status, parts());
    }

    private void drawHead() {
        if (pane == null) return;
        long at = now == 0 ? System.currentTimeMillis() : now;
        head.show(PaneStewLogic.statusHint(pane.status, pane.lastChange, pane.runStart, at), parts(), voice.reading(), voice.available() ? () -> voice.toggle(readable()) : null);
    }

    private void releaseTalk() {
        if (talk != null) talk.release();
    }

    private void draw() {
        if (pane == null) return;
        chipBox.show(p, pane.status, open);
        int on = open ? View.VISIBLE : View.GONE;
        head.view().setVisibility(on);
        details.view().setVisibility(on);
        actions.view().setVisibility(on);
        talkBox.setVisibility(on);
        if (open) {
            openDetails();
            actions.update(pane, feed.data());
            drawHead();
            drawTalk();
        }
        reported(job.report());
    }

    private void openDetails() {
        LinearLayout box = (LinearLayout) details.view();
        if (!accountOpened) {
            // the card's own toggle starts shut and is not wanted here: the status chip is what opens the details
            details.update(pane, now);
            box.getChildAt(0).performClick();
            box.getChildAt(0).setVisibility(View.GONE);
            accountOpened = true;
        }
        details.update(pane, now);
    }

    /** The question box is made the first time the details open: it asks the server about notifications as it is made. */
    private void drawTalk() {
        if (talk != null || app == null) return;
        talk = new StewardTalk(host, p, app, voice, this::ask, () -> ask(""));
        // as in the web's bare box: Report now and Settings stay on the desk, this page keeps only the question line
        talk.view.getChildAt(0).setVisibility(View.GONE);
        talk.working(job.report().working());
        talkBox.addView(talk.view);
    }
}
