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

/** The buttons of a notification: the server checks the question is still on screen (or still open) before it acts. */
public final class AnswerReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String pane = intent.getStringExtra(Notices.EXTRA_PANE);
        String answer = intent.getStringExtra("answer");
        String tag = intent.getStringExtra("tag");
        String approvalId = intent.getStringExtra("approvalId");
        String gate = intent.getStringExtra("gate");
        if (tag == null || answer == null) return;
        final String path, body, done;
        if (Answers.isGate(answer)) {
            if (!Answers.validGateId(gate)) return;
            path = Answers.gatePath(gate);
            body = Answers.gateBody(answer);
            done = Answers.done(answer, intent.getStringExtra("label"));
        } else {
            if (!PaneIds.valid(pane) || !Answers.known(answer)) return;
            if (Answers.isApproval(answer) && !Answers.validApprovalId(approvalId)) return;
            String text = null;
            if (Answers.isReply(answer)) {
                Bundle typed = RemoteInput.getResultsFromIntent(intent);
                CharSequence value = typed == null ? null : typed.getCharSequence(Notices.KEY_REPLY);
                text = value == null ? "" : value.toString().trim();
                if (text.isEmpty() || text.length() > 4000) return;
            }
            path = "/api/panes/" + pane.replace("%", "%25") + Answers.path(answer);
            body = Answers.body(answer, approvalId, text);
            done = Answers.done(answer);
        }
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                Notices.result(ctx, tag, post(ctx, path, body, done));
            } finally {
                pending.finish();
            }
        }, "em-pi-answer").start();
    }

    private static String post(Context ctx, String path, String body, String done) {
        String server = Session.server(ctx);
        if (server == null || Session.cookie(ctx) == null) return "Not paired.";
        try {
            try {
                return post(ctx, server, path, body, done);
            } catch (java.net.ConnectException | java.net.SocketTimeoutException | java.net.UnknownHostException e) {
                // The paired address did not answer: the same server by its public address.
                String fallback = Session.fallback(ctx);
                if (fallback == null) throw e;
                return post(ctx, fallback, path, body, done);
            }
        } catch (Exception e) {
            return "Could not answer: " + e.getMessage();
        }
    }

    private static String post(Context ctx, String server, String path, String body, String done) throws Exception {
        String cookie = Session.cookie(ctx, server);
        HttpURLConnection c = (HttpURLConnection) new URL(server + path).openConnection();
        try {
            c.setRequestMethod("POST");
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Content-Type", "application/json");
            c.setConnectTimeout(15_000);
            c.setReadTimeout(15_000);
            c.setDoOutput(true);
            try (OutputStream out = c.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
            int status = c.getResponseCode();
            if (status == 200) return done;
            try (InputStream err = c.getErrorStream()) {
                java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                byte[] chunk = new byte[1024];
                for (int n; err != null && (n = err.read(chunk)) > 0 && buf.size() < 8192; ) buf.write(chunk, 0, n);
                String reply = buf.toString("UTF-8");
                String why = new JSONObject(reply).optString("error");
                return why.isEmpty() ? "Could not answer (" + status + ")." : why;
            }
        } finally {
            c.disconnect();
        }
    }
}
