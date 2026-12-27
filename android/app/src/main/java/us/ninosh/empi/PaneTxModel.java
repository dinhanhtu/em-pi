package us.ninosh.empi;

import android.app.Activity;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** What a transcript holds and how it is read (web TranscriptBody.tsx load): pages from the dashboard, older ones above, the newest merged in, one read at a time, and a reply for a session that is no longer open dropped. */
final class PaneTxModel {
    enum Mode {
        /** The newest page, as a first look or the Latest button. */
        REPLACE,
        /** The page before the oldest loaded one. */
        OLDER,
        /** The newest page added to what is shown; quiet when it fails. */
        MERGE,
        /** The session from a given point forward, shown from its first line. */
        START,
        /** The page after the newest loaded one of a START. */
        LATER
    }

    interface Listener {
        /** The state changed; `how` is the kind of page that landed, or null when only busy or error changed. */
        void changed(Mode how);
    }

    private static final int PAGE = 40;

    private final Activity host;
    private final Listener listener;
    private String id;
    private boolean inflight;
    private int autoLoads;
    PaneTxPage page;
    List<PaneTxEntry> entries = Collections.emptyList();
    /** Where the next older page starts; null when everything older is loaded. */
    Long cursor;
    /** Where the next newer page starts after a START; null when the newest is loaded. */
    Long later;
    boolean busy;
    boolean gone;
    String error;

    PaneTxModel(Activity host, Listener listener) {
        this.host = host;
        this.listener = listener;
    }

    String id() {
        return id;
    }

    void reset(String next) {
        id = next;
        inflight = false;
        autoLoads = 0;
        page = null;
        entries = Collections.emptyList();
        cursor = null;
        later = null;
        busy = false;
        gone = false;
        error = null;
    }

    /** The Latest button starts the automatic paging over, so a session that begins with tool calls shows messages again. */
    void forgetAutoLoads() {
        autoLoads = 0;
    }

    /** A first look reads back by itself until it holds a few real messages. */
    void pageBackIfSparse() {
        if (!PaneTxLogic.wantsOlder(entries, cursor, busy, autoLoads)) return;
        autoLoads++;
        load(cursor, Mode.OLDER);
    }

    void load(Long at, Mode mode) {
        if (id == null || inflight) return;
        inflight = true;
        String mine = id;
        if (mode != Mode.MERGE) {
            busy = true;
            error = null;
            listener.changed(null);
        }
        StringBuilder path = new StringBuilder("/api/sessions/").append(mine).append("?limit=").append(PAGE);
        if (mode == Mode.START || mode == Mode.LATER) path.append("&after=").append(at == null ? 0 : at);
        else if (at != null) path.append("&before=").append(at);
        Bg.run(host, () -> PaneTxPage.parse(NativeApi.get(host, path.toString())), (next, e) -> {
            if (!mine.equals(id)) return;
            inflight = false;
            busy = false;
            if (next != null) apply(next, mode);
            else {
                if (PaneTxLogic.sessionGone(e)) gone = true;
                if (mode != Mode.MERGE) error = e.getMessage();
                listener.changed(null);
            }
        });
    }

    private void apply(PaneTxPage next, Mode mode) {
        if (mode == Mode.MERGE) {
            entries = PaneTxLogic.mergeLatest(entries, next.entries);
            // The reader's place in the history stays; only the totals and the newest messages move on.
            page = next;
        } else if (mode == Mode.LATER) {
            entries = PaneTxLogic.concat(entries, unseen(next.entries));
            later = next.next;
        } else if (mode == Mode.START) {
            page = next;
            cursor = next.cursor;
            later = next.next;
            entries = next.entries;
        } else {
            page = next;
            cursor = next.cursor;
            if (mode == Mode.REPLACE) later = null;
            entries = mode == Mode.REPLACE ? next.entries : PaneTxLogic.concat(next.entries, entries);
        }
        listener.changed(mode);
    }

    private List<PaneTxEntry> unseen(List<PaneTxEntry> incoming) {
        Set<String> seen = new HashSet<>();
        for (PaneTxEntry e : entries) seen.add(e.id);
        List<PaneTxEntry> fresh = new ArrayList<>();
        for (PaneTxEntry e : incoming) if (!seen.contains(e.id)) fresh.add(e);
        return fresh;
    }
}
