package us.ninosh.empi;

/**
 * The buttons a notification can carry. Yes / No answer a y/n question; Approve / Deny answer omp's "Allow tool" dialog and
 * name the dialog they were made for, which the server checks is still on screen before it presses anything.
 */
final class Answers {
    private static final int MAX_ID = 120;

    private Answers() {}

    static boolean known(String answer) {
        return isApproval(answer) || isReply(answer) || "yes".equals(answer) || "no".equals(answer);
    }

    /** A routine question's button: {@code gate:<option id>}. */
    static boolean isGate(String answer) {
        return answer != null && answer.startsWith("gate:") && answer.length() > 5 && answer.length() <= 5 + MAX_ID;
    }

    /** The question's id as the engine writes it: letters, digits and . _ @ : - only, so it is safe in a path as it stands. */
    static boolean validGateId(String id) {
        return id != null && id.matches("[A-Za-z0-9._@:-]{1,120}");
    }

    static String gatePath(String gateId) {
        return "/api/gates/" + gateId + "/answer";
    }

    /** The option the button names, as the one chosen. */
    static String gateBody(String answer) {
        return "{\"selected\":[" + quote(answer.substring(5)) + "]}";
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

    /** A button's text: a routine question's own option label (cut to fit), else the fixed word. */
    static String label(String answer, String title) {
        if (!isGate(answer)) return label(answer);
        String t = title == null ? "" : title.trim();
        return t.isEmpty() ? "Answer" : t.length() > 30 ? t.substring(0, 30) : t;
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

    static String done(String answer, String label) {
        return isGate(answer) ? "Answered: " + (label == null || label.isEmpty() ? answer.substring(5) : label) + "." : done(answer);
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
