package us.ninosh.empi;

/**
 * The buttons a notification can carry. Yes / No answer a y/n question; Approve / Deny answer omp's "Allow tool" dialog and
 * name the dialog they were made for, which the server checks is still on screen before it presses anything.
 */
final class Answers {
    private Answers() {}

    static boolean known(String answer) {
        return isApproval(answer) || isReply(answer) || "yes".equals(answer) || "no".equals(answer);
    }

    static boolean isReply(String answer) {
        return "reply".equals(answer);
    }

    static boolean isApproval(String answer) {
        return "approve".equals(answer) || "deny".equals(answer);
    }

    /** The dialog id the server made: short lowercase hex. */
    static boolean validApprovalId(String id) {
        return id != null && id.matches("[0-9a-f]{6,40}");
    }

    static String label(String answer) {
        switch (answer) {
            case "reply": return "Reply";
            case "yes": return "Yes";
            case "no": return "No";
            case "approve": return "Approve";
            default: return "Deny";
        }
    }

    /** The route, after the pane id. */
    static String path(String answer) {
        return isApproval(answer) ? "/approval" : isReply(answer) ? "/reply" : "/answer";
    }

    /** The JSON request body. Only a reply carries free text, and it is quoted; the dialog id, when there is one, is hex. */
    static String body(String answer, String approvalId, String text) {
        if (isReply(answer)) {
            String id = validApprovalId(approvalId) ? ",\"id\":\"" + approvalId + "\"" : "";
            return "{\"text\":" + quote(text) + id + "}";
        }
        return isApproval(answer)
                ? "{\"id\":\"" + approvalId + "\",\"choice\":\"" + answer + "\"}"
                : "{\"answer\":\"" + answer + "\"}";
    }

    /** A JSON string literal for {@code s}. */
    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    static String done(String answer) {
        switch (answer) {
            case "reply": return "Sent.";
            case "approve": return "Approved.";
            case "deny": return "Denied.";
            default: return "Answered " + answer + ".";
        }
    }
}
