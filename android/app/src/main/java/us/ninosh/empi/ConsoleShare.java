package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

/** A finished run's output as a public link (web ConsoleParts ShareBar): the warning, the address to put in front of `/s/<token>`, and the copy and send of it. */
final class ConsoleShare {
    private ConsoleShare() {}

    /** Whole minutes the link still works, at least 1 while it does and 0 once it has run out or there is none. */
    static int minutesLeft(ConsoleLogic.Run r, long now) {
        if (r.shareToken.isEmpty() || r.shareExpires <= now) return 0;
        return (int) Math.max(1, (r.shareExpires - now + 59_999) / 60_000);
    }

    /** Only a finished run that printed something can be shared (the server refuses the rest). */
    static boolean canShare(ConsoleLogic.Run r, String output) {
        return !r.running() && r.shareToken.isEmpty() && !ConsoleLogic.plain(output).trim().isEmpty();
    }

    /** The address a person outside reaches the dashboard at, from `GET /api/public-url`. */
    static String address(String json) throws JSONException {
        return new JSONObject(json).getString("url");
    }

    static String url(String address, String token) {
        String a = address;
        while (a.endsWith("/")) a = a.substring(0, a.length() - 1);
        return a + "/s/" + token;
    }

    static String lineOf(int minutes) {
        return "Anyone with the link can read this output for " + minutes + " more min.";
    }

    /** Asks before making a link, since it needs no sign-in. */
    static void confirm(Activity host, Runnable create) {
        new AlertDialog.Builder(host).setTitle("Share this output").setMessage("Anyone with the link can read this output for 1 hour, without signing in. Check it for passwords and keys first.")
            .setPositiveButton("Create link", (d, w) -> create.run()).setNegativeButton("Cancel", null).show();
    }

    static void copy(Activity host, String url) {
        ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null) {
            Toast.makeText(host, "The clipboard is not available.", Toast.LENGTH_SHORT).show();
            return;
        }
        cm.setPrimaryClip(ClipData.newPlainText("em-pi", url));
        Toast.makeText(host, "Link copied.", Toast.LENGTH_SHORT).show();
    }

    /** The system share sheet with the link as text. */
    static void send(Activity host, String url) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url);
        host.startActivity(Intent.createChooser(i, "Send link"));
    }
}
