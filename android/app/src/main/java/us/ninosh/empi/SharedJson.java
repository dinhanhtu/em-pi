package us.ninosh.empi;

import java.util.List;

/** What another app shared, as the JSON the dashboard reads (the `shared.pending` request of the app bridge). Pictures are fetched from {@link #PATH}`/<n>`. */
final class SharedJson {
    static final String PATH = "/__shared/";

    private SharedJson() {}

    static String build(String text, List<String> types) {
        StringBuilder out = new StringBuilder("{\"text\":");
        quote(out, text == null ? "" : text);
        out.append(",\"files\":[");
        for (int i = 0; i < types.size(); i++) {
            if (i > 0) out.append(',');
            out.append("{\"url\":\"").append(PATH).append(i).append("\",\"type\":");
            quote(out, types.get(i));
            out.append('}');
        }
        return out.append("]}").toString();
    }

    /** The picture number in a request path such as {@code /__shared/2}, or -1. */
    static int index(String path) {
        if (path == null || !path.startsWith(PATH)) return -1;
        String n = path.substring(PATH.length());
        if (n.isEmpty() || n.length() > 3) return -1;
        for (int i = 0; i < n.length(); i++) if (n.charAt(i) < '0' || n.charAt(i) > '9') return -1;
        return Integer.parseInt(n);
    }

    private static void quote(StringBuilder out, String s) {
        out.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c == '\n') out.append("\\n");
            else if (c == '\r') out.append("\\r");
            else if (c == '\t') out.append("\\t");
            else if (c < 0x20) out.append(String.format("\\u%04x", (int) c));
            else out.append(c);
        }
        out.append('"');
    }
}
