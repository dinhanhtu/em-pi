package us.ninosh.empi;

import android.app.Activity;

import java.util.List;

/** The terminal search field's past queries (web SearchField with storeKey "search-recent:screen-find"): only a query that found something is kept. */
final class PaneTermRecent {
    static final String STORE = "search-recent.screen-find";
    /** Left alone this long with matches showing, a query joins the past ones. */
    static final long IDLE_MS = 1200;
    private static final int MIN_CHARS = 2;

    private final Activity host;
    private List<String> list;

    PaneTermRecent(Activity host) {
        this.host = host;
        list = ComposeHistory.unpackRecent(PaneListPrefs.text(host, STORE, "[]"));
    }

    /** A one-letter query matches nearly everything and one without matches is a typo: neither is worth keeping. */
    static boolean worth(String query, int count) {
        return query.trim().length() >= MIN_CHARS && count > 0;
    }

    /** Newest first. */
    List<String> list() {
        return list;
    }

    void remember(String query) {
        list = ComposeHistory.pushRecent(list, query);
        PaneListPrefs.setText(host, STORE, ComposeHistory.packRecent(list));
    }
}
