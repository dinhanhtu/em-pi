package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

/** The words of the routine editor, as the web's routineLogic.ts has them. */
final class RoutineEditText {
    private RoutineEditText() {}

    /** The file name a typed routine name becomes: lower case letters, digits, dashes and underscores. */
    static String slug(String typed) {
        String s = typed.trim().toLowerCase().replaceAll("[^a-z0-9_-]+", "-").replaceAll("-{2,}", "-").replaceAll("^[-_]+|[-_]+$", "");
        s = s.length() > 64 ? s.substring(0, 64) : s;
        return s.replaceAll("-+$", "");
    }

    /** What to tell the agent that rewrites a routine after a failed run; null when the run did not fail. */
    static String fixRequest(String why, JSONObject run) {
        if (why == null || why.isEmpty()) return null;
        String step = "";
        JSONArray steps = run == null ? null : run.optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s != null && "failed".equals(s.optString("status")) && step.isEmpty()) step = s.optString("id");
        }
        return "The last run failed" + (step.isEmpty() ? "" : " at step \"" + step + "\"") + ": " + (why.length() > 1200 ? why.substring(0, 1200) : why) + "\nChange the routine so it does not fail like that.";
    }

    /** What to tell the agent about a file em would not load; a refused folder gets a blank to fill in. */
    static String badFileRequest(String error) {
        boolean folder = error.matches("(?s).*cwd: .* is not a folder.*");
        return "em refused this routine file: " + (error.length() > 800 ? error.substring(0, 800) : error) + "\nChange it so em accepts it." + (folder ? "\nThe project folder is: " : "");
    }

    static String saveRetryLabel(boolean unsaved) {
        return unsaved ? "Save and retry" : "Close and retry";
    }
}
