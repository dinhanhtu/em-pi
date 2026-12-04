package us.ninosh.empi;

/** Reads a Server-Sent Events stream line by line; an event is its {@code data:} lines, complete at the blank line. */
final class SseLines {
    private StringBuilder data;

    /** Feeds one line (without its line break); returns the finished event's data, or null while more is expected. */
    String feed(String line) {
        if (line.isEmpty()) {
            if (data == null) return null;
            String out = data.toString();
            data = null;
            return out;
        }
        if (line.startsWith("data:")) {
            String value = line.substring(5);
            if (value.startsWith(" ")) value = value.substring(1);
            if (data == null) data = new StringBuilder(value);
            else data.append('\n').append(value);
        }
        // comments (": ping"), "retry:" and other fields carry nothing the app uses
        return null;
    }
}
