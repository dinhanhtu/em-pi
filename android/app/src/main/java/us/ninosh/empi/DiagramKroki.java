package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/** plantuml, d2 and dbml drawn by the server's Kroki (web ui/Diagram.tsx): only when its owner set one up, and the code stays code otherwise. */
final class DiagramKroki {
    private static final int MAX_CACHED = 40;
    /** The engines the server has; unknown until asked, and asked again after a failed ask (offline). */
    private static volatile List<String> engines;
    private static final Map<String, String> DRAWN = new LinkedHashMap<>(16, 0.75f, true);

    private DiagramKroki() {}

    static boolean isEngine(String name) {
        return name.equals("plantuml") || name.equals("d2") || name.equals("dbml");
    }

    /** The svg, or null when there is no Kroki, it refused the code, or the server could not be reached. Called back on the main thread. */
    static void svg(Activity host, String engine, String code, Consumer<String> done) {
        String key = engine + "\0" + code;
        String hit = DRAWN.get(key);
        if (hit != null) {
            done.accept(hit);
            return;
        }
        Bg.run(host, () -> {
            if (engines == null) {
                JSONArray list = new JSONObject(NativeApi.get(host, "/api/diagram/engines")).getJSONArray("engines");
                List<String> found = new ArrayList<>();
                for (int i = 0; i < list.length(); i++) found.add(list.getString(i));
                engines = found;
            }
            if (!engines.contains(engine)) return null;
            String body = new JSONObject().put("engine", engine).put("code", code).toString();
            return new JSONObject(NativeApi.post(host, "/api/diagram", body)).getString("svg");
        }, (svg, e) -> {
            if (svg != null) {
                if (DRAWN.size() >= MAX_CACHED) DRAWN.remove(DRAWN.keySet().iterator().next());
                DRAWN.put(key, svg);
            }
            done.accept(svg);
        });
    }
}
