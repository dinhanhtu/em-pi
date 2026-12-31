package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

/** One past session: project, where it is open now, agent, title, size and cost; a tap previews its last prompt and reply in place, a button opens the pane it is in. */
final class SessionsCard {
    private SessionsCard() {}

    static View build(Activity host, Palette p, SessionsLogic.Session s, SessionsLogic.Open at, long now, SessionsScreen.Hooks hooks, SessionsSubs subs, SessionsPeek peek, String query) {
        LinearLayout card = UiKit.column(host);
        // a session open in a pane right now glows in the accent, as a working pane card does
        card.setBackground(at != null ? UiKit.glow(host, p, p.accent, 0.22f, 16) : UiKit.shape(host, p.surface, p.border, 1, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout top = UiKit.row(host);
        top.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, 0, 0, 0, 0);
        grow.weight = 1;
        top.addView(UiKit.text(host, s.project, 14, p.text, true), grow);
        String tag = (at != null ? "open now \u00b7 " : "") + s.agent + (SessionsLogic.isAgent(s, "alibaba") ? " \u00b7 alibaba" : "");
        top.addView(UiKit.chip(host, p, tag, at != null ? p.accentText : p.agent(s.agent), at != null));
        card.addView(top);
        card.addView(UiKit.text(host, s.title, 14, p.text, false), UiKit.wide(host, 2));
        String hit = SessionsLogic.subHit(s, query);
        // a hit that is in none of the visible lines would look like a wrong answer
        if (!hit.isEmpty()) card.addView(UiKit.text(host, "Sub-agent: " + hit, 12, p.muted, false), UiKit.wide(host, 2));
        card.addView(UiKit.text(host, SessionsLogic.sub(s, now), 12, p.muted, false), UiKit.wide(host, 2));
        card.setClickable(true);
        card.setContentDescription((peek.isOpen(s.id) ? "Hide the preview of " : "Preview ") + s.title);
        card.setOnClickListener(v -> peek.toggle(s.id));
        peek.add(card, s.id, hooks::openSession);
        if (at != null && PaneIds.valid(at.paneId)) {
            Button pane = UiKit.button(host, p, "Open the pane \u00b7 " + at.label, UiKit.PLAIN, v -> hooks.openPane(at.paneId));
            card.addView(pane, UiKit.wide(host, 6));
        }
        subs.add(card, s.id, now);
        return card;
    }
}
