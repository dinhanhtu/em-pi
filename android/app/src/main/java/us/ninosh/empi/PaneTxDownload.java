package us.ninosh.empi;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;

import java.io.IOException;

/**
 * A session as a Markdown file in Downloads (web CopyAll's "Download .md"). The system's download manager fetches it with
 * the device cookie, so a transcript past the JSON reader's size cap still comes whole.
 */
final class PaneTxDownload {
    private static final int NAME_MAX = 60;
    /** The server's own export ceiling: the whole conversation, not its newest part. */
    private static final String MAX_BYTES = "64000000";

    private PaneTxDownload() {}

    /** The server's file name for a title (session-export.ts), so a download here and on the web are named alike. */
    static String fileName(String title) {
        String slug = title.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (slug.length() > NAME_MAX) slug = slug.substring(0, NAME_MAX);
        return (slug.isEmpty() ? "session" : slug) + ".md";
    }

    /** `done` gets the file name once the download is queued, or why it was not; on the main thread. */
    static void start(Activity host, String id, String title, Bg.Done<String> done) {
        String name = fileName(title);
        Bg.run(host, () -> {
            String origin = NativeApi.origin(host);
            String cookie = Session.cookie(host, origin);
            if (cookie == null) throw new NativeApi.Refusal("Sign in again", 401);
            return new String[] {origin + "/api/sessions/" + Uri.encode(id) + "?export=md&download=1&max=" + MAX_BYTES, cookie};
        }, (found, e) -> {
            if (found == null) {
                done.done(null, e);
                return;
            }
            try {
                DownloadManager.Request request = new DownloadManager.Request(Uri.parse(found[0]))
                        .addRequestHeader("Cookie", found[1])
                        .setTitle(name)
                        .setMimeType("text/markdown")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                ((DownloadManager) host.getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(request);
                done.done(name, null);
            } catch (RuntimeException failed) {
                done.done(null, new IOException(String.valueOf(failed.getMessage())));
            }
        });
    }
}
