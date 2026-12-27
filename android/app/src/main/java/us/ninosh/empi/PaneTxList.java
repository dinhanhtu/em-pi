package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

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

    PaneTxList(Activity host, Palette p, LinearLayout column, String pane, PaneTxPins pins) {
        this.host = host;
        this.column = column;
        this.pane = pane;
        this.pins = pins;
        voice = new PaneTxVoice(host, pins::project);
        bubbles = new PaneTxBubbles(host, p, pane, pins, voice);
    }

    /** Draws again with the new colours. */
    void relook(Palette p) {
        bubbles = new PaneTxBubbles(host, p, pane, pins, voice);
        views = new HashMap<>();
        signatures = new HashMap<>();
        drawn = null;
    }

    /** The reader is going away: what it was reading stops. */
    void release() {
        voice.release();
    }

    /** Forgets what was drawn, so the next draw makes every view anew; another session starts with no message on VI. */
    void reset() {
        voice.forget();
        views = new HashMap<>();
        signatures = new HashMap<>();
        drawn = null;
    }

    /** Does nothing when `entries` is the list drawn last. */
    void draw(List<PaneTxEntry> entries) {
        if (entries == drawn) return;
        drawn = entries;
        Map<String, View> nextViews = new HashMap<>();
        Map<String, String> nextSigs = new HashMap<>();
        column.removeAllViews();
        for (PaneTxLogic.Block b : PaneTxLogic.group(entries)) {
            String key = b.key();
            View v = views.get(key);
            if (v == null || !b.signature().equals(signatures.get(key))) v = b.isTools() ? bubbles.tools(b.steps) : bubbles.entry(b.entry);
            nextViews.put(key, v);
            nextSigs.put(key, b.signature());
            column.addView(v);
        }
        views = nextViews;
        signatures = nextSigs;
    }
}
