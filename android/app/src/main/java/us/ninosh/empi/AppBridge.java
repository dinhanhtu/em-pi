package us.ninosh.empi;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

import androidx.annotation.NonNull;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * What the dashboard page may ask of the app: notifications, what was shared, the phone's voice and its microphone. It is a
 * message listener the WebView injects as {@code EmPiApp} only into pages of the paired server's origin, never an object
 * every frame can call: a sandboxed preview of an agent's HTML (a frame with an opaque origin) has no such object, and a
 * request that still arrives is checked against the paired server again ({@link AppMessage#allowed}). The page side is
 * web/src/appBridge.ts.
 */
final class AppBridge implements WebViewCompat.WebMessageListener {
    static final String NAME = "EmPiApp";

    /** The app's own state, which the page may read and change. */
    interface Host {
        boolean notificationsOn();
        void setNotifications(boolean on);
        String notifyPrefs();
        void setNotifyPrefs(String json);
        String sharedPending();
        void clearShared();
        /** Dark status bar icons for a light page, light icons for a dark one. */
        void setLightStatusBar(boolean light);
        /** The paired server's origin, or null. */
        String server();
    }

    private final Host host;
    private final Speech speech;
    private final Recorder recorder;
    private final Handler main = new Handler(Looper.getMainLooper());
    // One thread each keeps a rate ahead of its speak and a recording's start ahead of its stop; the engine wait and the
    // recorder are slow and must not hold up the quick requests.
    private final ExecutorService quick = Executors.newSingleThreadExecutor();
    private final ExecutorService slow = Executors.newSingleThreadExecutor();
    private volatile JavaScriptReplyProxy page;
    // The look lives in the app's preferences, which the Host (about the paired server) does not reach; the asking WebView's context does.
    private volatile Context context;
    private String bound;

    AppBridge(Host host, Speech speech, Recorder recorder) {
        this.host = host;
        this.speech = speech;
        this.recorder = recorder;
    }

    /**
     * Offers the bridge to pages of `origin` (null: to none). Takes effect for the next page load, so call it before
     * loading. Without WebMessageListener support the page simply has no app features.
     */
    void bind(WebView web, String origin) {
        if (origin == null ? bound == null : origin.equals(bound)) return;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        if (bound != null) WebViewCompat.removeWebMessageListener(web, NAME);
        bound = null;
        page = null;
        if (origin == null) return;
        try {
            WebViewCompat.addWebMessageListener(web, NAME, Collections.singleton(origin), this);
            bound = origin;
        } catch (IllegalArgumentException e) {
            // an origin the WebView cannot express as a rule gets no bridge
        }
    }

    /** Tells the page something (the end of a spoken sentence); dropped when no page has asked for anything yet. */
    void push(String json) {
        JavaScriptReplyProxy to = page;
        if (to == null) return;
        main.post(() -> {
            try {
                to.postMessage(json);
            } catch (RuntimeException e) {
                // the page that asked has been replaced
            }
        });
    }

    @Override
    public void onPostMessage(@NonNull WebView view, @NonNull WebMessageCompat message, @NonNull Uri sourceOrigin,
                              boolean isMainFrame, @NonNull JavaScriptReplyProxy reply) {
        String origin = sourceOrigin.getScheme() + "://" + sourceOrigin.getAuthority();
        if (!AppMessage.allowed(origin, host.server(), isMainFrame)) return;
        AppMessage request = AppMessage.parse(message.getData());
        if (request == null) return;
        page = reply;
        context = view.getContext().getApplicationContext();
        (slow(request.op) ? slow : quick).execute(() -> answer(request, reply));
    }

    private static boolean slow(String op) {
        return op.startsWith("rec.") || op.equals("speech.state") || op.equals("speech.voices");
    }

    private void answer(AppMessage request, JavaScriptReplyProxy reply) {
        String out = null;
        try {
            Object value = run(request.op, request.args);
            if (request.id != null) out = request.ok(value);
        } catch (RuntimeException e) {
            if (request.id != null) out = request.fail(e instanceof IllegalArgumentException ? e.getMessage() : e.getClass().getSimpleName());
        }
        if (out == null) return;
        String text = out;
        main.post(() -> {
            try {
                reply.postMessage(text);
            } catch (RuntimeException e) {
                // the page that asked has been replaced
            }
        });
    }

    /** {@code {look: 0|1|2}}: the look the native screens use, so the page can follow it. */
    private JSONObject lookValue() {
        try {
            return new JSONObject().put("look", Look.get(context));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private JSONObject setLook(JSONObject args) {
        int look = args == null ? -1 : args.optInt("look", -1);
        if (!Look.valid(look)) throw new IllegalArgumentException("Unknown look.");
        Look.set(context, look);
        return lookValue();
    }

    private static String modeName(int mode) {
        if (mode == Look.MODE_LIGHT) return "light";
        if (mode == Look.MODE_DARK) return "dark";
        return "auto";
    }

    private static int parseMode(String mode) {
        if ("light".equals(mode)) return Look.MODE_LIGHT;
        if ("dark".equals(mode)) return Look.MODE_DARK;
        if ("auto".equals(mode) || "system".equals(mode)) return Look.MODE_SYSTEM;
        return -1;
    }

    /** {@code {theme, mode, look, weatherSlot}}: the active native theme spec and live weather slot for the web page. */
    private JSONObject paletteValue() {
        try {
            return new JSONObject()
                    .put("theme", Look.theme(context))
                    .put("mode", modeName(Look.mode(context)))
                    .put("look", Look.get(context))
                    .put("weatherSlot", WeatherTheme.slot(context));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private JSONObject setPalette(JSONObject args) {
        if (args == null) return paletteValue();
        if (args.has("theme") && !args.isNull("theme")) {
            int theme = args.optInt("theme", -1);
            if (!Look.validTheme(theme)) throw new IllegalArgumentException("Unknown theme.");
            Look.setTheme(context, theme);
        }
        if (args.has("mode") && !args.isNull("mode")) {
            int mode = parseMode(args.optString("mode", ""));
            if (!Look.validMode(mode)) throw new IllegalArgumentException("Unknown mode.");
            Look.setMode(context, mode);
        }
        if (args.has("look") && !args.isNull("look")) {
            int look = args.optInt("look", -1);
            if (!Look.valid(look)) throw new IllegalArgumentException("Unknown look.");
            Look.set(context, look);
        }
        return paletteValue();
    }

    private Object run(String op, JSONArray a) {
        switch (op) {
            case "look": return lookValue();
            case "setLook": return setLook(a.optJSONObject(0));
            case "palette": return paletteValue();
            case "setPalette": return setPalette(a.optJSONObject(0));
            case "notify.get": return host.notificationsOn();
            case "notify.set": host.setNotifications(a.optBoolean(0)); return null;
            case "prefs.get": return host.notifyPrefs();
            case "prefs.set": host.setNotifyPrefs(a.optString(0, "")); return null;
            case "shared.pending": return host.sharedPending();
            case "shared.clear": host.clearShared(); return null;
            case "bar.light": host.setLightStatusBar(a.optBoolean(0)); return null;
            case "speech.state": return speech.awaitState();
            case "speech.voices": return speech.voices(a.optString(0, ""));
            case "speech.speak": speech.speak(a.optString(0, ""), a.optString(1, ""), a.optBoolean(2), a.optString(3, ""), a.optString(4, "")); return null;
            case "speech.rate": speech.setRate((float) a.optDouble(0, 1)); return null;
            case "speech.stop": speech.stop(); return null;
            case "rec.start": return recorder.start();
            case "rec.stop": return recorder.stop();
            default: throw new IllegalArgumentException("Unknown request.");
        }
    }

    void shutdown() {
        quick.shutdownNow();
        slow.shutdownNow();
    }
}
