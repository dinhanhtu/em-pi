package us.ninosh.empi;

import java.io.IOException;

/** What a refused ask or approval request means (askErrors.ts, approvalLogic.ts). */
final class AskErrors {
    private AskErrors() {}

    /** The HTTP status of a refusal; 0 when the server was not reached. */
    static int status(IOException e) {
        return e instanceof NativeApi.Refusal ? ((NativeApi.Refusal) e).status : 0;
    }

    /** The question was answered or withdrawn in the terminal before the tap arrived (the route's 410): nothing is left to answer. */
    static boolean questionGone(int status) {
        return status == 410;
    }

    /** The terminal no longer matches what the phone showed (the route's 409): the phone's copy is stale and is read again. */
    static boolean questionMoved(int status) {
        return status == 409;
    }

    /** The pane closed (the 404 of a dialog read): asking on is pointless. */
    static boolean paneGone(int status) {
        return status == 404;
    }

    /** What to tell the person about a failed request: the server's own words, or that it was not reached. */
    static String words(IOException e) {
        String m = e.getMessage();
        if (e instanceof NativeApi.Refusal) return m == null || m.isEmpty() ? "Refused." : m;
        return m == null || m.isEmpty() ? "Not reachable." : "Not reachable. " + m;
    }

    /** The route of a pane: a tmux pane id starts with %, which a URL path must escape. */
    static String path(String paneId, String leaf) {
        return "/api/panes/" + paneId.replace("%", "%25") + "/" + leaf;
    }
}
