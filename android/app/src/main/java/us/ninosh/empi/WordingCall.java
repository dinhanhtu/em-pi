package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONException;
import org.json.JSONObject;

/** One call of `POST /api/wording`: a draft in a tone, or translated into `language` when that is set. */
final class WordingCall {
    private WordingCall() {}

    static String body(String text, String tone, String language) throws JSONException {
        JSONObject body = new JSONObject().put("text", text).put("tone", tone);
        if (language != null) body.put("language", language);
        return body.toString();
    }

    /** The reworded text; a helper that returns nothing is a refusal in words. */
    static String reword(Activity host, String text, String tone, String language) throws Exception {
        String reply = new JSONObject(NativeApi.post(host, "/api/wording", body(text, tone, language))).optString("text", "");
        if (reply.isEmpty()) throw new NativeApi.Refusal("The wording helper returned nothing.", 0);
        return reply;
    }
}
