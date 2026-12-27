package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.AbsoluteSizeSpan;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.TextView;

/** The steward's report under the chip: what is being asked, the answer and when it was written, or why it failed. Clamped to three lines while the details are shut. */
final class PaneStewReport {
    private final Palette p;
    private final TextView text;

    PaneStewReport(Activity host, Palette p) {
        this.p = p;
        text = UiKit.text(host, "", 14, p.text, false);
        text.setPadding(0, UiKit.dp(host, 4), 0, UiKit.dp(host, 4));
        text.setVisibility(View.GONE);
    }

    View view() {
        return text;
    }

    void show(StewardJob.Report r, boolean open, long now) {
        boolean failed = "failed".equals(r.state);
        if ("idle".equals(r.state) && r.error == null) {
            text.setVisibility(View.GONE);
            return;
        }
        String body = r.working() ? (r.asked.isEmpty() ? "Writing the report\u2026" : "Asking: " + r.asked + "\u2026") : failed ? r.error : r.text;
        SpannableStringBuilder out = new SpannableStringBuilder(body == null ? "" : body);
        if ("done".equals(r.state) && r.at > 0) {
            int from = out.length();
            out.append(" ").append(r.asked.isEmpty() ? "" : "Answer to \"" + r.asked + "\", ").append(PaneOrder.timeAgo(r.at, now));
            out.setSpan(new AbsoluteSizeSpan(12, true), from, out.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            out.setSpan(new ForegroundColorSpan(p.muted), from, out.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        text.setText(out);
        text.setTextColor(failed ? p.bad : p.text);
        text.setMaxLines(open ? Integer.MAX_VALUE : 3);
        text.setEllipsize(open ? null : TextUtils.TruncateAt.END);
        text.setVisibility(View.VISIBLE);
    }
}
