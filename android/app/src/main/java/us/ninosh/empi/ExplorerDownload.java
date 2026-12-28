package us.ninosh.empi;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;

import java.io.IOException;

/** A project file saved to Downloads (web DownloadLink.tsx): the system's download manager fetches it with the device cookie, so a big build output never passes through the app. */
final class ExplorerDownload {
    private ExplorerDownload() {}

    /** `path` is the file route's address with download=1; `done` gets the name once queued, or why not; on the main thread. */
    static void start(Activity host, String path, String name, Bg.Done<String> done) {
        Bg.run(host, () -> {
            String origin = NativeApi.origin(host);
            String cookie = Session.cookie(host, origin);
            if (cookie == null) throw new NativeApi.Refusal("Sign in again", 401);
            return new String[] {origin + path, cookie};
        }, (found, e) -> {
            if (found == null) {
                done.done(null, e);
                return;
            }
            try {
                DownloadManager.Request request = new DownloadManager.Request(Uri.parse(found[0]))
                        .addRequestHeader("Cookie", found[1])
                        .setTitle(name)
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
