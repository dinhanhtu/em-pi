package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The messages as views in a column. Blocks already drawn are kept as they are: the Markdown is not parsed again every few seconds and a selection survives. */
final class PaneTxList {
    private final Activity host;
    private final LinearLayout column;
    private final String pane;
    private final PaneTxPins pins;
    private final PaneTxVoice voice;
    private PaneTxBubbles bubbles;
    private Map<String, View> views = new HashMap<>();
    private Map<String, String> signatures = new HashMap<>();
    private List<PaneTxEntry> drawn;
    /** The message a search result or a jump opened, outlined with whatever folds it sits in opened. */
    private String hitId;
    private final PaneReplySpans.Paths paths;
    private List<String> blockIds = new ArrayList<>();
    private Map<String, View> blockOf = new HashMap<>();

    PaneTxList(Activity host, Palette p, LinearLayout column, String pane, PaneTxPins pins, PaneReplySpans.Paths paths) {
        this.host = host;
        this.paths = paths;
        this.column = column;
        this.pane = pane;
        this.pins = pins;
        voice = new PaneTxVoice(host, pins::project);
        bubbles = new PaneTxBubbles(host, p, pane, pins, voice, paths);
    }

    /** Draws again with the new colours. */
    void relook(Palette p) {
        bubbles = new PaneTxBubbles(host, p, pane, pins, voice, paths);
        views = new HashMap<>();
        signatures = new HashMap<>();
        drawn = null;
    }

    /** The reader is going away: what it was reading stops. */
    void release() {
        voice.release();
    }

    /** The message to outline from the next draw on; null for none. */
    void hit(String id) {
        hitId = id;
        drawn = null;
    }

    /** The block of the message a search result or a jump opened; null when there is none or it is not drawn. */
    View hitBlock() {
        return hitId == null ? null : blockOf.get(hitId);
    }

    /** The block (a message, or the run of tool steps that holds it) drawn for the message `id`; null when it is not drawn. */
    View blockOf(String id) {
        return blockOf.get(id);
    }

    /** The first message of the block at `index` in the column: where a reader stopped. */
    String idAt(int index) {
        return blockIds.get(index);
    }

    /** Forgets what was drawn, so the next draw makes every view anew; another session starts with no message on VI. */
    void reset() {
        voice.forget();
        views = new HashMap<>();
        signatures = new HashMap<>();
        drawn = null;
    }

    /** Does nothing when `entries` is the list drawn last; says whether it drew. */
    boolean draw(List<PaneTxEntry> entries) {
        if (entries == drawn) return false;
        drawn = entries;
        Map<String, View> nextViews = new HashMap<>();
        Map<String, String> nextSigs = new HashMap<>();
        List<String> ids = new ArrayList<>();
        Map<String, View> byEntry = new HashMap<>();
        column.removeAllViews();
        for (PaneTxLogic.Block b : PaneTxLogic.group(entries)) {
            String key = b.key();
            // A view drawn before the outline moved here is not the one to keep.
            String sig = b.signature() + (b.holds(hitId) ? "#" : "");
            View v = views.get(key);
            if (v == null || !sig.equals(signatures.get(key))) v = b.isTools() ? bubbles.tools(b.steps, hitId) : bubbles.entry(b.entry, hitId);
            nextViews.put(key, v);
            nextSigs.put(key, sig);
            ids.add(b.isTools() ? b.steps.get(0).id : b.entry.id);
            if (b.isTools()) for (PaneTxEntry s : b.steps) byEntry.put(s.id, v);
            else byEntry.put(b.entry.id, v);
            column.addView(v);
        }
        blockIds = ids;
        blockOf = byEntry;
        views = nextViews;
        signatures = nextSigs;
        return true;
    }
}
