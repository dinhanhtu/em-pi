package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;

/** Which agent messages of a transcript are read aloud on opening a pane or while it stays open (web speechText.ts newMessages). */
final class ReadNew {
    /** The most new messages read in one go; after a longer silence (a locked phone) the newest few are enough. */
    static final int MAX_NEW = 3;

    /** `texts` are the words to read, oldest first; `tail` is the id of the last message now seen. */
    static final class Found {
        final List<String> texts;
        final String tail;

        Found(List<String> texts, String tail) {
            this.texts = texts;
            this.tail = tail;
        }
    }

    private ReadNew() {}

    static String lastId(List<PaneTxEntry> entries) {
        return entries.isEmpty() ? null : entries.get(entries.size() - 1).id;
    }

    /** The agent's last message as words, or "" when it has none or nothing in it can be read. */
    static String lastWords(List<PaneTxEntry> entries) {
        for (int i = entries.size() - 1; i >= 0; i--) {
            if (PaneTxEntry.ASSISTANT.equals(entries.get(i).kind)) return SpeakText.spoken(entries.get(i).text);
        }
        return "";
    }

    /**
     * The agent messages that arrived after `tail`. When `tail` is gone from the list (the view was reloaded from further
     * on) nothing is read: there is no telling what was heard. Older messages loaded above the tail are not new either.
     */
    static Found since(List<PaneTxEntry> entries, String tail) {
        String last = lastId(entries);
        int at = -1;
        for (int i = entries.size() - 1; tail != null && i >= 0; i--) {
            if (tail.equals(entries.get(i).id)) {
                at = i;
                break;
            }
        }
        List<String> texts = new ArrayList<>();
        for (int i = at + 1; at >= 0 && i < entries.size(); i++) {
            if (!PaneTxEntry.ASSISTANT.equals(entries.get(i).kind)) continue;
            String words = SpeakText.spoken(entries.get(i).text);
            if (!words.isEmpty()) texts.add(words);
        }
        return new Found(texts.subList(Math.max(0, texts.size() - MAX_NEW), texts.size()), last);
    }
}
