package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.widget.LinearLayout;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * The card that is open in the Sessions list: its last prompt and reply read once from the session's newest page, and the way into the
 * full transcript (web SessionPreview). One card is open at a time, so the list keeps its length.
 */
final class SessionsPeek {
    private final Activity host;
    private final Palette p;
    private final Runnable redraw;
    private final Map<String, String[]> read = new HashMap<>();
    private final Map<String, String> failed = new HashMap<>();
    private final Set<String> loading = new HashSet<>();
    private String open;

    SessionsPeek(Activity host, Palette p, Runnable redraw) {
        this.host = host;
        this.p = p;
        this.redraw = redraw;
    }

    boolean isOpen(String id) {
        return id.equals(open);
    }

    void toggle(String id) {
        open = id.equals(open) ? null : id;
        if (open != null && !read.containsKey(id) && !loading.contains(id)) load(id);
        redraw.run();
    }

    /** Under an open card: the two messages, or why there are none; the transcript button follows them. */
    void add(LinearLayout card, String id, java.util.function.Consumer<String> openSession) {
        if (!isOpen(id)) return;
        String[] got = read.get(id);
        String bad = failed.get(id);
        if (bad != null) card.addView(PaneTxFoot.note(host, bad, p.bad));
        else if (got == null) card.addView(PaneTxFoot.note(host, "Reading\u2026", p.muted));
        else if (got[0].isEmpty() && got[1].isEmpty()) card.addView(PaneTxFoot.note(host, "Nothing to show yet.", p.muted));
        else {
            if (!got[0].isEmpty()) card.addView(UiKit.text(host, "You  " + got[0], 14, p.text, false), UiKit.wide(host, 6));
            if (!got[1].isEmpty()) card.addView(UiKit.text(host, "Agent  " + got[1], 14, p.text, false), UiKit.wide(host, 6));
        }
        if (DashboardLink.validView("session/" + id)) card.addView(UiKit.button(host, p, "Open the transcript", UiKit.PLAIN, v -> openSession.accept(id)), UiKit.wide(host, 6));
    }

    private void load(String id) {
        loading.add(id);
        failed.remove(id);
        Bg.run(host, () -> SessionsLogic.preview(NativeApi.get(host, "/api/sessions/" + Uri.encode(id) + "?limit=40")), (got, e) -> {
            loading.remove(id);
            if (got != null) read.put(id, got);
            else failed.put(id, e == null || e.getMessage() == null ? "Could not read this session." : e.getMessage());
            redraw.run();
        });
    }
}
