package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** The model pick and the answer to it: web/src/modelLogic.ts and the summary line of ui/BulkModel.tsx. */
final class BulkModelLogic {
    /** omp's provider id for the Alibaba Token Plan, on stats, sessions and panes alike. */
    static final String ALIBABA = "alibaba-token-plan";

    private BulkModelLogic() {}

    /** "alibaba-token-plan/qwen4-max" reads "alibaba-token-plan"; a bare name like "opus" has no provider. */
    static String providerOf(String selector) {
        int i = selector.indexOf('/');
        return i <= 0 ? "" : selector.substring(0, i);
    }

    /** omp's models, then agy's when they were read: the web's `[...omp, ...agy]`. */
    static List<String> withAgy(List<String> omp, List<String> agy) {
        if (agy == null || agy.isEmpty()) return omp;
        List<String> out = new ArrayList<>(omp);
        out.addAll(agy);
        return out;
    }

    /** The models whose whole selector contains `query`, in the order omp listed them. */
    static List<String> matches(List<String> models, String query, int limit) {
        String q = query.trim().toLowerCase(Locale.ROOT);
        List<String> out = new ArrayList<>();
        for (String m : models) {
            if (out.size() >= limit) break;
            if (q.isEmpty() || m.toLowerCase(Locale.ROOT).contains(q)) out.add(m);
        }
        return out;
    }

    /** Providers worth a chip: the two picked most first, then by how many models each has. */
    static List<String> providers(List<String> models, int max) {
        Map<String, Integer> counts = new HashMap<>();
        for (String m : models) {
            String p = providerOf(m);
            if (!p.isEmpty()) counts.merge(p, 1, Integer::sum);
        }
        List<String> lead = new ArrayList<>();
        for (String p : Arrays.asList(ALIBABA, "anthropic")) if (counts.containsKey(p)) lead.add(p);
        List<String> rest = new ArrayList<>();
        for (String p : counts.keySet()) if (!lead.contains(p)) rest.add(p);
        rest.sort((a, b) -> counts.get(a).equals(counts.get(b)) ? a.compareTo(b) : counts.get(b) - counts.get(a));
        lead.addAll(rest);
        return lead.subList(0, Math.min(max, lead.size()));
    }

    /**
     * "Model changed on 2 of 3 panes · 1 working, left alone · name: reason": a pane that is working (409) is not a failure.
     * `titles` maps pane ids to the names the list shows.
     */
    static String summary(JSONArray results, Map<String, String> titles) {
        int changed = 0;
        int busy = 0;
        List<String> refused = new ArrayList<>();
        for (int i = 0; i < results.length(); i++) {
            JSONObject r = results.optJSONObject(i);
            if (r == null) continue;
            if (r.optBoolean("ok")) {
                changed++;
            } else if (r.optInt("status") == 409) {
                busy++;
            } else {
                String id = r.optString("paneId");
                refused.add((titles.containsKey(id) ? titles.get(id) : id) + ": " + r.optString("error"));
            }
        }
        List<String> parts = new ArrayList<>();
        parts.add("Model changed on " + changed + " of " + results.length() + (results.length() == 1 ? " pane" : " panes"));
        if (busy > 0) parts.add(busy + " working, left alone");
        parts.addAll(refused);
        return String.join(" \u00b7 ", parts);
    }
}
