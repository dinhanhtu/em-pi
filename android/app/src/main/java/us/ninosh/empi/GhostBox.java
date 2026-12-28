package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * A text field that completes what is typed from the messages sent from this phone, the same list as the message box (the
 * web's GhostInput and GhostTextarea). Grey text follows the caret and a line under the field offers the whole message to tap.
 * Callers keep using {@link #field()} for text, filters and listeners, and put {@link #view()} where the field was.
 */
final class GhostBox {
    private final ComposeField field;
    private final LinearLayout root;

    GhostBox(Activity host, Palette p, String hint, boolean multiline) {
        field = new ComposeField(host, p, hint);
        if (!multiline) field.setSingleLine();
        // a field that is switched off while a request runs must take its tap line with it
        root = new LinearLayout(host) {
            @Override
            public void setEnabled(boolean on) {
                super.setEnabled(on);
                field.setEnabled(on);
            }
        };
        root.setOrientation(LinearLayout.VERTICAL);
        TextView hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setOnClickListener(v -> field.accept());
        hit.setVisibility(View.GONE);
        field.onHit(() -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        });
        root.addView(field, UiKit.wide(host, 0));
        root.addView(hit, UiKit.wide(host, 4));
        field.recent(sent(host));
    }

    private static List<String> sent(Activity host) {
        return new ComposeStore(host).recent();
    }

    ComposeField field() {
        return field;
    }

    View view() {
        return root;
    }
}
