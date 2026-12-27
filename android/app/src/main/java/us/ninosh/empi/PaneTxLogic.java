package us.ninosh.empi;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The rules of the transcript that need no view (web logic.ts groupEntries, mergeLatest, scrollEnds, olderOnTop, recentImages, sessionGone). */
final class PaneTxLogic {
    /** How many user and agent messages a first look should hold before it stops reading older pages by itself. */
    static final int WANTED_MESSAGES = 6;
    static final int MAX_AUTO_PAGES = 5;
    private static final Pattern URL = Pattern.compile("https?://[^\\s<>\"'`]+");

    /** One message, or a run of tool calls and results folded into one. */
    static final class Block {
        final PaneTxEntry entry;
        final List<PaneTxEntry> steps;

        private Block(PaneTxEntry entry, List<PaneTxEntry> steps) {
            this.entry = entry;
            this.steps = steps;
        }

        boolean isTools() {
            return steps != null;
        }

        /** What keeps a drawn block valid: the same key and signature means the same pixels, so the view is reused. */
        String key() {
            return isTools() ? "t" + steps.get(0).id : "e" + entry.id;
        }

        String signature() {
            return isTools() ? steps.size() + ":" + steps.get(steps.size() - 1).id : entry.id;
        }

        /** Whether the message `id` is this block's entry or one of its steps. */
        boolean holds(String id) {
            if (id == null) return false;
            if (!isTools()) return entry.id.equals(id);
            for (PaneTxEntry s : steps) if (s.id.equals(id)) return true;
            return false;
        }
    }

    static final class Ends {
        final boolean atTop;
        final boolean atBottom;

        Ends(boolean atTop, boolean atBottom) {
            this.atTop = atTop;
            this.atBottom = atBottom;
        }
    }

    private PaneTxLogic() {}

    /** Runs of tool calls and results collapse into one block; an entry with images stays outside, so a screenshot is not behind a fold. */
    static List<Block> group(List<PaneTxEntry> entries) {
        List<Block> blocks = new ArrayList<>();
        for (PaneTxEntry e : entries) {
            Block last = blocks.isEmpty() ? null : blocks.get(blocks.size() - 1);
            if (e.isToolStep() && !e.hasImages()) {
                if (last != null && last.isTools()) last.steps.add(e);
                else {
                    List<PaneTxEntry> steps = new ArrayList<>();
                    steps.add(e);
                    blocks.add(new Block(null, steps));
                }
            } else blocks.add(new Block(e, null));
        }
        return blocks;
    }

    /** "3 tool calls · bash, read": the count of calls (or of all steps when there are only results) and up to four distinct tool names. */
    static String toolSummary(List<PaneTxEntry> steps) {
        int calls = 0;
        Set<String> names = new LinkedHashSet<>();
        for (PaneTxEntry e : steps) {
            if (!PaneTxEntry.TOOL.equals(e.kind)) continue;
            calls++;
            names.add(e.tool != null ? e.tool : e.text.split(":", 2)[0]);
        }
        int n = calls > 0 ? calls : steps.size();
        StringBuilder out = new StringBuilder(n + (n == 1 ? " tool call" : " tool calls"));
        int shown = 0;
        for (String name : names) {
            if (shown++ == 4) break;
            out.append(shown == 1 ? " \u00b7 " : ", ").append(name);
        }
        return out.toString();
    }

    /** Adds what the newest page has that the reader lacks; a gap (none of the shown ones in it) starts over from that page. */
    static List<PaneTxEntry> mergeLatest(List<PaneTxEntry> shown, List<PaneTxEntry> newest) {
        Set<String> seen = new HashSet<>();
        for (PaneTxEntry e : shown) seen.add(e.id);
        List<PaneTxEntry> fresh = new ArrayList<>();
        for (PaneTxEntry e : newest) if (!seen.contains(e.id)) fresh.add(e);
        if (fresh.isEmpty()) return shown;
        if (shown.isEmpty() || seen.contains(newest.get(0).id)) {
            List<PaneTxEntry> merged = new ArrayList<>(shown);
            merged.addAll(fresh);
            return merged;
        }
        return newest;
    }

    static List<PaneTxEntry> concat(List<PaneTxEntry> first, List<PaneTxEntry> second) {
        List<PaneTxEntry> all = new ArrayList<>(first);
        all.addAll(second);
        return all;
    }

    /** Within `edge` px of the top or the bottom of what scrolls; content that does not overflow is both. */
    static Ends scrollEnds(int scrollTop, int scrollHeight, int clientHeight, int edge) {
        return new Ends(scrollTop < edge, scrollHeight - scrollTop - clientHeight < edge);
    }

    /** The older page to read when the reader reaches the top, or null: older messages must exist, the reader must be scrolled up, and nothing loading or gone. */
    static Long olderOnTop(Ends ends, Long cursor, boolean busy, boolean gone) {
        if (!ends.atTop || ends.atBottom || busy || gone) return null;
        return cursor;
    }

    /** A first look reads back page by page while it holds fewer than {@link #WANTED_MESSAGES} messages, at most {@link #MAX_AUTO_PAGES} times. */
    static boolean wantsOlder(List<PaneTxEntry> entries, Long cursor, boolean busy, int autoPages) {
        if (cursor == null || busy || autoPages >= MAX_AUTO_PAGES) return false;
        int messages = 0;
        for (PaneTxEntry e : entries) if (e.isMessage()) messages++;
        return messages < WANTED_MESSAGES;
    }

    /** Only a 404 says the session file is gone; a blip or an unreachable dashboard may read fine next time. */
    static boolean sessionGone(IOException error) {
        return error instanceof NativeApi.Refusal && ((NativeApi.Refusal) error).status == 404;
    }

    /** How much of the session a search has read, from its end: 100 when it reached the start, null when the answer does not add up. */
    static Integer searchedPercent(Long cursor, long size) {
        if (cursor == null) return 100;
        return size > 0 && cursor <= size ? (int) Math.floor((1 - (double) cursor / size) * 100) : null;
    }

    /** The newest `max` pictures of the entries, oldest first, without repeats. */
    static List<String> recentImages(List<PaneTxEntry> entries, int max) {
        Set<String> all = new LinkedHashSet<>();
        for (PaneTxEntry e : entries) all.addAll(e.images);
        List<String> list = new ArrayList<>(all);
        return list.subList(Math.max(0, list.size() - max), list.size());
    }

    /** Plain text with its typed http(s) addresses as link runs and nothing else read as markup (web Linkified). */
    static List<PaneReplyInline.Run> urlRuns(String text) {
        List<PaneReplyInline.Run> runs = new ArrayList<>();
        Matcher m = URL.matcher(text);
        int at = 0;
        while (m.find()) {
            String url = m.group().replaceFirst("[.,;:!?'\\]]+$", "");
            if (!url.matches("^https?://[^/?#]+.*")) continue;
            if (m.start() > at) runs.add(new PaneReplyInline.Run(text.substring(at, m.start()), 0, null));
            runs.add(new PaneReplyInline.Run(url, 0, url));
            at = m.start() + url.length();
        }
        if (at < text.length()) runs.add(new PaneReplyInline.Run(text.substring(at), 0, null));
        return runs;
    }
}
