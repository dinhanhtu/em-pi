package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;

/**
 * What the attention popup shows for one pane (AttentionPopup.tsx): its permission dialog, its question, the last reply in
 * full and a message box. One body is made per pane shown, because the approval and question sections follow a single pane
 * id for as long as they live.
 */
final class AttentionBody implements AskHost, ComposeBox.Host {
    /** The popup around the body. */
    interface Out {
        /** An answer or a message went through (or the pane turned out to be gone): the popup leaves. */
        void done();

        /** The permission dialog appeared or went away, which the status word in the header depends on. */
        void statusChanged();
    }

    /** The box keeps its own draft, as the web's quick box does, so text typed on the card is not taken or cleared. */
    private static final String DRAFT_PREFIX = "quick:";

    final LinearLayout view;
    private final Out out;
    private final PaneReplyView reply;
    private final ApprovalSection approval;
    private final AskSection ask;
    private final ComposeGhostRow ghost;
    private final ComposeBox compose;
    private final List<PaneSection> sections = new ArrayList<>();
    private boolean released;

    AttentionBody(Activity host, Palette p, Out out) {
        this.out = out;
        view = UiKit.column(host);
        approval = new ApprovalSection(host, p, this);
        view.addView(approval.view(), UiKit.wide(host, 0));
        ask = new AskSection(host, p, this);
        view.addView(ask.view(), UiKit.wide(host, 12));
        reply = new PaneReplyView(host, p);
        view.addView(reply.view(), UiKit.wide(host, 12));
        compose = new ComposeBox(host, p, this, DRAFT_PREFIX);
        ghost = new ComposeGhostRow(host, p, compose, this::changed);
        view.addView(ghost.view(), UiKit.wide(host, 12));
        view.addView(compose.view(), UiKit.wide(host, 12));
        sections.add(approval);
        sections.add(ask);
        sections.add(reply);
        sections.add(ghost);
        sections.add(compose);
    }

    void update(PaneInfo pane, long now) {
        for (PaneSection s : sections) s.update(pane, now);
    }

    boolean approvalOpen() {
        return approval.isOpen();
    }

    /** The popup moved on: no more polling or listening, and a late answer no longer closes anything. */
    void release() {
        released = true;
        approval.release();
        ask.release();
        compose.release();
        ghost.release();
    }

    @Override
    public String approvalId() {
        return approval.openId();
    }

    @Override
    public void changed() {
        if (!released) out.done();
    }

    @Override
    public void shownChanged() {
        if (!released) out.statusChanged();
    }
}
