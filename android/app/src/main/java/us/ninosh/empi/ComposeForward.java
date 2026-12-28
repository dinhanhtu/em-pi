package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;

import org.json.JSONObject;

/**
 * What a message typed in an agent pane's box does when it is "tell raspberry to run the tests" (web useForward): it goes to that
 * pane and not to this one, at once when "send without asking" is on, else after a Yes.
 */
final class ComposeForward {
    interface Out {
        /** Not a command for another pane: send it here as usual. */
        void none();

        /** It went to the other pane: clear the box and say `notice`. */
        void sent(String notice);

        /** Nothing was sent, so the draft stays; `message` is why, or null when the person said No. */
        void declined(String message);
    }

    private ComposeForward() {}

    static void run(Activity host, String from, String text, Out out) {
        Bg.run(host, () -> new StewardTellLogic.Result(new JSONObject(NativeApi.post(host, "/api/tell", body(from, text, false)))), (t, e) -> {
            if (t == null) out.declined(ComposeSend.error(e));
            else if ("match".equals(t.kind)) match(host, t, out);
            else if ("start".equals(t.kind)) start(host, from, text, t, out);
            else out.none();
        });
    }

    private static String body(String from, String text, boolean send) throws org.json.JSONException {
        JSONObject o = new JSONObject().put("text", text).put("from", from);
        return (send ? o.put("send", true) : o).toString();
    }

    private static void match(Activity host, StewardTellLogic.Result t, Out out) {
        String said = "Sent to " + t.name + ": " + t.text;
        if (t.sent) {
            out.sent(said);
            return;
        }
        StewardTell.ask(host, "Send \"" + t.text + "\" to " + t.name + " instead of this pane?", yes -> {
            if (!yes) {
                out.declined(null);
                return;
            }
            Bg.run(host, () -> NativeApi.post(host, "/api/panes/" + Uri.encode(t.paneId) + "/reply", new JSONObject().put("text", t.text).toString()), (v, e) -> {
                if (e == null) out.sent(said);
                else out.declined(t.name + ": " + ComposeSend.error(e));
            });
        });
    }

    private static void start(Activity host, String from, String text, StewardTellLogic.Result t, Out out) {
        if (t.sent) {
            finish(t, out);
            return;
        }
        StewardTell.ask(host, StewardTellLogic.startQuestion(t), yes -> {
            if (!yes) {
                out.declined(null);
                return;
            }
            Bg.run(host, () -> new StewardTellLogic.Result(new JSONObject(NativeApi.post(host, "/api/tell", body(from, text, true)))), (done, e) -> {
                if (done == null) out.declined(t.project + ": " + ComposeSend.error(e));
                else finish(done, out);
            });
        });
    }

    private static void finish(StewardTellLogic.Result t, Out out) {
        String said = StewardTellLogic.done(t);
        if (said != null) out.sent(said);
        else out.declined(t.reason != null ? t.reason : "Not sent.");
    }
}
