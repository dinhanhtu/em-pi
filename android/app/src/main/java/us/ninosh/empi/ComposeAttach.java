package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** What is attached to a message: pictures and files picked, uploaded, and shown as tiles that a tap removes (the web's useAttachments). */
final class ComposeAttach {
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final HorizontalScrollView scroll;
    private final LinearLayout tiles;
    private final TextView note;
    private final LinearLayout root;
    private final List<ComposeUpload.Sent> files = new ArrayList<>();
    private int uploading;
    private String error;

    /** `changed` runs on the main thread whenever what is attached, or whether it is still uploading, changes. */
    ComposeAttach(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        root = UiKit.column(host);
        scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        tiles = UiKit.row(host);
        scroll.addView(tiles);
        note = UiKit.text(host, "", 12, p.muted, false);
        root.addView(scroll, UiKit.wide(host, 6));
        root.addView(note, UiKit.wide(host, 4));
        draw(); // not render(): the owner's callback reads this object, which is not assigned yet
    }

    View view() {
        return root;
    }

    List<String> paths() {
        List<String> out = new ArrayList<>();
        for (ComposeUpload.Sent s : files) out.add(s.path);
        return out;
    }

    boolean busy() {
        return uploading > 0;
    }

    boolean empty() {
        return files.isEmpty();
    }

    void clear() {
        files.clear();
        error = null;
        render();
    }

    void fail(String message) {
        error = message;
        render();
    }

    /** Opens the system picker; the host activity must pass its result on through {@link ComposePicker#deliver}. */
    void pick() {
        error = null;
        ComposePicker.start(host, uris -> {
            // A picker that closes without a file sends nothing; say so rather than doing nothing.
            if (uris.isEmpty()) fail("The picker gave no file. Try again, or pick from Gallery or Files.");
            for (Uri u : uris) upload(u);
        });
    }

    /** Opens the camera; the photo goes up like a picked file. */
    void shoot() {
        error = null;
        boolean opened = ComposePicker.camera(host, uris -> {
            if (uris.isEmpty()) fail("The camera gave no picture. Try again, or pick from Gallery or Files.");
            for (Uri u : uris) upload(u);
        });
        if (!opened) fail("This phone has no camera app to open. Pick from Gallery or Files.");
    }

    /** Attaches a picture the server already has, by its path and without uploading it again (the web's choose). */
    void add(String path, Bitmap thumb) {
        error = null;
        for (ComposeUpload.Sent s : files) {
            if (s.path.equals(path)) {
                render();
                return;
            }
        }
        files.add(new ComposeUpload.Sent(path, path.substring(path.lastIndexOf('/') + 1), thumb));
        render();
    }

    private void upload(Uri uri) {
        uploading++;
        render();
        Bg.run(host, () -> ComposeUpload.send(host, uri), (sent, e) -> {
            uploading--;
            if (e != null) error = ComposeSend.error(e);
            else files.add(sent);
            render();
        });
    }

    private void render() {
        draw();
        changed.run();
    }

    private void draw() {
        tiles.removeAllViews();
        for (ComposeUpload.Sent s : new ArrayList<>(files)) tiles.addView(tile(s), UiKit.lp(ViewGroup.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 56), 0, 0, UiKit.dp(host, 8), 0));
        scroll.setVisibility(files.isEmpty() ? View.GONE : View.VISIBLE);
        String text = uploading > 0 ? "Uploading\u2026" : error;
        note.setText(text == null ? "" : text);
        note.setTextColor(uploading == 0 && error != null ? p.bad : p.muted);
        note.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private View tile(ComposeUpload.Sent s) {
        FrameLayout f = new FrameLayout(host);
        View body;
        if (s.thumb != null) {
            ImageView img = new ImageView(host);
            img.setImageBitmap(s.thumb);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            img.setAdjustViewBounds(true);
            body = img;
        } else {
            TextView name = UiKit.text(host, s.name, 12, p.text, false);
            name.setMaxWidth(UiKit.dp(host, 140));
            name.setSingleLine();
            name.setGravity(Gravity.CENTER_VERTICAL);
            name.setBackground(UiKit.shape(host, p.surface, p.border, 1, 8));
            name.setPadding(UiKit.dp(host, 10), 0, UiKit.dp(host, 24), 0);
            body = name;
        }
        f.addView(body, new FrameLayout.LayoutParams(s.thumb != null ? UiKit.dp(host, 56) : ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT));
        TextView x = UiKit.text(host, "\u00d7", 14, Color.WHITE, true);
        x.setBackground(UiKit.shape(host, 0xaa000000, 0, 0, 999));
        x.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(UiKit.dp(host, 22), UiKit.dp(host, 22), Gravity.TOP | Gravity.END);
        at.setMargins(0, UiKit.dp(host, 2), UiKit.dp(host, 2), 0);
        f.addView(x, at);
        f.setContentDescription("Remove " + s.name);
        f.setOnClickListener(v -> {
            files.remove(s);
            render();
        });
        return f;
    }
}
