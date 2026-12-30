package us.ninosh.empi;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;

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
    /** The request code of the camera; {@link #deliver} takes it too, so the host needs nothing more. */
    static final int CAMERA = 4419;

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
    // The camera writes into this file; deliver has no Context of its own to check it with.
    private static Uri shot;
    private static Context shotContext;

    private ComposePicker() {}

    static void start(Activity host, Listener listener) {
        open(host, listener, true);
    }

    /** Any kind of file, for a command's argument; a message only takes the kinds the server reads. */
    static void startAny(Activity host, Listener listener) {
        open(host, listener, false);
    }

    private static void open(Activity host, Listener listener, boolean onlyReadable) {
        Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        if (onlyReadable) open.putExtra(Intent.EXTRA_MIME_TYPES, TYPES);
        waiting = listener;
        try {
            host.startActivityForResult(open, REQUEST);
        } catch (RuntimeException e) {
            waiting = null;
            listener.picked(new ArrayList<>());
        }
    }

    /** Opens the camera app for one photo; false when the phone has none (the listener is not called then). */
    static boolean camera(Activity host, Listener listener) {
        Uri out = CameraShots.create(host);
        if (out == null) return false;
        Intent take = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, out)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        take.setClipData(ClipData.newRawUri("photo", out)); // the grant goes to the clip's uris
        shot = out;
        shotContext = host.getApplicationContext();
        waiting = listener;
        try {
            host.startActivityForResult(take, CAMERA);
            return true;
        } catch (RuntimeException e) {
            waiting = null;
            shot = null;
            shotContext = null;
            return false;
        }
    }

    /** Hands a picker or camera result to whoever asked; false when the request code is not ours. */
    static boolean deliver(int requestCode, int resultCode, Intent data) {
        if (requestCode != REQUEST && requestCode != CAMERA) return false;
        Listener l = waiting;
        waiting = null;
        List<Uri> uris = new ArrayList<>();
        if (requestCode == CAMERA) {
            // A cancelled or crashed camera app leaves an empty file: that is no photo.
            if (resultCode == Activity.RESULT_OK && shot != null && shotContext != null && CameraShots.taken(shotContext, shot)) uris.add(shot);
            shot = null;
            shotContext = null;
        } else if (resultCode == Activity.RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
            else if (data.getData() != null) uris.add(data.getData());
        }
        if (l != null) l.picked(uris);
        return true;
    }
}
