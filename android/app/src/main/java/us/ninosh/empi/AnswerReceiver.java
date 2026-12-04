package us.ninosh.empi;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.app.RemoteInput;
import android.content.Intent;
import android.os.Bundle;

import org.json.JSONObject;

import java.io.OutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** The Yes / No buttons of a notification: the server checks the question is still on screen before it sends the key. */
public final class AnswerReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String pane = intent.getStringExtra(Notices.EXTRA_PANE);
        String answer = intent.getStringExtra("answer");
        String tag = intent.getStringExtra("tag");
        String approvalId = intent.getStringExtra("approvalId");
        if (!PaneIds.valid(pane) || !Answers.known(answer) || tag == null) return;
        if (Answers.isApproval(answer) && !Answers.validApprovalId(approvalId)) return;
        String text = null;
        if (Answers.isReply(answer)) {
            Bundle typed = RemoteInput.getResultsFromIntent(intent);
            CharSequence value = typed == null ? null : typed.getCharSequence(Notices.KEY_REPLY);
            text = value == null ? "" : value.toString().trim();
            if (text.isEmpty() || text.length() > 4000) return;
        }
        final String message = text;
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                Notices.result(ctx, tag, post(ctx, pane, answer, approvalId, message));
            } finally {
                pending.finish();
            }
        }, "em-pi-answer").start();
    }

    private static String post(Context ctx, String pane, String answer, String approvalId, String text) {
        String server = Session.server(ctx);
        String cookie = Session.cookie(ctx);
        if (server == null || cookie == null) return "Not paired.";
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/panes/" + pane.replace("%", "%25") + Answers.path(answer)).openConnection();
            try {
                c.setRequestMethod("POST");
                c.setRequestProperty("Cookie", cookie);
                c.setRequestProperty("Content-Type", "application/json");
                c.setConnectTimeout(15_000);
                c.setReadTimeout(15_000);
                c.setDoOutput(true);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(Answers.body(answer, approvalId, text).getBytes(StandardCharsets.UTF_8));
                }
                int status = c.getResponseCode();
                if (status == 200) return Answers.done(answer);
                try (InputStream err = c.getErrorStream()) {
                    java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[1024];
                    for (int n; err != null && (n = err.read(chunk)) > 0 && buf.size() < 8192; ) buf.write(chunk, 0, n);
                    String body = buf.toString("UTF-8");
                    String why = new JSONObject(body).optString("error");
                    return why.isEmpty() ? "Could not answer (" + status + ")." : why;
                }
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            return "Could not answer: " + e.getMessage();
        }
    }
}
