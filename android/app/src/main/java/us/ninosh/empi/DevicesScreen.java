package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.List;

/** The devices paired with the server, how this phone reaches it and its notification settings; each device can be signed out (web Devices.tsx). Pairing another device needs a QR code, so that stays on the web page. */
final class DevicesScreen extends PollingScreen {
    private static final long PERIOD_MS = 15000;

    interface Hooks {
        void back();

        /** The dashboard's Devices page: the pairing QR code lives there. */
        void openWeb();

        /** Turns this app's notifications on or off: the background connection starts or stops. */
        void setNotifications(boolean on);
    }

    private final Hooks hooks;
    private List<DevicesLogic.Device> devices;
    private DevicesLogic.Route route;
    private String raw = "";
    private TextView error;
    private LinearLayout results;
    private NotifySettings settings;
    private boolean moreOpen;

    DevicesScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        LinearLayout.LayoutParams title = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        title.leftMargin = UiKit.dp(host, 12);
        bar.addView(UiKit.text(host, "Devices", 18, p.text, true), title);
        // the dashboard link folds behind one chip, as on the Panes list
        Button more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        Button web = UiKit.button(host, p, "Pair a device", UiKit.PLAIN, v -> hooks.openWeb());
        web.setContentDescription("Open the Devices page of the dashboard");
        web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 0));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        column.addView(web, UiKit.wide(host, 10));
        // Kept across polls and relooks: only its colours change, so an open section stays open.
        if (settings == null) settings = new NotifySettings(host, p, hooks::setNotifications);
        else settings.relook(p);
        column.addView(settings.view(), UiKit.wide(host, 8));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 8));
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> {
            String list = NativeApi.get(host, "/api/devices");
            String addresses = null;
            try {
                addresses = NativeApi.get(host, "/api/public-url");
            } catch (IOException ignored) {
                // the connection card is a nicety: the list is still worth showing without it
            }
            return new String[] {list, addresses, Uri.parse(NativeApi.origin(host)).getHost()};
        }, (got, e) -> {
            if (got != null) {
                String key = got[0] + "|" + got[1] + "|" + got[2];
                if (!key.equals(raw)) {
                    try {
                        devices = DevicesLogic.parse(got[0]);
                        route = routeOf(got[1], got[2]);
                        raw = key;
                        render();
                    } catch (JSONException bad) {
                        finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                        return;
                    }
                }
            }
            finished(e);
        });
    }

    private static DevicesLogic.Route routeOf(String addresses, String host) {
        String pub = null;
        String tail = null;
        if (addresses != null) {
            JSONObject o = null;
            try {
                o = new JSONObject(addresses);
            } catch (JSONException ignored) {
                // an unreadable answer is the same as none
            }
            if (o != null) {
                pub = DevicesLogic.hostOf(o.optString("url", null));
                tail = DevicesLogic.hostOf(o.optString("tailnet", null));
            }
        }
        return DevicesLogic.route(host == null ? "" : host, pub, tail);
    }

    @Override
    protected void render() {
        results.removeAllViews();
        if (devices == null) return;
        long now = System.currentTimeMillis();
        if (route != null) results.addView(connectionCard(), UiKit.wide(host, 0));
        results.addView(UiKit.text(host, "Paired devices", 13, p.muted, true), UiKit.wide(host, 14));
        int others = DevicesLogic.others(devices);
        if (others > 1) {
            Button all = UiKit.button(host, p, "Revoke the other " + others, UiKit.PLAIN, v -> confirm(DevicesLogic.revokeOthersQuestion(others), "/api/devices"));
            results.addView(all, UiKit.wide(host, 8));
        }
        if (devices.isEmpty()) results.addView(UiKit.text(host, "No paired devices yet. This browser signed in with the access token.", 13, p.muted, false), UiKit.wide(host, 8));
        for (DevicesLogic.Device d : devices) results.addView(row(d, now), UiKit.wide(host, 8));
    }

    private View connectionCard() {
        LinearLayout card = card();
        card.addView(UiKit.text(host, "Connection: " + route.label, 14, p.text, true));
        card.addView(UiKit.text(host, route.host, 12, p.muted, false), UiKit.wide(host, 2));
        if (route.hint != null) card.addView(UiKit.text(host, route.hint, 12, p.muted, false), UiKit.wide(host, 4));
        return card;
    }

    private LinearLayout card() {
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.glow(host, p, p.blue, 0.10f, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad, pad, pad);
        return card;
    }

    private View row(DevicesLogic.Device d, long now) {
        LinearLayout card = card();
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(Gravity.CENTER_VERTICAL);
        if (d.current) card.setBackground(UiKit.glow(host, p, p.accent, 0.20f, 16));
        LinearLayout text = UiKit.column(host);
        text.addView(UiKit.text(host, d.current ? d.name + " \u00b7 this device" : d.name, 14, p.text, true));
        text.addView(UiKit.text(host, DevicesLogic.sub(d, now), 12, p.muted, false), UiKit.wide(host, 2));
        card.addView(text, new LinearLayout.LayoutParams(0, -2, 1f));
        Button revoke = UiKit.button(host, p, "Revoke", UiKit.DANGER, v -> confirm(DevicesLogic.revokeQuestion(d), "/api/devices/" + Uri.encode(d.id)));
        revoke.setContentDescription("Revoke " + d.name);
        card.addView(revoke, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        return card;
    }

    private void confirm(String question, String path) {
        new AlertDialog.Builder(host).setMessage(question)
            .setPositiveButton("Revoke", (dlg, w) -> Bg.run(host, () -> NativeApi.delete(host, path), (v, e) -> {
                error.setVisibility(e == null ? View.GONE : View.VISIBLE);
                if (e != null) error.setText(e.getMessage());
                raw = "";
                refresh();
            }))
            .setNegativeButton("Keep", null).show();
    }
}
