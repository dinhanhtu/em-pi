package us.ninosh.empi;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Pictures and text another app shared to em-pi. The pictures are copied into the app's cache (the permission to read
 * them ends with the activity) and handed to the dashboard, which attaches them to the message box of the pane the
 * user picks. Nothing is sent until the user presses Send.
 */
final class Shared {
    static final int MAX_FILES = 6;
    static final long MAX_BYTES = 20L * 1024 * 1024;

    private final List<File> files = new ArrayList<>();
    private final List<String> types = new ArrayList<>();
    private String text = "";
    private int skipped;

    static boolean isShare(Intent intent) {
        String action = intent == null ? null : intent.getAction();
        return Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action);
    }

    /** Copies what {@code intent} carries. Blocking: run off the main thread. */
    static Shared take(Context context, Intent intent, Shared previous) {
        if (previous != null) previous.clear();
        Shared shared = new Shared();
        CharSequence words = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String clipped = words == null ? null : ShareText.clip(words.toString());
        shared.text = clipped == null ? "" : clipped;
        File dir = new File(context.getCacheDir(), "shared");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        for (Uri uri : uris(intent)) shared.copy(context, uri, dir);
        return shared;
    }

    boolean isEmpty() {
        return files.isEmpty() && text.isEmpty();
    }

    int skipped() {
        return skipped;
    }

    String json() {
        return SharedJson.build(text, types);
    }

    File file(int i) {
        return i >= 0 && i < files.size() ? files.get(i) : null;
    }

    String type(int i) {
        return types.get(i);
    }

    void clear() {
        for (File f : files) //noinspection ResultOfMethodCallIgnored
            f.delete();
        files.clear();
        types.clear();
        text = "";
    }

    @SuppressWarnings("deprecation") // the typed getters exist from API 33; minSdk is 26
    private static List<Uri> uris(Intent intent) {
        List<Uri> out = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            ArrayList<Uri> many = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (many != null) out.addAll(many);
        } else {
            Uri one = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (one != null) out.add(one);
        }
        if (out.isEmpty()) {
            ClipData clip = intent.getClipData();
            for (int i = 0; clip != null && i < clip.getItemCount(); i++) if (clip.getItemAt(i).getUri() != null) out.add(clip.getItemAt(i).getUri());
        }
        return out;
    }

    private void copy(Context context, Uri uri, File dir) {
        String type = context.getContentResolver().getType(uri);
        if (type == null || !type.startsWith("image/")) return; // only pictures; text arrives as EXTRA_TEXT
        if (files.size() >= MAX_FILES) {
            skipped++;
            return;
        }
        File out = new File(dir, "shared-" + files.size());
        try (InputStream in = context.getContentResolver().openInputStream(uri); OutputStream to = new FileOutputStream(out)) {
            if (in == null) throw new java.io.IOException("no stream");
            byte[] buf = new byte[64 * 1024];
            long total = 0;
            for (int n; (n = in.read(buf)) > 0; ) {
                total += n;
                if (total > MAX_BYTES) throw new java.io.IOException("too large");
                to.write(buf, 0, n);
            }
        } catch (java.io.IOException | RuntimeException e) {
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            skipped++;
            return;
        }
        files.add(out);
        types.add(type);
    }
}
