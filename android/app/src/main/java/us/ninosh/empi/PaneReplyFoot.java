package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URLEncoder;

/**
 * Pin, VI, Speak and Copy for the reply a card shows (web ReplyFoot.tsx + useVi.ts + SpeakButton.tsx). Slot: right-aligned row
 * directly under the reply. A pin looks up the session's newest assistant message when tapped, since the card only has the reply's text.
 * Speak reads the text on show (the Vietnamese one while VI is on) through the shared {@link Speaker}.
 */
final class PaneReplyFoot implements PaneSection {
    private final Activity host;
    private final PaneReplyView reply;
    private final LinearLayout row;
    private final Button pin;
    private final Button vi;
    private final Button speak;
    private final Speaker speaker;
    private final Runnable speakerListener = this::showSpeak;
    private String speakFor = "";
    private boolean speakable;
    private String paneId = "";
    private String project = "";
    private boolean pinned;
    private boolean viOn;
    private boolean translating;
    private String viFrom;
    private String viText;

    PaneReplyFoot(Activity host, Palette p, PaneReplyView reply) {
        this.host = host;
        this.reply = reply;
        row = UiKit.row(host);
        pin = UiKit.button(host, p, "Pin", UiKit.PLAIN, v -> togglePin());
        vi = UiKit.button(host, p, "VI", UiKit.PLAIN, v -> toggleVi());
        speaker = Speaker.shared(host);
        speak = UiKit.button(host, p, "Speak", UiKit.PLAIN, v -> toggleSpeak());
        Button copy = PaneReplyCopy.button(host, p, "Copy", reply::text);
        // the flat text buttons the web puts under a reply, and the transcript bubbles already use
        for (Button b : new Button[] {pin, vi, speak, copy}) PaneTxFoot.quiet(host, p, b);
        // evenly spaced across the card, as the web's foot is
        for (Button b : new Button[] {pin, vi, speak, copy}) row.addView(b, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        row.setVisibility(View.GONE);
        speaker.listen(speakerListener);
    }

    /** The card is going away: its listener is dropped, and it stops reading if it was the one being read. */
    void release() {
        speaker.unlisten(speakerListener);
        if (speaker.speaking(this)) speaker.stop();
    }

    /** What the card shows right now: the translation while VI is on and current, else the reply. */
    private String shown() {
        String text = reply.text();
        return viOn && viText != null && text.equals(viFrom) ? viText : text;
    }

    private void toggleSpeak() {
        if (speaker.speaking(this)) speaker.stop();
        else speaker.speak(this, SpeakText.spoken(shown()));
    }

    /** Absent when there is nothing to read or no voice to read it with. */
    private void showSpeak() {
        String text = shown();
        // the poll calls this for every card, and a long reply is not worth rewriting to words each time
        if (!text.equals(speakFor)) {
            speakFor = text;
            speakable = !SpeakText.spoken(text).isEmpty();
        }
        speak.setVisibility(speaker.can() && speakable ? View.VISIBLE : View.GONE);
        boolean reading = speaker.speaking(this);
        speak.setText(reading ? "Stop" : "Speak");
        speak.setContentDescription(reading ? "Stop reading this message" : "Read this message aloud");
    }

    @Override
    public View view() {
        return row;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        paneId = pane.id;
        project = pane.project();
        row.setVisibility(reply.text().isEmpty() ? View.GONE : View.VISIBLE);
        showSpeak();
        // the effect in useVi.ts: while VI is on, a new reply is translated as it arrives
        if (viOn && !translating && !reply.text().equals(viFrom)) translate();
    }

    static String pinSnippet(String kind, String tool, String text) {
        return "result".equals(kind) ? (tool == null || tool.isEmpty() ? "result" : tool) + ": " + text : text;
    }

    private void toggleVi() {
        viOn = !viOn;
        if (viOn && !reply.text().equals(viFrom)) translate();
        show();
    }

    private void translate() {
        String src = reply.text();
        if (src.trim().isEmpty() || project.isEmpty()) {
            viOn = false;
            show();
            return;
        }
        translating = true;
        Bg.run(host, () -> {
            JSONObject body = new JSONObject().put("text", src).put("project", project);
            String out = NativeApi.post(host, "/api/translate", body.toString());
            return new JSONObject(out).optString("vi", "");
        }, (vi, err) -> {
            translating = false;
            // a helper that is down keeps the English words and the next tap retries
            if (err != null || vi == null || vi.isEmpty()) viOn = false;
            else {
                viFrom = src;
                viText = vi;
            }
            show();
        });
        show();
    }

    private void show() {
        vi.setText(viOn ? "EN" : "VI");
        reply.translation(viOn ? viFrom : null, viOn ? viText : null);
        showSpeak();
    }

    private void togglePin() {
        boolean on = pinned;
        String id = paneId;
        pin.setEnabled(false);
        Bg.run(host, () -> pinWork(id, on), (now, err) -> {
            pin.setEnabled(true);
            if (err != null) {
                new AlertDialog.Builder(host).setMessage(err.getMessage()).setPositiveButton("OK", null).show();
                return;
            }
            pinned = now;
            pin.setText(pinned ? "Unpin" : "Pin");
        });
    }

    /** True when the reply is pinned afterwards. A message that was already pinned shows as pinned by the first tap, since the button read "Pin". */
    private Boolean pinWork(String id, boolean on) throws Exception {
        String session = new JSONObject(NativeApi.get(host, PaneHeadHttp.path(id, "session"))).getString("id");
        JSONObject page = new JSONObject(NativeApi.get(host, "/api/sessions/" + session + "?limit=40"));
        JSONObject last = null;
        JSONArray entries = page.optJSONArray("entries");
        for (int i = entries == null ? -1 : entries.length() - 1; i >= 0; i--) {
            JSONObject e = entries.getJSONObject(i);
            if ("assistant".equals(e.optString("kind")) && e.has("at") && !e.isNull("at")) {
                last = e;
                break;
            }
        }
        if (last == null) throw new IOException("This reply is not in the session log yet.");
        String list = "/api/pins?session=" + URLEncoder.encode(session, "UTF-8");
        String entryId = last.getString("id");
        boolean pinnedNow = false;
        JSONArray pins = new JSONObject(NativeApi.get(host, list)).optJSONArray("pins");
        for (int i = 0; pins != null && i < pins.length(); i++) if (entryId.equals(pins.getJSONObject(i).optString("id"))) pinnedNow = true;
        if (on && pinnedNow) NativeApi.delete(host, list + "&id=" + URLEncoder.encode(entryId, "UTF-8"));
        else if (!pinnedNow) {
            JSONObject body = new JSONObject().put("session", session).put("id", entryId).put("at", last.get("at"))
                    .put("kind", last.optString("kind")).put("snippet", pinSnippet(last.optString("kind"), last.optString("tool", null), last.optString("text")))
                    .put("project", page.opt("project")).put("title", page.opt("title"));
            if (last.has("ts")) body.put("ts", last.get("ts"));
            NativeApi.post(host, "/api/pins", body.toString());
        }
        return on ? !pinnedNow : true;
    }
}
