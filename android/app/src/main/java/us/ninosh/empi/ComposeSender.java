package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;

import java.util.List;

/** The three requests a message box makes of a pane (mobile/panes-routes.ts, queued-routes.ts); each runs off the main thread. */
final class ComposeSender {
    private ComposeSender() {}

    /** A message to the agent: an answer to its question (/reply, with the dialog's id) when it is waiting for one, else /send. */
    static void send(Activity host, PaneInfo pane, String approvalId, String text, Bg.Done<String> done) {
        boolean reply = pane.needsYou();
        String body = reply ? Answers.body("reply", approvalId, text) : ComposeSend.sendBody(text);
        String path = ComposeSend.path(pane.id, reply ? "reply" : "send");
        Bg.run(host, () -> NativeApi.post(host, path, body), done);
    }

    /** Keeps a message (and its uploaded files) to be typed in once the agent is idle. */
    static void defer(Activity host, String paneId, String text, List<String> files, Bg.Done<String> done) {
        Bg.run(host, () -> NativeApi.post(host, ComposeSend.path(paneId, "queue"), queueBody(text, files, null)), done);
    }

    /** The body of /queue; `at` (epoch millis) is left out for "when the agent is idle". */
    static String queueBody(String text, List<String> files, Long at) {
        StringBuilder b = new StringBuilder("{\"text\":").append(Answers.quote(text));
        if (!files.isEmpty()) b.append(",\"files\":").append(new JSONArray(files));
        if (at != null) b.append(",\"at\":").append(at);
        return b.append('}').toString();
    }
}
