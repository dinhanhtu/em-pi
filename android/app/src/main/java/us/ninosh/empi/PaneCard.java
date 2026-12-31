package us.ninosh.empi;

import android.app.Activity;
import android.text.TextUtils;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * One pane of the Panes list. The same card object is updated on every refresh, so what is being typed into its message
 * box (and the keyboard) is not lost while the list changes under it. Each part of the card is a {@link PaneSection}.
 */
final class PaneCard implements AskHost, ComposeBox.Host {
    interface Callbacks {
        void open(String paneId);

        /** Something was sent or answered: read the list again now. */
        void changed();

        /** The "needs you" chip was tapped: the pane's notification on a full screen. */
        void popup(String paneId);
    }

    final Card card;
    private final Activity host;
    private final Palette p;
    private final Callbacks cb;
    private final LinearLayout head;
    private final TextView title;
    private final LinearLayout sub;
    private final TextView prompt;
    private final PaneHeadNotes notes;
    private final PaneHeadUsage usage;
    private final PaneHeadActivity activity;
    private final PaneReplyView reply;
    private final HorizontalScrollView imageScroll;
    private final LinearLayout imageStrip;
    private final PaneReplyFoot replyFoot;
    private List<String> shownImages = new ArrayList<>();
    private final ApprovalSection approval;
    private final AskSection ask;
    private final ComposeGhostRow ghost;
    private final ComposeBox compose;
    private final PaneQueuePanel queue;
    private final PaneHeadActions actions;
    private final List<PaneSection> sections = new ArrayList<>();
    private PaneInfo pane;

    PaneCard(Activity host, Palette p, Callbacks cb) {
        this.host = host;
        this.p = p;
        this.cb = cb;
        card = new Card(host);
        LinearLayout b = card.body;

        LinearLayout info = UiKit.column(host);
        info.setOnClickListener(v -> cb.open(pane.id));
        UsageTouch.named(info, "Open the pane from its card");
        head = UiKit.row(host);
        title = UiKit.text(host, "", 15, p.text, true);
        title.setSingleLine();
        title.setEllipsize(TextUtils.TruncateAt.END);
        head.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        info.addView(head);
        notes = new PaneHeadNotes(host, p);
        info.addView(notes.view());
        sub = UiKit.row(host);
        info.addView(sub, UiKit.wide(host, 4));
        usage = new PaneHeadUsage(host, p);
        info.addView(usage.view());
        activity = new PaneHeadActivity(host, p);
        info.addView(activity.view());
        prompt = UiKit.text(host, "", 13, p.text, true);
        prompt.setMaxLines(3);
        prompt.setEllipsize(TextUtils.TruncateAt.END);
        info.addView(prompt, UiKit.wide(host, 6));
        b.addView(info);

        reply = new PaneReplyView(host, p).text(14);
        b.addView(reply.view(), UiKit.wide(host, 8));
        imageScroll = new HorizontalScrollView(host);
        imageScroll.setHorizontalScrollBarEnabled(false);
        imageStrip = UiKit.row(host);
        imageScroll.addView(imageStrip);
        imageScroll.setVisibility(View.GONE);
        b.addView(imageScroll, UiKit.wide(host, 6));
        replyFoot = new PaneReplyFoot(host, p, reply);
        b.addView(replyFoot.view(), UiKit.wide(host, 4));
        approval = new ApprovalSection(host, p, this);
        b.addView(approval.view(), UiKit.wide(host, 8));
        ask = new AskSection(host, p, this);
        b.addView(ask.view(), UiKit.wide(host, 8));
        compose = new ComposeBox(host, p, this);
        ghost = new ComposeGhostRow(host, p, compose, cb::changed);
        b.addView(ghost.view(), UiKit.wide(host, 8));
        b.addView(compose.view(), UiKit.wide(host, 8));
        queue = new PaneQueuePanel(host, p);
        b.addView(queue.view(), UiKit.wide(host, 6));
        actions = new PaneHeadActions(host, p, reply, cb::changed);
        b.addView(actions.view(), UiKit.wide(host, 6));

        // the reply is updated before its foot, which reads it
        sections.add(notes);
        sections.add(usage);
        sections.add(activity);
        sections.add(reply);
        sections.add(replyFoot);
        sections.add(approval);
        sections.add(ask);
        sections.add(ghost);
        sections.add(compose);
        sections.add(queue);
        sections.add(actions);
    }

    void update(PaneInfo next, long now) {
        pane = next;
        boolean needs = next.needsYou();
        card.pane(p, p.dot(next.status), needs);
        title.setText(next.title());
        status();

        sub.removeAllViews();
        android.text.SpannableStringBuilder line = new android.text.SpannableStringBuilder();
        if (next.name != null && !next.name.isEmpty() && !next.project().isEmpty()) line.append(next.project()).append(" \u00b7 ");
        if (next.runStart > 0 && "working".equals(next.status)) line.append("running ").append(PaneOrder.timeAgo(next.runStart, now));
        else line.append(PaneOrder.timeAgo(next.lastChange, now));
        PaneHeadFormat.Part ctx = PaneHeadFormat.cardContext(next.raw.optJSONObject("context"));
        if (ctx != null) {
            line.append(" \u00b7 ");
            int from = line.length();
            line.append(ctx.text);
            line.setSpan(new android.text.style.ForegroundColorSpan(PaneHeadTone.color(p, ctx.tone)), from, line.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        String msgs = PaneHeadFormat.messages(next.raw);
        if (!msgs.isEmpty()) line.append(" \u00b7 ").append(msgs);
        String calls = PaneHeadFormat.toolCalls(next.raw);
        if (!calls.isEmpty()) line.append(" \u00b7 ").append(calls);
        String last = PaneHeadFormat.lastTool(next.raw);
        if (!last.isEmpty()) {
            line.append(" \u00b7 last tool ");
            int from = line.length();
            line.append(last);
            line.setSpan(new android.text.style.ForegroundColorSpan(p.accentText), from, line.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            line.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), from, line.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        String agents = PaneHeadFormat.subAgents(next.raw);
        if (!agents.isEmpty()) line.append(" \u00b7 ").append(agents);
        String age = PaneHeadFormat.taskAge(next.raw, now);
        if (!age.isEmpty()) line.append(" \u00b7 ").append(age);
        String up = PaneHeadFormat.uptime(next.raw, now);
        if (!up.isEmpty()) line.append(" \u00b7 ").append(up);
        String sid = PaneHeadFormat.sessionId(next.raw);
        if (!sid.isEmpty()) line.append(" \u00b7 session ").append(sid);
        String account = PaneHeadFormat.account(next.raw);
        if (!account.isEmpty()) line.append(" \u00b7 ").append(account);
        String machine = PaneHeadFormat.host(next.raw);
        if (!machine.isEmpty()) line.append(" \u00b7 on ").append(machine);
        TextView meta = UiKit.text(host, line, 12, p.muted, false);
        sub.addView(meta);

        // the session title (the current task) is shown under the title by PaneHeadNotes, so only a real prompt or the screen's last line goes here
        String said = next.lastPrompt != null && !next.lastPrompt.isEmpty() ? next.lastPrompt : next.lastLine();
        prompt.setText(said);
        prompt.setVisibility(said.isEmpty() ? View.GONE : View.VISIBLE);

        reply.setCollapseAll(PaneListPrefs.collapseReplies(host));
        for (PaneSection s : sections) s.update(next, now);
        updateImages(next.lastReplyImages);
        if (next.agent == null) {
            ghost.view().setVisibility(View.GONE);
            compose.view().setVisibility(View.GONE);
            queue.view().setVisibility(View.GONE);
        } else {
            compose.view().setVisibility(View.VISIBLE);
        }
    }

    /** The status word depends on whether a permission dialog is on screen, which the approval section finds out on its own. */
    private void status() {
        head.removeViews(1, head.getChildCount() - 1);
        if (pane.agent != null) head.addView(UiKit.chip(host, p, pane.agent, p.agent(pane.agent), false), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 6), 0, 0, 0));
        String model = PaneHeadFormat.cardModel(pane.raw.optJSONObject("context"));
        if (!model.isEmpty()) {
            TextView m = UiKit.chip(host, p, model, p.model(PaneHeadFormat.modelFamily(model)), true);
            m.setSingleLine();
            m.setEllipsize(TextUtils.TruncateAt.END);
            m.setMaxWidth(UiKit.dp(host, 110));
            m.setContentDescription("Model " + model);
            head.addView(m, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 6), 0, 0, 0));
        }
        TextView chip = UiKit.statusChip(host, p, "\u25CF " + PaneOrder.statusLabel(pane, approval.isOpen()), pane.status, pane.needsYou());
        if (pane.needsYou()) {
            chip.setOnClickListener(v -> cb.popup(pane.id));
            chip.setContentDescription("Open notification options full screen");
        }
        head.addView(chip, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 6), 0, 0, 0));
    }

    /** The card left the list: no more polling, microphone or timers. */
    private void updateImages(List<String> urls) {
        if (urls.equals(shownImages)) return;
        shownImages = new ArrayList<>(urls);
        imageStrip.removeAllViews();
        if (urls.isEmpty()) {
            imageScroll.setVisibility(View.GONE);
            return;
        }
        imageScroll.setVisibility(View.VISIBLE);
        int h = UiKit.dp(host, 104);
        int gap = UiKit.dp(host, 6);
        int thumbEdge = UiKit.dp(host, 240);
        for (int i = 0; i < urls.size(); i++) {
            String url = urls.get(i);
            ImageView iv = new ImageView(host);
            iv.setAdjustViewBounds(true);
            iv.setMaxHeight(h);
            iv.setMinimumWidth(UiKit.dp(host, 72));
            iv.setMinimumHeight(h);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setBackground(UiKit.shape(host, Palette.mix(p.accentText, p.surface, 0.10f), p.border, 1, 8));
            iv.setContentDescription("Open image " + (i + 1) + " of " + urls.size());
            PaneTxPicture.rounded(host, iv);
            iv.setOnClickListener(v -> PaneTxPicture.open(host, p, url));
            PaneTxPicture.load(host, url, thumbEdge, bmp -> {
                if (bmp != null) {
                    iv.setMinimumWidth(0);
                    iv.setImageBitmap(bmp);
                }
            });
            imageStrip.addView(iv, UiKit.lp(-2, h, i == 0 ? 0 : gap, 0, 0, 0));
        }
    }

    void release() {
        approval.release();
        ask.release();
        compose.release();
        ghost.release();
        queue.release();
        replyFoot.release();
    }

    @Override
    public String approvalId() {
        return approval.openId();
    }

    @Override
    public void changed() {
        cb.changed();
    }

    @Override
    public void shownChanged() {
        if (pane != null) status();
    }
}
