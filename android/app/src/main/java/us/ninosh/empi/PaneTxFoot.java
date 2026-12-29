package us.ninosh.empi;

import android.app.Activity;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.function.Supplier;

/** What sits under a message, an opened result or a diff (web Bubbles.tsx EntryFoot): its time, Pin and a Copy button; and the selection that lets a reader copy part of a message. */
final class PaneTxFoot {
    private PaneTxFoot() {}

    /** "Dec 27, 14:05" in the phone's language and zone; "" when there is no usable time. */
    static String stamp(String ts) {
        try {
            return DateTimeFormatter.ofPattern("MMM d, HH:mm", Locale.getDefault()).format(Instant.parse(ts).atZone(ZoneId.systemDefault()));
        } catch (DateTimeParseException e) {
            return "";
        }
    }

    /** The small, flat look of the buttons under a message. */
    static void quiet(Activity host, Palette p, Button b) {
        b.setBackground(null);
        b.setTextColor(p.muted);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, UiKit.sp(host, 12));
        b.setMinWidth(UiKit.dp(host, 40));
        // a text link under a message, not a 40dp pill: the row under a reply took as much height as a button
        b.setMinHeight(UiKit.dp(host, 32));
        b.setMinimumHeight(UiKit.dp(host, 32));
        // UiKit.button pads 14dp a side: four of these under a message ran past the bubble and clipped Copy
        int side = UiKit.dp(host, 8);
        b.setPadding(side, 0, side, 0);
    }

    /** `time` may be empty and `copy` null, but not both. `pin` (may be null) sits before Copy. */
    static View row(Activity host, Palette p, String time, String copy, Button pin) {
        return row(host, p, time, copy == null ? null : () -> copy, pin);
    }

    /** As above, with `more` (VI, Speak; nulls skipped) between Pin and Copy, and the text to copy read when Copy is tapped. */
    static View row(Activity host, Palette p, String time, Supplier<String> copy, Button pin, Button... more) {
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView when = UiKit.text(host, time, 12, p.muted, false);
        when.setTag(PaneTxMarks.SKIP);
        row.addView(when, new LinearLayout.LayoutParams(0, -2, 1));
        if (pin != null) row.addView(pin, new LinearLayout.LayoutParams(-2, -2));
        for (Button b : more) if (b != null) row.addView(b, new LinearLayout.LayoutParams(-2, -2));
        if (copy != null) {
            Button b = PaneReplyCopy.button(host, p, "Copy", copy);
            quiet(host, p, b);
            row.addView(b, new LinearLayout.LayoutParams(-2, -2));
        }
        return row;
    }

    /** Every text in `v` can be pressed and held to select part of it; the buttons stay buttons. */
    static void selectable(View v) {
        if (v instanceof Button) return;
        if (v instanceof TextView) ((TextView) v).setTextIsSelectable(true);
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) selectable(g.getChildAt(i));
        }
    }

    /** A centred line of small status text between the messages. */
    static TextView note(Activity host, String text, int color) {
        TextView t = UiKit.text(host, text, 13, color, false);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, UiKit.dp(host, 10), 0, UiKit.dp(host, 10));
        return t;
    }
}
