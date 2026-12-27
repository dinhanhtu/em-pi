package us.ninosh.empi;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** How the agent is asked to answer (the web's replyMode.ts): a note ahead of the message that the agent reads. */
final class ComposeMode {
    static final String EXPLAIN = "explain";
    static final String CHAT = "chat";
    static final String ROUTINE = "routine";
    static final String[] ALL = {EXPLAIN, CHAT, ROUTINE};

    private static final String[] LABEL = {"Explain", "Chat", "Routine"};
    // The glyphs are what older messages start with, so splitting still recognises them.
    private static final String[] GLYPH = {"\u25c6", "\u25cf", "\u25b2"};
    private static final String[] HINT = {
        "Full answers in English: sections, lists, reasons, the checks run.",
        "Short plain replies in English, under 100 words.",
        "No chat; one final report in English. Says why if it needs you.",
    };
    private static final String[] NOTE = {
        "[mode: explain, answer in English]",
        "[mode: chat, under 100 words, answer in English]",
        "[mode: routine, no text until the final report; say why only if you need me; answer in English]",
    };
    private static final Pattern NOTE_AT_START = Pattern.compile("^((?:@\\S+[ \\n]*)*)\\[mode: (explain|chat|routine)[^\\]]*\\][ \\n]*");
    private static final Pattern CHIP_AT_START = Pattern.compile("^(\u25c6 Explain|\u25cf Chat|\u25b2 Routine)(?=\\s)\\s*");
    private static final Pattern NOTE_WORDS_AT_END = Pattern.compile("(?:[,;]?\\s*(?:under \\d+ words|answer in English))+\\.?\\s*$", Pattern.CASE_INSENSITIVE);

    /** A text split into the mode it asks for (null: none) and the rest, with any @file references kept in front of the rest. */
    static final class Split {
        final String mode;
        final String body;

        Split(String mode, String body) {
            this.mode = mode;
            this.body = body;
        }
    }

    private ComposeMode() {}

    private static int index(String mode) {
        for (int i = 0; i < ALL.length; i++) if (ALL[i].equals(mode)) return i;
        return -1;
    }

    /** A stored mode, or chat when it is missing or unknown. */
    static String valid(String mode) {
        return index(mode) >= 0 ? mode : CHAT;
    }

    static String label(String mode) {
        return LABEL[Math.max(0, index(mode))];
    }

    static String chip(String mode) {
        int i = Math.max(0, index(mode));
        return GLYPH[i] + " " + LABEL[i];
    }

    static String hint(String mode) {
        return HINT[Math.max(0, index(mode))];
    }

    /** The mode a text asks for through its note or its leading chip, with the note taken out of the body. */
    static Split split(String text) {
        Matcher note = NOTE_AT_START.matcher(text);
        if (note.find()) return new Split(note.group(2), note.group(1) + text.substring(note.end()));
        Matcher chip = CHIP_AT_START.matcher(text);
        if (chip.find()) {
            String mode = chip.group(1).substring(2).toLowerCase(Locale.ROOT);
            return new Split(mode, text.substring(chip.end()));
        }
        return new Split(null, text);
    }

    /** What the agent is sent: the note in front of the words. A slash or shell command and an empty message go as they are. */
    static String with(String text, String mode) {
        String body = split(text.trim()).body.trim();
        if (body.isEmpty() || body.charAt(0) == '/' || body.charAt(0) == '!') return text;
        return NOTE[Math.max(0, index(mode))] + " " + body;
    }

    /** A suggestion without the closing "answer in English" style words an agent adds, so it reads as a plain message. */
    static String withoutNoteWords(String text) {
        return NOTE_WORDS_AT_END.matcher(text).replaceFirst("");
    }
}
