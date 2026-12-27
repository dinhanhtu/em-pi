package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What a message sounds like when read aloud: the words, not the markdown (web/src/speechText.ts). Code, links and tables read
 * badly letter by letter, so they are named or dropped.
 */
final class SpeakText {
    /** Longest piece handed to the phone's voice in one call (its engine refuses about 4000 characters). */
    static final int CHUNK_CHARS = 3000;
    private static final int HOST_PIECE_CHARS = 240;

    private static final Pattern CODE_BLOCK = Pattern.compile("```[\\s\\S]*?(```|\\z)");
    private static final Pattern INLINE_CODE = Pattern.compile("`([^`\\n]+)`");
    private static final Pattern IMAGE = Pattern.compile("!\\[([^\\]]*)\\]\\([^)]*\\)");
    private static final Pattern LINK = Pattern.compile("\\[([^\\]]+)\\]\\([^)]*\\)");
    private static final Pattern URL = Pattern.compile("https?://\\S+");
    private static final Pattern TABLE_DIVIDER = Pattern.compile("^\\s*\\|?[\\s:|-]{3,}\\|?\\s*$", Pattern.MULTILINE);
    private static final Pattern PIPE = Pattern.compile("\\|");
    private static final Pattern HEADING = Pattern.compile("^\\s{0,3}#{1,6}\\s+", Pattern.MULTILINE);
    private static final Pattern LIST_MARK = Pattern.compile("^\\s*(?:[-*+]|\\d+[.)])\\s+", Pattern.MULTILINE);
    private static final Pattern QUOTE = Pattern.compile("^\\s*>\\s?", Pattern.MULTILINE);
    private static final Pattern EMPHASIS = Pattern.compile("(\\*\\*|__|\\*|~~)");
    // Extended_Pictographic by code point range: the property name is not known to every Android release's regex engine
    private static final Pattern EMOJI = Pattern.compile("[\\u00a9\\u00ae\\u203c\\u2049\\u2122\\u2139\\u2194-\\u2199\\u21a9\\u21aa\\u231a-\\u23ff\\u24c2"
            + "\\u25aa-\\u25fe\\u2600-\\u27bf\\u2934\\u2935\\u2b05-\\u2b07\\u2b1b\\u2b1c\\u2b50\\u2b55\\u3030\\u303d\\u3297\\u3299\\u200d\\ufe0f\\x{1f000}-\\x{1faff}]");
    private static final Pattern LINE_BREAK = Pattern.compile("\\s*\\n\\s*");
    private static final Pattern DOUBLE_STOP = Pattern.compile("([.!?:;,])(\\s*\\.)+");
    private static final Pattern SPACES = Pattern.compile("\\s+");
    private static final Pattern FIRST_SENTENCE = Pattern.compile("\\A[\\s\\S]{12,260}?[.!?](?:\\s|\\z)");

    private SpeakText() {}

    static String spoken(String markdown) {
        String s = CODE_BLOCK.matcher(markdown).replaceAll(" Code block omitted. ");
        s = INLINE_CODE.matcher(s).replaceAll("$1");
        s = IMAGE.matcher(s).replaceAll("$1");
        s = LINK.matcher(s).replaceAll("$1");
        s = URL.matcher(s).replaceAll("link");
        s = TABLE_DIVIDER.matcher(s).replaceAll("");
        s = PIPE.matcher(s).replaceAll(", ");
        s = HEADING.matcher(s).replaceAll("");
        s = LIST_MARK.matcher(s).replaceAll("");
        s = QUOTE.matcher(s).replaceAll("");
        s = EMPHASIS.matcher(s).replaceAll("");
        s = EMOJI.matcher(s).replaceAll("");
        s = LINE_BREAK.matcher(s).replaceAll(". ");
        s = DOUBLE_STOP.matcher(s).replaceAll("$1");
        return SPACES.matcher(s).replaceAll(" ").trim();
    }

    /** `text` in pieces of at most `max` characters, cut after a sentence end where there is one, so a long message is read in full. */
    static List<String> chunks(String text, int max) {
        List<String> out = new ArrayList<>();
        String rest = text;
        while (rest.length() > max) {
            String window = rest.substring(0, max);
            int sentence = Math.max(window.lastIndexOf(". "), Math.max(window.lastIndexOf("? "), window.lastIndexOf("! ")));
            int cut = sentence > max / 2.0 ? sentence : window.lastIndexOf(' ');
            int at = cut > max / 2.0 ? cut + 1 : max;
            out.add(rest.substring(0, at).trim());
            rest = rest.substring(at).trim();
        }
        if (!rest.isEmpty()) out.add(rest);
        return out;
    }

    /** `text` as short pieces for the host's voice: the first sentence alone, so speech starts quickly, then runs of sentences. */
    static List<String> pieces(String text) {
        Matcher head = FIRST_SENTENCE.matcher(text);
        boolean has = head.find();
        List<String> out = new ArrayList<>();
        if (has) out.add(head.group().trim());
        out.addAll(chunks(text.substring(has ? head.end() : 0).trim(), HOST_PIECE_CHARS));
        out.removeIf(String::isEmpty);
        return out;
    }
}
