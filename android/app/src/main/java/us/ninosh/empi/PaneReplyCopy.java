package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.widget.Button;

import java.util.function.Supplier;

/** A button that puts text on the clipboard and says "Copied" for a moment (web CopyButton.tsx); a failure is told in a dialog. */
final class PaneReplyCopy {
    private PaneReplyCopy() {}

    static Button button(Activity host, Palette p, String label, Supplier<String> text) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, null);
        b.setOnClickListener(v -> {
            ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null) {
                new AlertDialog.Builder(host).setMessage("The clipboard is not available.").setPositiveButton("OK", null).show();
                return;
            }
            cm.setPrimaryClip(ClipData.newPlainText("em-pi", text.get()));
            b.setText("Copied");
            b.postDelayed(() -> b.setText(label), 1500);
        });
        return b;
    }
}
