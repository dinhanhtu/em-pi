package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import org.json.JSONException;

import java.io.IOException;
import java.util.function.Consumer;

/**
 * What an omp form, swipe deck or Claude Code / agy choice menu asks, as tappable answers (AskPanel in ui/AskPanel.tsx).
 * Like {@link ApprovalSection} it reads its question itself, every three seconds while the pane waits.
 */
final class AskSection implements PaneSection {
    private static final long PERIOD_MS = 3000;
    private static final long RELOAD_AFTER_ANSWER_MS = 300;

    /** A deck tap's reply: whether the deck is finished, and the ask that follows when it is not. */
    private static final class DeckReply {
        final boolean done;
        final AskInfo ask;

        DeckReply(String json) throws JSONException {
            done = AskInfo.isDone(json);
            ask = AskInfo.parse(json);
        }
    }

    private final Activity host;
    private final Palette p;
    private final AskHost cb;
    private final LinearLayout root;
    private final AskPoller poller;
    private PaneInfo pane;
    private AskInfo current;
    private AskFormView form;
    private AskDeckView deck;
    private boolean sending;

    AskSection(Activity host, Palette p, AskHost cb) {
        this.host = host;
        this.p = p;
        this.cb = cb;
        root = UiKit.column(host);
        int pad = UiKit.dp(host, 10);
        root.setPadding(pad, pad, pad, pad);
        root.setBackground(UiKit.shape(host, p.wash(p.warn, 0.12f), p.warn, 1, 12));
        root.setVisibility(View.GONE);
        poller = new AskPoller(root, PERIOD_MS, this::read);
    }

    @Override
    public View view() {
        return root;
    }

    /** The card left the list: stop reading the form. */
    void release() {
        poller.stop();
    }

    boolean isOpen() {
        return current != null;
    }

    @Override
    public void update(PaneInfo next, long now) {
        pane = next;
        // only these agents' screens are read for a question; an open one always shows as waiting
        boolean wanted = next.needsYou() && ("omp".equals(next.agent) || "claude".equals(next.agent) || "agy".equals(next.agent));
        if (!wanted && current != null) close();
        poller.refreshed(wanted);
    }

    private void read(Runnable done) {
        String id = pane.id;
        Bg.run(host, () -> AskInfo.parse(NativeApi.get(host, AskErrors.path(id, "ask"))), (a, e) -> {
            // a failed read keeps what is shown: the next poll tries again
            if (e == null) apply(a);
            done.run();
        });
    }

    private void apply(AskInfo polled) {
        if (polled == null) {
            if (current != null) close();
        } else if (current != null && polled.id.equals(current.id)) {
            current = polled;
            // a form keeps what was ticked and typed; only a deck follows the terminal
            if (deck != null) deck.show(polled);
        } else {
            open(polled);
        }
    }

    private void open(AskInfo ask) {
        boolean was = isOpen();
        current = ask;
        form = null;
        deck = null;
        sending = false;
        root.removeAllViews();
        if (ask.isDeck()) {
            deck = new AskDeckView(host, p, (action, index, note) -> sendDeck(ask, action, index, note));
            deck.show(ask);
            root.addView(deck.view());
        } else if (ask.supported) {
            form = new AskFormView(host, p, ask, this::sendForm);
            root.addView(form.view());
        } else {
            root.addView(AskFormView.readOnly(host, p, ask));
        }
        root.setVisibility(View.VISIBLE);
        if (!was) cb.shownChanged();
    }

    private void close() {
        current = null;
        form = null;
        deck = null;
        root.removeAllViews();
        root.setVisibility(View.GONE);
        cb.shownChanged();
    }

    /** The question is answered: hide it, and read the pane and the next question soon. */
    private void answered() {
        close();
        poller.reload(RELOAD_AFTER_ANSWER_MS);
        cb.changed();
    }

    private void sendForm(String body) {
        if (sending) return;
        sending = true;
        form.setBusy(true);
        form.setError(null);
        AskFormView view = form;
        Bg.run(host, () -> AskInfo.following(NativeApi.post(host, AskErrors.path(pane.id, "ask"), body)), (next, e) -> {
            sending = false;
            if (e == null) {
                if (next != null) open(next);
                else answered();
                return;
            }
            view.setBusy(false);
            failed(e, view::setError);
        });
    }

    private void sendDeck(AskInfo ask, String action, int index, String note) {
        if (sending) return;
        sending = true;
        AskDeckView view = deck;
        view.setSending(action);
        String body = AskDraft.deckBody(ask.id, index, action, note);
        Bg.run(host, () -> new DeckReply(NativeApi.post(host, AskErrors.path(pane.id, "ask"), body)), (r, e) -> {
            sending = false;
            if (e != null) {
                failed(e, view::setFailed);
            } else if ("submit".equals(action) || r.done) {
                answered();
            } else if (r.ask != null) {
                current = r.ask;
                view.replace(r.ask);
            } else {
                view.setFailed(null);
            }
        });
    }

    /** A refused answer: a question already gone is read again without a word, one that moved on is read again and says so. */
    private void failed(IOException e, Consumer<String> say) {
        int status = AskErrors.status(e);
        if (AskErrors.questionGone(status)) {
            poller.reload(0);
            say.accept(null);
            return;
        }
        if (AskErrors.questionMoved(status)) poller.reload(0);
        say.accept(AskErrors.words(e));
    }
}
