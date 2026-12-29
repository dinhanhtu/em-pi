package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The card's branch line and usage line (web PaneList.tsx): shut, one line with cost and context, the two worth a
 * glance; a tap lists the token split and the latest reply's, and opens the model, account and quota details.
 */
final class PaneHeadUsage implements PaneSection {
    private final Palette p;
    private final LinearLayout root;
    private final TextView dir;
    private final TextView git;
    private final TextView commit;
    private final TextView toggle;
    private final LinearLayout details;
    private final TextView totals;
    private final TextView split;
    private final TextView last;
    private final PaneHeadAccount account;
    private boolean open;
    private String line = "";

    PaneHeadUsage(Activity host, Palette p) {
        this.p = p;
        root = UiKit.column(host);
        dir = UiKit.text(host, "", 13, p.muted, false);
        dir.setSingleLine();
        dir.setEllipsize(android.text.TextUtils.TruncateAt.START); // the end of a path is the part that tells folders apart
        git = UiKit.text(host, "", 13, p.muted, false);
        commit = UiKit.text(host, "", 13, p.muted, false);
        commit.setSingleLine();
        commit.setEllipsize(android.text.TextUtils.TruncateAt.END);
        toggle = UiKit.text(host, "", 13, p.muted, true);
        toggle.setMinHeight(UiKit.dp(host, 44));
        toggle.setGravity(Gravity.CENTER_VERTICAL);
        toggle.setOnClickListener(v -> {
            open = !open;
            show();
        });
        details = UiKit.column(host);
        totals = UiKit.text(host, "", 13, p.muted, false);
        split = UiKit.text(host, "", 13, p.muted, false);
        last = UiKit.text(host, "", 13, p.muted, false);
        account = new PaneHeadAccount(host, p);
        details.addView(totals);
        details.addView(split);
        details.addView(last);
        details.addView(account.view());
        root.addView(dir);
        root.addView(git);
        root.addView(commit);
        root.addView(toggle);
        root.addView(details);
        show();
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        String folder = PaneHeadFormat.folder(pane.cwd);
        dir.setText(folder);
        dir.setVisibility(folder.isEmpty() ? View.GONE : View.VISIBLE);
        String gitLine = PaneHeadFormat.gitLabel(pane.raw.optJSONObject("git"), true);
        git.setText(gitLine == null ? "" : gitLine);
        git.setVisibility(gitLine == null ? View.GONE : View.VISIBLE);
        String subject = PaneHeadFormat.lastCommit(pane.raw.optJSONObject("git"), now);
        commit.setText(subject);
        commit.setVisibility(subject.isEmpty() ? View.GONE : View.VISIBLE);
        JSONObject totalsJson = pane.raw.optJSONObject("totals");
        JSONObject context = pane.raw.optJSONObject("context");
        JSONObject latest = context == null ? null : context.optJSONObject("last");
        PaneHeadFormat.Part ctx = PaneHeadFormat.cardContext(context);
        boolean alibaba = context != null && PaneHeadFormat.ALIBABA.equals(context.optString("provider"));
        boolean any = totalsJson != null || latest != null || ctx != null || alibaba;
        line = any ? toggleText(totalsJson, ctx, alibaba) : "";
        toggle.setTextColor(ctx == null ? p.muted : PaneHeadTone.color(p, ctx.tone));
        totals.setText(totalsJson == null ? "" : PaneHeadFormat.totalsLabel(totalsJson));
        split.setText(totalsJson == null ? "" : PaneHeadFormat.tokenSplit(totalsJson));
        last.setText(latest == null ? "" : PaneHeadFormat.lastSplit(latest));
        for (TextView t : new TextView[] {totals, split, last}) t.setVisibility(t.getText().length() == 0 ? View.GONE : View.VISIBLE);
        toggle.setVisibility(any ? View.VISIBLE : View.GONE);
        account.update(pane, now);
        show();
    }

    /** "$228 · context 10% · alibaba": the cost alone (the token count follows when there is no price), the context, the plan. */
    static String toggleText(JSONObject totals, PaneHeadFormat.Part ctx, boolean alibaba) {
        List<String> parts = new ArrayList<>();
        if (totals != null) parts.add(PaneHeadFormat.totalsLabel(totals).split(" \u00b7 ")[0]);
        if (ctx != null) parts.add(ctx.text);
        if (alibaba) parts.add("alibaba");
        return String.join(" \u00b7 ", parts);
    }

    private void show() {
        toggle.setText(line + " " + (open ? "\u25b4" : "\u25be"));
        toggle.setContentDescription(open ? "Hide usage details" : "Show usage details");
        details.setVisibility(open && toggle.getVisibility() == View.VISIBLE ? View.VISIBLE : View.GONE);
    }
}
