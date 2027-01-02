package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Pictures and documents for the steward's question (web/src/ui/Attachments.tsx): each is uploaded when picked, kept as a chip
 * that removes it when tapped, and goes into the question as "@<path>" the way the web's does.
 */
final class StewardAttach {
    /** The Attach button, for the ask row. */
    final Button button;
    /** What is attached, uploading or failed. */
    final LinearLayout strip;
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final List<StewardRaw.Uploaded> files = new ArrayList<>();
    private int uploading;
    private String error;

    /** `pickFile` opens the system picker and hands the chosen file to the receiver; `changed` runs when the Ask button's state may have. */
    StewardAttach(Activity host, Palette p, Consumer<Consumer<Uri>> pickFile, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        button = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> {
            error = null;
            draw();
            pickFile.accept(this::upload);
        });
        button.setText(UiKit.picture(host, R.drawable.ic_attach, p.text));
        button.setMinWidth(UiKit.dp(host, 44));
        button.setBackground(null); // flat like the message box's icon buttons: it sits inside the box
        button.setContentDescription("Attach a file");
        strip = UiKit.column(host);
        strip.setVisibility(View.GONE);
    }

    boolean uploading() {
        return uploading > 0;
    }

    boolean any() {
        return !files.isEmpty();
    }

    /** The question with an "@<path>" for each attached file in front of it, as the web joins them. */
    String join(String q) {
        List<String> parts = new ArrayList<>();
        for (StewardRaw.Uploaded f : files) parts.add("@" + f.path);
        if (!q.isEmpty()) parts.add(q);
        return String.join(" ", parts);
    }

    void clear() {
        files.clear();
        draw();
    }

    void disable(boolean off) {
        button.setEnabled(!off);
    }

    private void upload(Uri uri) {
        uploading++;
        draw();
        Bg.run(host, () -> StewardRaw.upload(host, uri), (up, e) -> {
            uploading--;
            if (up != null) files.add(up);
            else error = "Could not attach " + (uri.getLastPathSegment() == null ? "the file" : uri.getLastPathSegment()) + ": " + e.getMessage();
            draw();
        });
    }

    private void draw() {
        strip.removeAllViews();
        for (StewardRaw.Uploaded f : new ArrayList<>(files)) {
            Button chip = UiKit.button(host, p, f.name + " \u00d7", UiKit.PLAIN, v -> {
                files.remove(f);
                draw();
            });
            chip.setContentDescription("Remove " + f.name);
            strip.addView(chip);
        }
        if (uploading > 0) strip.addView(UiKit.text(host, "Uploading\u2026", 13, p.muted, false));
        if (error != null) strip.addView(UiKit.text(host, error, 13, p.bad, false));
        strip.setVisibility(files.isEmpty() && uploading == 0 && error == null ? View.GONE : View.VISIBLE);
        changed.run();
    }
}
