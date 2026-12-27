package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;

/** What a person has ticked and typed into an ask form so far, and the request that sends it (AskForm in ui/AskPanel.tsx). */
final class AskDraft {
    private final AskInfo ask;
    private final List<List<Integer>> picks = new ArrayList<>();
    private final List<String> typed = new ArrayList<>();

    AskDraft(AskInfo ask) {
        this.ask = ask;
        for (AskInfo.Field f : ask.fields) {
            List<Integer> on = new ArrayList<>();
            for (int i = 0; i < f.options.size(); i++) {
                AskInfo.Option o = f.options.get(i);
                if (o.checked && !o.disabled) on.add(i);
            }
            // a radio group holds one pick: the last that is ticked
            if (!f.multi && on.size() > 1) on = new ArrayList<>(on.subList(on.size() - 1, on.size()));
            picks.add(on);
            typed.add(f.text == null ? "" : f.text.value);
        }
    }

    boolean picked(int field, int option) {
        return picks.get(field).contains(option);
    }

    String typed(int field) {
        return typed.get(field);
    }

    /** A tap on an option: a radio replaces the pick (and drops a typed answer), a checkbox toggles. */
    void choose(int field, int option) {
        List<Integer> on = picks.get(field);
        if (!ask.fields.get(field).multi) {
            typed.set(field, "");
            on.clear();
            on.add(option);
        } else if (!on.remove(Integer.valueOf(option))) {
            on.add(option);
        }
    }

    /** Typing: for a radio question a typed answer stands in for the pick; for a checkbox one it comes on top of the ticks. */
    void type(int field, String text) {
        typed.set(field, text);
        if (!ask.fields.get(field).multi && !text.trim().isEmpty()) picks.get(field).clear();
    }

    /** Why a text box would refuse what is typed in it, or null; nothing is said about an empty box until Send. */
    String problem(int field) {
        AskInfo.Box box = ask.fields.get(field).text;
        String value = typed.get(field).trim();
        return box == null || value.isEmpty() ? null : box.problem(value);
    }

    /** Every question has an answer: a pick or a typed one, or a text box that passes its own rules. */
    boolean ready() {
        for (int i = 0; i < ask.fields.size(); i++) {
            AskInfo.Box box = ask.fields.get(i).text;
            String value = typed.get(i).trim();
            if (box != null ? box.problem(value) != null : picks.get(i).isEmpty() && value.isEmpty()) return false;
        }
        return true;
    }

    /** The POST body: picks per question, and the typed answers (a text box always sends its value, other questions null when empty). */
    String body() {
        StringBuilder b = new StringBuilder("{\"id\":").append(Answers.quote(ask.id)).append(",\"answers\":[");
        for (int i = 0; i < picks.size(); i++) {
            if (i > 0) b.append(',');
            b.append('[');
            List<Integer> on = picks.get(i);
            for (int j = 0; j < on.size(); j++) b.append(j > 0 ? "," : "").append(on.get(j));
            b.append(']');
        }
        b.append("],\"others\":[");
        for (int i = 0; i < typed.size(); i++) {
            if (i > 0) b.append(',');
            String value = typed.get(i).trim();
            b.append(value.isEmpty() && ask.fields.get(i).text == null ? "null" : Answers.quote(value));
        }
        return b.append("]}").toString();
    }

    /** The POST body of a swipe-deck tap; `note` is null unless it goes along (only with yes, no and skip, and only once edited). */
    static String deckBody(String askId, int index, String action, String note) {
        StringBuilder b = new StringBuilder("{\"id\":").append(Answers.quote(askId));
        b.append(",\"deck\":{\"index\":").append(index).append(",\"action\":").append(Answers.quote(action));
        if (note != null) b.append(",\"note\":").append(Answers.quote(note));
        return b.append("}}").toString();
    }
}
