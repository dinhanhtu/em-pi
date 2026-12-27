package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** What a "tell raspberry to run the tests" command is and what to say about its outcome: web/src/tellLogic.ts. */
final class StewardTellLogic {
    /** Same opening as the server's (mobile/tell-verb.ts): "tell", "ask" (also "tell to", "ask to"), "have" or "send to", maybe after "please". */
    private static final Pattern TELL_VERB = Pattern.compile("^\\s*(?:please\\s+)?(?:(?:tell|ask)(?:\\s+to)?|have|send\\s+to)\\s+@?\\S", Pattern.CASE_INSENSITIVE);

    /** What the server made of the text. `kind` is none, self, ambiguous, match or start. */
    static final class Result {
        final String kind;
        final List<String> names = new ArrayList<>();
        final String paneId;
        final String name;
        final String text;
        final boolean sent;
        final String project;
        /** Why a project's agent was not started, or null. */
        final String reason;

        Result(JSONObject j) {
            kind = j.optString("kind", "none");
            JSONArray n = j.optJSONArray("names");
            for (int i = 0; n != null && i < n.length(); i++) names.add(n.optString(i));
            paneId = j.optString("paneId", "");
            name = j.optString("name", "");
            text = j.optString("text", "");
            sent = j.optBoolean("sent");
            project = j.optString("project", "");
            reason = j.isNull("reason") ? null : j.optString("reason");
        }
    }

    private StewardTellLogic() {}

    /** Ordinary messages must not cost a request: only text that opens like a command is worth asking the server about. */
    static boolean opensLikeTell(String text) {
        return TELL_VERB.matcher(text).find();
    }

    /** What a command that went through says, or null when nothing was sent on. */
    static String done(Result t) {
        if ("match".equals(t.kind)) return t.sent ? "Sent to " + t.name + ": " + t.text : null;
        if ("start".equals(t.kind)) return t.sent ? "Started omp in " + t.project + " and sent: " + t.text : t.reason;
        return null;
    }

    static String startQuestion(Result t) {
        return t.project + " has no agent running. Start omp there and send \"" + t.text + "\"?";
    }
}
