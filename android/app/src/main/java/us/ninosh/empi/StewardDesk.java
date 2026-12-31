package us.ninosh.empi;

import android.app.Activity;
import android.text.TextUtils;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * One steward for all agent panes, in the bubble's sheet over the list (web/src/ui/StewardDesk.tsx): who needs you and what each asks, a report
 * a cheap model writes across them that can be read aloud, and a box for questions. It only reports and passes on.
 */
final class StewardDesk {
    private static final int SHOWN = 3;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final StewardHost app;
    private final Runnable onGateChanged;
    private final StewardJob job;
    private final StewardTell tell;
    private final StewardVoice voice;
    private final StewardCards cards;
    private final StewardTalk talk;
    private final Card card;
    private final TextView summary;
    private final TextView hint;
    private final ImageView speaker;
    private final LinearLayout gateList;
    private final Map<String, GateCard> gateCards = new HashMap<>();
    private final LinearLayout needs;
    private final TextView report;
    private StewardLogic.Desk desk = new StewardLogic.Desk();
    private List<PaneInfo> allPanes = new ArrayList<>();
    private List<GateInfo> gates = new ArrayList<>();
    private Set<String> before;
    private long now;

    StewardDesk(Activity host, Palette p, StewardHost app, Runnable onGateChanged) {
        this.host = host;
        this.p = p;
        this.app = app;
        this.onGateChanged = onGateChanged;
        job = new StewardJob(host, "/api/steward", this::reported);
        tell = new StewardTell(host, job);
        voice = new StewardVoice(host, p, this::drawHead);
        cards = new StewardCards(host, p, app::openPane);
        talk = new StewardTalk(host, p, app, voice, this::ask, () -> ask(""));
        view = UiKit.column(host);
        card = new Card(host).pill(p);
        view.addView(card);

        summary = UiKit.text(host, "", 15, p.text, true);
        hint = UiKit.text(host, "", 13, p.muted, false);
        LinearLayout words = UiKit.column(host);
        words.addView(summary);
        words.addView(hint);
        words.setContentDescription("Steward for all panes");
        speaker = NavGlyph.button(host, R.drawable.ic_nav_speaker, p.text, v -> voice.toggle(readable()));
        LinearLayout head = UiKit.row(host);
        head.setGravity(android.view.Gravity.CENTER_VERTICAL);
        head.addView(words, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(speaker);
        card.body.addView(head);
        gateList = UiKit.column(host);
        gateList.setVisibility(View.GONE);
        card.body.addView(gateList, UiKit.wide(host, 6));
        needs = UiKit.column(host);
        card.body.addView(needs, UiKit.wide(host, 6));
        report = UiKit.text(host, "", 14, p.text, false);
        card.body.addView(report, UiKit.wide(host, 6));
        card.body.addView(cards.view, UiKit.wide(host, 6));
        card.body.addView(talk.view, UiKit.wide(host, 8));
        drawHead();
        reported(job.report());
    }

    /** Read from the panes each poll; a pane that began waiting since the last look gets a word. */
    void update(List<PaneInfo> panes, List<GateInfo> openGates, long at) {
        now = at;
        gates = openGates == null ? new ArrayList<>() : openGates;
        desk = StewardLogic.deskGlance(panes);
        allPanes = panes;
        List<PaneInfo> fresh = StewardLogic.newlyWaiting(before, desk);
        before = StewardLogic.waitingIds(desk);
        drawHead();
        drawGates();
        drawNeeds();
        drawReport(job.report());
        if (fresh.isEmpty()) return;
        if (PaneListPrefs.flag(host, PaneListPrefs.STEWARD_AUTO, false)) {
            if (!job.report().working()) ask("");
        } else if (speaks()) {
            voice.speak(StewardLogic.needsSentence(fresh));
        }
    }

    /** The counts the bubble shows, as of the last poll. */
    StewardLogic.Desk glance() {
        return desk;
    }

    /** Leaving the screen: nothing is read aloud or recorded afterwards, and a report still coming is dropped. */
    void stop() {
        job.stop();
        voice.stop();
        talk.release();
    }

    /** The activity is going away. */
    void shutdown() {
        stop();
        voice.shutdown();
    }

    private boolean speaks() {
        return voice.available() && PaneListPrefs.flag(host, PaneListPrefs.STEWARD_VOICE, true);
    }

    private void say(String text) {
        if (text != null && !text.isEmpty() && speaks()) voice.speak(text);
    }

    /** "tell raspberry to ..." needs no model; anything else is for the steward's. */
    private void ask(String q) {
        if (q.isEmpty()) {
            run(q);
            return;
        }
        tell.forward(q, said -> {
            if (said == null) run(q);
            else say(said);
        });
    }

    private void run(String q) {
        job.run(q, talk.settings.model(), talk.settings.focus(), this::say);
    }

    private String readable() {
        StewardJob.Report r = job.report();
        return "done".equals(r.state) && !r.text.isEmpty() ? r.text : StewardLogic.deskPlain(desk);
    }

    private void reported(StewardJob.Report r) {
        talk.working(r.working());
        cards.show(r);
        drawReport(r);
    }

    private void drawHead() {
        summary.setText(StewardLogic.deskSummary(desk));
        String h = StewardLogic.deskHint(desk);
        if (!gates.isEmpty()) {
            String g = gates.size() + (gates.size() == 1 ? " pending approval" : " pending approvals");
            h = h.isEmpty() ? g : g + " \u00b7 " + h;
        }
        hint.setText(h);
        hint.setVisibility(h.isEmpty() ? View.GONE : View.VISIBLE);
        speaker.setVisibility(voice.available() ? View.VISIBLE : View.GONE);
        speaker.setColorFilter(voice.reading() ? p.accentText : p.text);
        speaker.setContentDescription(voice.reading() ? "Stop reading" : "Read the report aloud");
    }

    private void drawGates() {
        Set<String> alive = new HashSet<>();
        for (GateInfo g : gates) alive.add(g.id);
        gateCards.keySet().removeIf(id -> !alive.contains(id));
        gateList.removeAllViews();
        for (GateInfo g : gates) {
            GateCard gc = gateCards.get(g.id);
            if (gc == null) {
                gc = new GateCard(host, p, onGateChanged::run, app::openPane);
                gateCards.put(g.id, gc);
            }
            gc.update(g, now, null, GatePanes.NONE, allPanes);
            gateList.addView(gc.card, UiKit.wide(host, 6));
        }
        gateList.setVisibility(gates.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void drawNeeds() {
        needs.removeAllViews();
        List<PaneInfo> waiting = desk.waiting;
        for (PaneInfo w : waiting.subList(0, Math.min(SHOWN, waiting.size()))) {
            LinearLayout row = UiKit.column(host);
            row.setPadding(0, UiKit.dp(host, 6), 0, UiKit.dp(host, 6));
            row.addView(UiKit.text(host, w.title(), 14, p.text, true));
            if ((w.name == null || w.name.isEmpty()) && w.sessionTitle != null && !w.sessionTitle.isEmpty()) row.addView(UiKit.text(host, w.sessionTitle, 12, p.muted, false));
            TextView line = UiKit.text(host, StewardLogic.needLine(w), 13, p.muted, false);
            line.setMaxLines(2);
            line.setEllipsize(TextUtils.TruncateAt.END);
            row.addView(line);
            row.setOnClickListener(v -> app.openPane(w.id));
            UsageTouch.named(row, "Open a pane that needs you");
            needs.addView(row);
        }
        if (waiting.size() > SHOWN) needs.addView(UiKit.text(host, "and " + (waiting.size() - SHOWN) + " more below", 13, p.muted, false));
    }

    private void drawReport(StewardJob.Report r) {
        boolean failed = "failed".equals(r.state);
        if ("idle".equals(r.state) && r.error == null) {
            report.setVisibility(View.GONE);
            return;
        }
        String body;
        if (r.working()) body = r.asked.isEmpty() ? "Writing the report\u2026" : "Asking: " + r.asked + "\u2026";
        else body = failed ? r.error : r.text;
        String when = "";
        if ("done".equals(r.state) && r.at > 0) when = " " + (r.asked.isEmpty() ? "" : "Answer to \"" + r.asked + "\", ") + PaneOrder.timeAgo(r.at, now == 0 ? System.currentTimeMillis() : now);
        report.setText(body == null ? "" : body + when);
        report.setTextColor(failed ? p.bad : p.text);
        report.setVisibility(View.VISIBLE);
    }
}
