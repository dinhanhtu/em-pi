package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;

import org.json.JSONObject;

import java.util.Collections;
import java.util.function.Consumer;

/**
 * "tell raspberry to ..." typed in the steward box needs no model (web/src/ui/StewardDesk.tsx `forward`): the server picks the
 * pane and the words go to it at once, or on a tap of Send, or after a Yes when the project has no agent yet.
 */
final class StewardTell {
    private final Activity host;
    private final StewardJob job;

    StewardTell(Activity host, StewardJob job) {
        this.host = host;
        this.job = job;
    }

    /** "Send commands without asking", kept on the server. */
    static boolean direct(Activity host) throws java.io.IOException {
        return optDirect(NativeApi.get(host, "/api/tell"));
    }

    private static boolean optDirect(String body) {
        try {
            return new JSONObject(body).optBoolean("direct");
        } catch (org.json.JSONException e) {
            return false;
        }
    }

    static boolean setDirect(Activity host, boolean on) throws java.io.IOException {
        return optDirect(NativeApi.post(host, "/api/tell", "{\"direct\":" + on + "}"));
    }

    /** `said` gets what to speak: null when the text was no command (ask the model), "" when nothing is worth saying. */
    void forward(String q, Consumer<String> said) {
        if (!StewardTellLogic.opensLikeTell(q)) {
            said.accept(null);
            return;
        }
        Bg.run(host, () -> new StewardTellLogic.Result(new JSONObject(NativeApi.post(host, "/api/tell", new JSONObject().put("text", q).toString()))), (t, e) -> {
            if (t == null) {
                job.fail(q, e.getMessage());
                said.accept("");
            } else {
                handle(q, t, said);
            }
        });
    }

    private void handle(String q, StewardTellLogic.Result t, Consumer<String> said) {
        switch (t.kind) {
            case "match":
                if (t.sent) job.show(q, "Sent to " + t.name + ": " + t.text, Collections.emptyList());
                else job.show(q, "Ready for " + t.name + ": tap Send.", Collections.singletonList(new StewardJob.Send(t.paneId, t.name, t.text)));
                said.accept(t.sent ? "Sent to " + t.name + "." : "Ready for " + t.name + ".");
                break;
            case "start":
                if (t.sent) {
                    finish(q, t, said);
                    break;
                }
                job.show(q, t.project + " has no agent running.", Collections.emptyList());
                ask(host, StewardTellLogic.startQuestion(t), yes -> {
                    if (!yes) said.accept(t.project + " has no agent running.");
                    else confirm(q, said);
                });
                break;
            case "ambiguous":
                job.show(q, "That could be " + String.join(" or ", t.names) + ": say which.", Collections.emptyList());
                said.accept("That could be more than one pane: say which.");
                break;
            default:
                said.accept(null);
        }
    }

    private void confirm(String q, Consumer<String> said) {
        Bg.run(host, () -> new StewardTellLogic.Result(new JSONObject(NativeApi.post(host, "/api/tell", new JSONObject().put("text", q).put("send", true).toString()))), (t, e) -> {
            if (t == null) {
                job.fail(q, e.getMessage());
                said.accept("");
            } else {
                finish(q, t, said);
            }
        });
    }

    private void finish(String q, StewardTellLogic.Result t, Consumer<String> said) {
        String text = StewardTellLogic.done(t);
        if (text == null) text = "Not sent.";
        job.show(q, text, Collections.emptyList());
        said.accept(text);
    }

    /** A question with Yes and No; the back button and a tap outside answer No. */
    static void ask(Activity host, String question, Consumer<Boolean> answer) {
        boolean[] answered = {false};
        Consumer<Boolean> once = yes -> {
            if (answered[0]) return;
            answered[0] = true;
            answer.accept(yes);
        };
        new AlertDialog.Builder(host).setMessage(question)
                .setNegativeButton("No", (d, w) -> once.accept(false))
                .setPositiveButton("Yes", (d, w) -> once.accept(true))
                .setOnCancelListener(d -> once.accept(false))
                .show();
    }
}
