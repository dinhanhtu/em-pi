package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The model request for each thing the selection menu and the reply offers can do, as the helper's {@code /complete} body. */
final class WordingPrompts {
    enum Kind { TRANSLATE, IMPROVE, REPLY }

    /** Matches the browser extension's default, so a phone and a computer translate the same way. */
    static final String TARGET_LANGUAGE = "Vietnamese";
    static final int MAX_CHARS = 4000;

    private WordingPrompts() {}

    static String system(Kind kind) {
        switch (kind) {
            case TRANSLATE:
                return "You are a translator. Translate the user's text into " + TARGET_LANGUAGE + ".\n"
                        + "If the text is already " + TARGET_LANGUAGE + ", translate it into natural English instead.\n"
                        + "Keep names, numbers, code, links and line breaks. Reply with the translation only, no quotes or notes.";
            case IMPROVE:
                return "You improve wording. Fix grammar, spelling and clarity in the user's text, keeping its meaning, tone and language.\n"
                        + "Reply with the revised text only, no quotes or notes.";
            default:
                return "You draft replies. The user's text is a message they received. Write a short, friendly reply in the same language as the message.\n"
                        + "Reply with the draft only, no quotes or notes.";
        }
    }

    /** The JSON body for {@code POST /complete}. Text past {@link #MAX_CHARS} is cut so one long selection cannot make the request fail. */
    static String body(Kind kind, String text) {
        String clipped = text.length() > MAX_CHARS ? text.substring(0, MAX_CHARS) : text;
        try {
            JSONArray messages = new JSONArray()
                    .put(new JSONObject().put("role", "system").put("content", system(kind)))
                    .put(new JSONObject().put("role", "user").put("content", clipped));
            return new JSONObject().put("messages", messages).toString();
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only a NaN number can fail here, and there is none
        }
    }
}
