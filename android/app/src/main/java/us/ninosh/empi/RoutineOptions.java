package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The choices a routine file declares (which model or agent its steps use), worded as the web's optionsSummary. */
final class RoutineOptions {
    static final class Option {
        String key;
        String label;
        String value;
        String dflt;
        final List<String> choices = new ArrayList<>();
    }

    private RoutineOptions() {}

    static List<Option> parse(JSONArray options) {
        List<Option> out = new ArrayList<>();
        for (int i = 0; options != null && i < options.length(); i++) {
            JSONObject o = options.optJSONObject(i);
            if (o == null) continue;
            Option x = new Option();
            x.key = o.optString("key");
            x.label = o.optString("label");
            x.value = o.optString("value");
            x.dflt = o.optString("default");
            JSONArray choices = o.optJSONArray("choices");
            for (int j = 0; choices != null && j < choices.length(); j++) x.choices.add(choices.optString(j));
            out.add(x);
        }
        return out;
    }

    /** What the closed Options line says: the choices that differ from the file's defaults, or that there are none. */
    static String summary(List<Option> options) {
        List<String> changed = new ArrayList<>();
        for (Option o : options) if (!o.value.equals(o.dflt)) changed.add(o.label + " " + o.value);
        return changed.isEmpty() ? "Options (" + options.size() + ") \u00b7 all default" : "Options \u00b7 " + String.join(" \u00b7 ", changed);
    }
}
