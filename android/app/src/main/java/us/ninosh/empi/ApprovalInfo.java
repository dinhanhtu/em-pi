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
    private static final Pattern YES_NO = Pattern.compile("\\(y/n\\)|\\[y/n\\]|\\by/n\\b", Pattern.CASE_INSENSITIVE);
    /** The lines at the end of a screen that decide whether it ends in a question (TAIL_LINES in mobile/status.ts). */
    private static final int TAIL_LINES = 8;
    /** Past this much text a preview of the command is cut and the rest is one tap away. */
    private static final int LONG_DETAIL = 400;

    /** How long a tapped dialog stays hidden while the agent redraws; after that it is shown again if it is still there. */
    static final long ANSWER_GRACE_MS = 4000;
    static final String ALREADY_ANSWERED = "That one was already answered. Showing what is on screen now.";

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

    /** Whether the screen ends in a question a bare y or n answers (wantsYesNo in mobile/status.ts); the pane list's `preview` is such a screen's tail. */
    static boolean wantsYesNo(String screen) {
        if (screen == null) return false;
        List<String> tail = new ArrayList<>();
        for (String line : screen.split("\n")) if (!line.trim().isEmpty()) tail.add(line.trim());
        StringBuilder last = new StringBuilder();
        for (String line : tail.subList(Math.max(0, tail.size() - TAIL_LINES), tail.size())) last.append(line).append('\n');
        return YES_NO.matcher(last).find();
    }

    /** Whether the command or diff is more than the card shows at a glance. */
    boolean longDetail() {
        return detail.length() > LONG_DETAIL || detail.split("\n", -1).length > 8;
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
