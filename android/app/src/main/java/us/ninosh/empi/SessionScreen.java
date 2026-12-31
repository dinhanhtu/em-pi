package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.function.Consumer;

/** One past session read in full over the other screens, with Resume or Open pane and the hand-over chips (web views/Transcript.tsx). */
final class SessionScreen {
    private static final long OPEN_MS = 10000;

    private final Activity host;
    private final Runnable exit;
    private final Consumer<String> openPane;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable again = this::asked;
    private final LinearLayout column;
    private final TextView project;
    private final TextView title;
    private final FrameLayout slot;
    private final Button back;
    private final Button openHere;
    private final SessionActions actions;
    private Palette p;
    private PaneTxView tx;
    private String id;
    private String inPane;
    private boolean shown;

    SessionScreen(Activity host, Palette p, Runnable exit, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.exit = exit;
        this.openPane = openPane;
        column = UiKit.column(host);
        back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> exit.run());
        back.setContentDescription("Back");
        project = UiKit.text(host, "Session", 16, p.text, true);
        title = UiKit.text(host, "", 12, p.muted, false);
        for (TextView t : new TextView[] {project, title}) {
            t.setMaxLines(1);
            t.setEllipsize(TextUtils.TruncateAt.END);
        }
        slot = new FrameLayout(host);
        openHere = UiKit.button(host, p, "Open pane", UiKit.PRIMARY, v -> {
            if (inPane != null) openPane.accept(inPane);
        });
        actions = new SessionActions(host, p, openPane);
        LinearLayout names = UiKit.column(host);
        names.addView(project);
        names.addView(title);
        LinearLayout head = UiKit.row(host);
        int pad = UiKit.dp(host, 8);
        head.setPadding(pad, pad, pad, pad / 2);
        head.addView(back);
        head.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
        head.addView(slot);
        column.addView(head);
        column.addView(actions.view);
        column.setBackgroundColor(p.page);
    }

    View view() {
        return column;
    }

    /** Reads `sessionId` from its newest end; a page left open before is let go. */
    void open(String sessionId) {
        open(sessionId, null, 0, null);
    }

    /** From a search of what was said: the session opens at message `hit` with `words` marked, when a hit is given. */
    void open(String sessionId, String hit, long at, String words) {
        close();
        id = sessionId;
        inPane = null;
        actions.reset();
        project.setText(SessionActionsLogic.UNNAMED);
        title.setText("");
        slot.removeAllViews();
        tx = new PaneTxView(host, p, null, null);
        tx.onPage(this::header);
        column.addView(tx.view(), new LinearLayout.LayoutParams(-1, 0, 1));
        if (hit == null) tx.open(sessionId, false, false);
        else tx.openAt(sessionId, hit, at, words);
        if (shown) tx.show();
        asked();
    }

    /** Lets go of the page; the screen is empty until the next {@link #open}. */
    void close() {
        handler.removeCallbacksAndMessages(null);
        if (tx == null) return;
        tx.release();
        column.removeView(tx.view());
        tx = null;
        id = null;
        actions.reset();
    }

    void show() {
        shown = true;
        if (tx == null) return;
        tx.show();
        asked();
    }

    void hide() {
        shown = false;
        handler.removeCallbacksAndMessages(null);
        if (tx != null) tx.hide();
    }

    /** Undoes one step inside the page (its search, pins or a sub-agent link); false when Back should leave it. */
    boolean back() {
        return tx != null && tx.back();
    }

    void relook(Palette next) {
        p = next;
        column.setBackgroundColor(p.page);
        project.setTextColor(p.text);
        title.setTextColor(p.muted);
        actions.relook(next);
        if (tx != null) tx.relook(next);
    }

    void release() {
        close();
    }

    private void header() {
        PaneTxPage page = tx == null ? null : tx.page();
        if (page == null) return;
        if (!page.project.isEmpty()) project.setText(page.project);
        title.setText(page.title);
        boolean own = page.parentId == null;
        actions.session(id, page.agent, page.project, own);
        slot.removeAllViews();
        if (inPane != null) slot.addView(openHere);
        else if (own) slot.addView(actions.resume);
    }

    /** Whether the session is open in a pane now, asked again while the page is shown: it is Open pane then, not Resume. */
    private void asked() {
        String asking = id;
        Bg.run(host, () -> SessionActionsLogic.openPane(NativeApi.get(host, "/api/sessions/open"), asking), (pane, e) -> {
            if (!asking.equals(id)) return;
            if (e == null && (pane == null ? inPane != null : !pane.equals(inPane))) {
                inPane = pane;
                header();
            }
            handler.removeCallbacks(again);
            if (shown) handler.postDelayed(again, OPEN_MS);
        });
    }
}
