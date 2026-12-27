package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** The permission dialog of an agent pane (GET /api/panes/&lt;id&gt;/approval): what it asks and the row labels to offer. */
final class ApprovalInfo {
    private static final Pattern DENY = Pattern.compile("^(deny|no|reject)\\b", Pattern.CASE_INSENSITIVE);

    final String question;
    final String detail;
    /** The server's short hex id of this dialog; an answer names it so it cannot land on a later one. */
    final String id;
    final List<String> options = new ArrayList<>();

    private ApprovalInfo(JSONObject o) {
        question = o.optString("question", "");
        detail = o.isNull("detail") ? "" : o.optString("detail", "");
        id = o.optString("id", "");
        JSONArray rows = o.optJSONArray("options");
        for (int i = 0; rows != null && i < rows.length(); i++) options.add(rows.optString(i, ""));
    }

    /** The open dialog of the reply, or null when there is none (or it cannot be answered safely). */
    static ApprovalInfo parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json).optJSONObject("approval");
        if (o == null) return null;
        ApprovalInfo a = new ApprovalInfo(o);
        return Answers.validApprovalId(a.id) && !a.options.isEmpty() ? a : null;
    }

    static boolean isDeny(String label) {
        return DENY.matcher(label).find();
    }

    /** The first row approves and a Deny/No/Reject row denies, whatever its position; any other row is sent by its index. */
    String choiceJson(int row) {
        if (row == 0) return "\"approve\"";
        return isDeny(options.get(row)) ? "\"deny\"" : Integer.toString(row);
    }

    /** The request body of a tap on row `row`; the id is hex, so it needs no quoting. */
    String body(int row) {
        return "{\"id\":\"" + id + "\",\"choice\":" + choiceJson(row) + "}";
    }
}
