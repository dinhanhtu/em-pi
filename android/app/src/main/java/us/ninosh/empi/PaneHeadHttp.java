package us.ninosh.empi;

import android.content.Context;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/** The requests a pane card makes beyond {@link NativeApi}: a pane's URL, and the one DELETE (unpinning a reply) it has no method for. */
final class PaneHeadHttp {
    private PaneHeadHttp() {}

    /** /api/panes/<id>/<leaf>; ids that the app lets into a URL need no more than the % escaped. */
    static String path(String paneId, String leaf) {
        return "/api/panes/" + paneId.replace("%", "%25") + "/" + leaf;
    }

    static String delete(Context ctx, String path) throws IOException {
        String server = Session.server(ctx);
        if (server == null) throw new NativeApi.Refusal("Not paired.", 0);
        String origin = Fallback.choose(Session.addresses(ctx), server, Fallback::reachable);
        String cookie = Session.cookie(ctx, origin);
        if (cookie == null) throw new NativeApi.Refusal("Sign in again", 401);
        HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
        try {
            c.setRequestMethod("DELETE");
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Accept", "application/json");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15_000);
            c.setReadTimeout(15_000);
            int status = c.getResponseCode();
            if (status >= 200 && status < 300) return "";
            try (InputStream err = c.getErrorStream()) {
                String body = "";
                if (err != null) {
                    Scanner s = new Scanner(err, "UTF-8").useDelimiter("\\A");
                    body = s.hasNext() ? s.next() : "";
                }
                throw new NativeApi.Refusal(NativeApi.refusal(status, body), status);
            }
        } finally {
            c.disconnect();
        }
    }
}
