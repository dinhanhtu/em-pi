package us.ninosh.empi;

/**
 * The buttons a notification can carry. Yes / No answer a y/n question; Approve / Deny answer omp's "Allow tool" dialog and
 * name the dialog they were made for, which the server checks is still on screen before it presses anything.
 */
final class Answers {
    private Answers() {}

    static boolean known(String answer) {
        return isApproval(answer) || "yes".equals(answer) || "no".equals(answer);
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
            case "yes": return "Yes";
            case "no": return "No";
            case "approve": return "Approve";
            default: return "Deny";
        }
    }

    /** The route, after the pane id. */
    static String path(String answer) {
        return isApproval(answer) ? "/approval" : "/answer";
    }

    /** The JSON request body; the arguments are checked values, never free text. */
    static String body(String answer, String approvalId) {
        return isApproval(answer)
                ? "{\"id\":\"" + approvalId + "\",\"choice\":\"" + answer + "\"}"
                : "{\"answer\":\"" + answer + "\"}";
    }

    static String done(String answer) {
        switch (answer) {
            case "approve": return "Approved.";
            case "deny": return "Denied.";
            default: return "Answered " + answer + ".";
        }
    }
}
