package us.ninosh.empi;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;

import java.util.ArrayList;
import java.util.List;

/**
 * The system file picker for a message box's attachments. The activity that hosts the screen must hand results on:
 * <pre>
 *   protected void onActivityResult(int requestCode, int resultCode, Intent data) {
 *       if (ComposePicker.deliver(requestCode, resultCode, data)) return;
 *       ...
 *   }
 * </pre>
 */
final class ComposePicker {
    /** The request code the host's onActivityResult passes to {@link #deliver}. */
    static final int REQUEST = 4417;

    private static final String[] TYPES = {
        "image/*", "application/pdf", "text/*", "application/json", "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };

    interface Listener {
        /** What was picked, empty when the picker closed with nothing; the web says so rather than doing nothing. */
        void picked(List<Uri> uris);
    }

    // One picker is open at a time; if the process is killed meanwhile the pick is lost, as in the WebView's own chooser.
    private static Listener waiting;

    private ComposePicker() {}

    static void start(Activity host, Listener listener) {
        Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, TYPES).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        waiting = listener;
        try {
            host.startActivityForResult(open, REQUEST);
        } catch (RuntimeException e) {
            waiting = null;
            listener.picked(new ArrayList<>());
        }
    }

    /** Hands a picker result to whoever asked; false when the request code is not this picker's. */
    static boolean deliver(int requestCode, int resultCode, Intent data) {
        if (requestCode != REQUEST) return false;
        Listener l = waiting;
        waiting = null;
        List<Uri> uris = new ArrayList<>();
        if (resultCode == Activity.RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
            else if (data.getData() != null) uris.add(data.getData());
        }
        if (l != null) l.picked(uris);
        return true;
    }
}
