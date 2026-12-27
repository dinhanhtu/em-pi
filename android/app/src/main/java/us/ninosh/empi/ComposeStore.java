package us.ninosh.empi;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.List;

/** The message box's own settings on this phone, where the web uses localStorage: drafts, recent messages, reply modes, voice engine. */
final class ComposeStore {
    private final SharedPreferences prefs;

    ComposeStore(Context ctx) {
        prefs = ctx.getApplicationContext().getSharedPreferences("empi-compose", Context.MODE_PRIVATE);
    }

    String draft(String paneId, long now) {
        return ComposeHistory.unpackDraft(prefs.getString("draft:" + paneId, null), now);
    }

    void saveDraft(String paneId, String text, long now) {
        String packed = ComposeHistory.packDraft(text, now);
        SharedPreferences.Editor e = prefs.edit();
        if (packed == null) e.remove("draft:" + paneId);
        else e.putString("draft:" + paneId, packed);
        e.apply();
    }

    List<String> recent() {
        return ComposeHistory.unpackRecent(prefs.getString("sent-recent", null));
    }

    void remember(String text) {
        prefs.edit().putString("sent-recent", ComposeHistory.packRecent(ComposeHistory.pushRecent(recent(), text))).apply();
    }

    String mode(String paneId) {
        return ComposeMode.valid(prefs.getString("reply-mode:" + paneId, null));
    }

    void setMode(String paneId, String mode) {
        prefs.edit().putString("reply-mode:" + paneId, mode).apply();
    }

    /** Whether a tap on a saved message sends it (this phone's choice) rather than filling the box. */
    boolean sendOnTap() {
        return prefs.getBoolean("snippet-send", false);
    }

    void setSendOnTap(boolean on) {
        prefs.edit().putBoolean("snippet-send", on).apply();
    }

    String engine() {
        return prefs.getString("stt-engine", "whisper");
    }

    void setEngine(String engine) {
        prefs.edit().putString("stt-engine", engine).apply();
    }
}
