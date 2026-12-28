package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

/** "The file text (for editing by hand)": a fold holding the routine's text in a monospace box. */
final class RoutineRawText {
    private static final String TITLE = "The file text (for editing by hand) ";

    private final LinearLayout root;
    private final EditText box;
    private boolean setting;

    /** `edited` runs when the person types, not when {@link #set} replaces the text. */
    RoutineRawText(Activity host, Palette p, int rows, Runnable edited) {
        root = UiKit.column(host);
        box = UiKit.field(host, p, "", true);
        box.setTypeface(Typeface.MONOSPACE);
        box.setTextSize(12);
        box.setMinLines(rows);
        box.setHorizontallyScrolling(true);
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        box.setVisibility(View.GONE);
        box.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (!setting) edited.run();
            }
        });
        root.addView(UiKit.button(host, p, TITLE + "\u25be", UiKit.PLAIN, v -> {
            boolean open = box.getVisibility() != View.VISIBLE;
            box.setVisibility(open ? View.VISIBLE : View.GONE);
            ((Button) v).setText(TITLE + (open ? "\u25b4" : "\u25be"));
        }));
        root.addView(box, UiKit.wide(host, 4));
    }

    View view() {
        return root;
    }

    String text() {
        return box.getText().toString();
    }

    void set(String yaml) {
        setting = true;
        box.setText(yaml);
        setting = false;
    }
}
