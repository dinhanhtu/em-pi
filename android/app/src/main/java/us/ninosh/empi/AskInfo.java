package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/** The open question of an agent pane (GET /api/panes/&lt;id&gt;/ask): an omp form or swipe deck, or a Claude Code / agy choice menu. */
final class AskInfo {
    static final class Option {
        final String label;
        final String description;
        final boolean checked;
        final boolean disabled;

        private Option(JSONObject o) {
            label = o.optString("label", "");
            description = str(o, "description");
            checked = o.optBoolean("checked", false);
            disabled = o.optBoolean("disabled", false);
        }
    }

    /** A one-line text box in place of options. -1 means the form states no such limit. */
    static final class Box {
        final String value;
        final String placeholder;
        final String pattern;
        final boolean required;
        final int minLength;
        final int maxLength;

        private Box(JSONObject o) {
            String v = str(o, "value");
            value = v == null ? "" : v;
            placeholder = str(o, "placeholder");
            pattern = str(o, "pattern");
            required = o.optBoolean("required", false);
            minLength = o.has("minLength") && !o.isNull("minLength") ? o.optInt("minLength", -1) : -1;
            maxLength = o.has("maxLength") && !o.isNull("maxLength") ? o.optInt("maxLength", -1) : -1;
        }

        /** Why the box would refuse `value`, the rules omp holds it to; null when it takes it. The value is already trimmed. */
        String problem(String value) {
            if (value.isEmpty()) return required ? "Required" : null;
            if (minLength >= 0 && value.length() < minLength) return "At least " + minLength + " characters";
            if (pattern != null && !pattern.isEmpty()) {
                try {
                    if (!Pattern.compile("(?:" + pattern + ")").matcher(value).matches()) return "Does not match the format asked for";
                } catch (PatternSyntaxException e) {
                    // a pattern the page would ignore too
                }
            }
            return null;
        }
    }

    static final class Field {
        final String question;
        final boolean multi;
        /** The question also takes a typed answer (omp's "Other" row). */
        final boolean other;
        /** The sentence above a text box. */
        final String hint;
        final List<Option> options = new ArrayList<>();
        final Box text;

        private Field(JSONObject o) {
            question = o.optString("question", "");
            multi = o.optBoolean("multi", false);
            other = o.optBoolean("other", false);
            hint = str(o, "hint");
            JSONArray rows = o.optJSONArray("options");
            for (int i = 0; rows != null && i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row != null) options.add(new Option(row));
            }
            JSONObject box = o.optJSONObject("text");
            text = box == null ? null : new Box(box);
        }
    }

    static final class Card {
        final String body;
        final String yes;
        final String no;

        private Card(JSONObject o) {
            body = o.optString("body", "");
            yes = o.optString("yes", "Yes");
            no = o.optString("no", "No");
        }
    }

    /** Where the terminal's swipe deck stands. */
    static final class DeckState {
        final int index;
        final int total;
        final boolean done;
        final String tally;
        final String note;
        final String previous;

        private DeckState(JSONObject o) {
            index = o.optInt("index", 0);
            total = o.optInt("total", 0);
            done = o.optBoolean("done", false);
            tally = str(o, "tally");
            note = str(o, "note");
            previous = str(o, "previous");
        }
    }

    final String id;
    /** False for forms with a dropdown, textarea or password box: they can be read here but only answered in the terminal. */
    final boolean supported;
    final List<Field> fields = new ArrayList<>();
    /** Null unless this is a swipe deck. */
    final List<Card> cards;
    final String intro;
    /** Null when the deck is not visible in the terminal right now. */
    final DeckState deckState;

    private AskInfo(JSONObject o) {
        id = o.optString("id", "");
        supported = o.optBoolean("supported", false);
        JSONArray rows = o.optJSONArray("fields");
        for (int i = 0; rows != null && i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row != null) fields.add(new Field(row));
        }
        JSONObject deck = o.optJSONObject("deck");
        if (deck == null) {
            cards = null;
            intro = "";
        } else {
            cards = new ArrayList<>();
            JSONArray list = deck.optJSONArray("cards");
            for (int i = 0; list != null && i < list.length(); i++) {
                JSONObject c = list.optJSONObject(i);
                if (c != null) cards.add(new Card(c));
            }
            String lead = str(deck, "intro");
            intro = lead == null ? "" : lead;
        }
        JSONObject state = o.optJSONObject("deckState");
        deckState = state == null ? null : new DeckState(state);
    }

    /** The open question in a GET reply or in the `ask` of a POST reply, or null when there is none. */
    static AskInfo parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json).optJSONObject("ask");
        if (o == null) return null;
        AskInfo a = new AskInfo(o);
        // An answer names the question by id; without one it could not be sent.
        return a.id.isEmpty() ? null : a;
    }

    /** Whether a POST reply says the question is finished (`done` true). */
    static boolean isDone(String json) throws JSONException {
        return new JSONObject(json).optBoolean("done", false);
    }

    /** The question that follows a form answer: the reply has `done` false and a new ask. Null means the form was answered. */
    static AskInfo following(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        return o.has("done") && !o.isNull("done") && !o.optBoolean("done", true) ? parse(json) : null;
    }

    boolean isDeck() {
        return cards != null;
    }

    /** A JSON null or a missing key is null (Android's optString turns a JSON null into the text "null"). */
    private static String str(JSONObject o, String key) {
        return o.isNull(key) ? null : o.optString(key, null);
    }
}
