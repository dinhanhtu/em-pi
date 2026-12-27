package us.ninosh.empi;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The server's notification events as Android notifications. Each kind has its own channel, so the system settings
 * give per-kind control (mute "Looks idle", say) and Do Not Disturb stands in for quiet hours. A notification's tag is
 * the pane, so a question replaces the pane's earlier "finished" one, as on the web.
 */
final class Notices {
    static final String CH_SERVICE = "service";
    static final String EXTRA_PANE = "pane";
    static final String KEY_REPLY = "reply";
    private static final int ID = 1;

    private Notices() {}

    static void createChannels(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("needs", ctx.getString(R.string.ch_needs), NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel("finish", ctx.getString(R.string.ch_finish), NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel("idle", ctx.getString(R.string.ch_idle), NotificationManager.IMPORTANCE_LOW));
        nm.createNotificationChannel(new NotificationChannel("stalled", ctx.getString(R.string.ch_stalled), NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel("budget", ctx.getString(R.string.ch_budget), NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel("quota", ctx.getString(R.string.ch_quota), NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel("gate", ctx.getString(R.string.ch_gate), NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel("digest", ctx.getString(R.string.ch_digest), NotificationManager.IMPORTANCE_LOW));
        nm.createNotificationChannel(new NotificationChannel(CH_SERVICE, ctx.getString(R.string.ch_service), NotificationManager.IMPORTANCE_MIN));
    }

    static Notification ongoing(Context ctx) {
        Intent open = new Intent(ctx, NativeHomeActivity.class);
        return new Notification.Builder(ctx, CH_SERVICE)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(ctx.getString(R.string.service_title))
                .setContentIntent(PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .setOngoing(true)
                .build();
    }

    /** The channel a push kind lands in; a kind this app does not know yet is a plain "finish". */
    static String channelFor(String kind) {
        switch (kind) {
            case "needs": case "idle": case "stalled": case "digest": case "budget": case "quota": case "gate": return kind;
            default: return "finish";
        }
    }

    /** Shows one event: the JSON of a push payload ({@code title, body, paneId, tag, kind, actions}). */
    static void show(Context ctx, String json) {
        JSONObject ev;
        try {
            ev = new JSONObject(json);
        } catch (JSONException e) {
            return;
        }
        String kind = ev.optString("kind");
        if (!NotifyFilter.wants(Session.notifyPrefs(ctx), kind, System.currentTimeMillis())) return;
        String channel = channelFor(kind);
        String pane = ev.isNull("paneId") ? null : ev.optString("paneId", null);
        if (!PaneIds.valid(pane)) pane = null;
        String gate = ev.isNull("gateId") ? null : ev.optString("gateId", null);
        if (!Answers.validGateId(gate)) gate = null;
        String view = ev.optString("view");
        String tag = ev.optString("tag", "event");
        String body = ev.optString("body");

        Intent open = new Intent(ctx, NativeHomeActivity.class).putExtra(EXTRA_PANE, pane).putExtra(DashboardLink.EXTRA_VIEW, DashboardLink.validView(view) ? view : null).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder b = new Notification.Builder(ctx, channel)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(ev.optString("title", "em-pi"))
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(ctx, tag.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        JSONArray actions = ev.optJSONArray("actions");
        if ((pane != null || gate != null) && actions != null) {
            for (int i = 0; i < actions.length(); i++) {
                JSONObject spec = actions.optJSONObject(i);
                String answer = spec == null ? "" : spec.optString("action");
                // A routine question's buttons name the question, a pane's name the pane.
                if (Answers.isGate(answer) ? gate == null : pane == null || !Answers.known(answer)) continue;
                String label = Answers.label(answer, spec.optString("title"));
                Intent send = new Intent(ctx, AnswerReceiver.class).putExtra(EXTRA_PANE, pane).putExtra("answer", answer).putExtra("tag", tag)
                        .putExtra("approvalId", ev.optString("approvalId")).putExtra("gate", gate).putExtra("label", label);
                boolean reply = Answers.isReply(answer);
                // A reply box needs a PendingIntent the system can fill in with the typed text.
                int mutability = reply ? PendingIntent.FLAG_MUTABLE : PendingIntent.FLAG_IMMUTABLE;
                PendingIntent pi = PendingIntent.getBroadcast(ctx, (tag + answer).hashCode(), send, mutability | PendingIntent.FLAG_UPDATE_CURRENT);
                Notification.Action.Builder action = new Notification.Action.Builder(Icon.createWithResource(ctx, R.drawable.ic_notify), label, pi);
                if (reply) action.addRemoteInput(new RemoteInput.Builder(KEY_REPLY).setLabel(ctx.getString(R.string.reply_hint)).build());
                b.addAction(action.build());
            }
        }
        ctx.getSystemService(NotificationManager.class).notify(tag, ID, b.build());
    }

    /** Replaces a notification with a short result, such as "Answered yes." */
    static void result(Context ctx, String tag, String text) {
        Notification n = new Notification.Builder(ctx, "finish")
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(text)
                .setAutoCancel(true)
                .setTimeoutAfter(10_000)
                .build();
        ctx.getSystemService(NotificationManager.class).notify(tag, ID, n);
    }
}
