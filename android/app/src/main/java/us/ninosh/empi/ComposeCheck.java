package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What `POST /api/wording/check` finds in a draft and how one finding goes into it (the web's wordingLogic checkDraftText, applyIssue, stillThere). */
final class ComposeCheck {
    /** One thing to fix: `original` is a stretch of the draft, `suggestion` what to put there. */
    static final class Issue {
        final String original;
        final String suggestion;
        final String reason;
        final String severity;

        Issue(String original, String suggestion, String reason, String severity) {
            this.original = original;
            this.suggestion = suggestion;
            this.reason = reason;
            this.severity = severity;
        }
    }

    private ComposeCheck() {}

    static String body(String text) {
        return "{\"text\":" + Answers.quote(text) + "}";
    }

    /** The issues of the route's answer; one with no words to find is left out. */
    static List<Issue> parse(String json) throws JSONException {
        List<Issue> out = new ArrayList<>();
        JSONArray all = new JSONObject(json).optJSONArray("issues");
        if (all == null) return out;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null) continue;
            String original = o.optString("original", "");
            if (original.isEmpty()) continue;
            out.add(new Issue(original, o.optString("suggestion", ""), o.optString("reason", ""), o.optString("severity", "")));
        }
        return out;
    }

    /** `text` with the first occurrence of the issue's words replaced; null when they are no longer in it. */
    static String apply(String text, Issue i) {
        int at = text.indexOf(i.original);
        return at < 0 ? null : text.substring(0, at) + i.suggestion + text.substring(at + i.original.length());
    }

    /** What is still worth showing once the draft is `text`: the issues whose words are still in it. */
    static List<Issue> stillThere(List<Issue> issues, String text) {
        List<Issue> out = new ArrayList<>();
        for (Issue i : issues) if (text.contains(i.original)) out.add(i);
        return out;
    }

    /** One row: "severity  original → suggestion". */
    static String label(Issue i) {
        return (i.severity.isEmpty() ? "" : i.severity + "  ") + i.original + " \u2192 " + i.suggestion;
    }
}
