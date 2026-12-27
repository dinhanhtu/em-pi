package us.ninosh.empi;

import org.json.JSONObject;

import java.io.IOException;
import java.util.List;

/** What a message becomes on its way to the agent, and how a failed request reads (the web's Composer text and api.ts badReply). */
final class ComposeSend {
    private ComposeSend() {}

    /** The message as sent: `@path` references of the attachments first (omp reads them as files), then the words, with the mode's note on the whole. */
    static String text(List<String> paths, String value, String mode) {
        StringBuilder all = new StringBuilder();
        for (String p : paths) all.append(all.length() > 0 ? " " : "").append('@').append(p);
        if (!value.isEmpty()) all.append(all.length() > 0 ? " " : "").append(value);
        return ComposeMode.with(all.toString(), mode);
    }

    /** True for the statuses a tunnel or proxy answers when the dashboard behind it is not there. */
    static boolean gateway(int status) {
        return (status >= 502 && status <= 504) || (status >= 521 && status <= 524) || status == 530;
    }

    /** The words for a failed request: the server's own text when it gave one, else what the connection or the gateway says. */
    static String error(IOException e) {
        if (!(e instanceof NativeApi.Refusal)) return "The dashboard can't be reached. Check the connection and try again.";
        NativeApi.Refusal r = (NativeApi.Refusal) e;
        if (r.status > 0 && ("Server answered " + r.status).equals(r.getMessage())) {
            if (gateway(r.status)) return "The dashboard can't be reached (" + r.status + "). Try again in a moment.";
            return "The server sent an unexpected reply (" + r.status + ").";
        }
        return r.getMessage();
    }

    /** /api/panes/<id>/<leaf>; a tmux pane id starts with %, which a URL path must escape. */
    static String path(String paneId, String leaf) {
        return "/api/panes/" + paneId.replace("%", "%25") + "/" + leaf;
    }

    /** The JSON body of /send. */
    static String sendBody(String text) {
        return "{\"text\":" + JSONObject.quote(text) + "}";
    }
}
