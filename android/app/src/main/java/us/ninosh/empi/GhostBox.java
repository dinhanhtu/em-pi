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
 * {@link #checked} adds the grammar check (a Check button, and Ctrl-G on a hardware keyboard) under the field.
 */
final class GhostBox {
    private final Activity host;
    private final Palette p;
    private final ComposeField field;
    private final LinearLayout root;

    GhostBox(Activity host, Palette p, String hint, boolean multiline) {
        this.host = host;
        this.p = p;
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

    /** Gives the field the grammar check of the message box; call it before the view is placed. */
    GhostBox checked() {
        ComposeCheckView check = new ComposeCheckView(host, p, () -> field.getText().toString(), text -> ComposeCheckView.fill(field, text));
        field.onCheck(check::run);
        field.changed(() -> check.typed(field.getText().toString()));
        root.addView(UiKit.bar(host, check.button()), UiKit.wide(host, 4));
        root.addView(check.list(), UiKit.wide(host, 4));
        return this;
    }

    ComposeField field() {
        return field;
    }

    View view() {
        return root;
    }
}
