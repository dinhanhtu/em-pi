package us.ninosh.empi;

import android.app.Activity;

import java.util.List;

/** A search field's past queries (web SearchField with a storeKey): only a query that found something is kept. */
final class SearchRecent {
    static final String SCREEN = "search-recent.screen-find";
    static final String TRANSCRIPT = "search-recent.transcript";
    /** Left alone this long with matches showing, a query joins the past ones. */
    static final long IDLE_MS = 1200;
    private static final int MIN_CHARS = 2;

    private final Activity host;
    private final String store;
    private List<String> list;

    SearchRecent(Activity host, String store) {
        this.host = host;
        this.store = store;
        list = ComposeHistory.unpackRecent(PaneListPrefs.text(host, store, "[]"));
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
        PaneListPrefs.setText(host, store, ComposeHistory.packRecent(list));
    }
}
