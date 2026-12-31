package us.ninosh.empi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.Html;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.URLUtil;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.FileInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

import org.json.JSONException;
import org.json.JSONObject;

import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

/**
 * The em-pi dashboard in a WebView. Until the app is paired it shows a pairing screen: scan the QR code the
 * dashboard makes, the link in it signs this device in (the server hands the WebView a cookie of its own), and the
 * server it came from is remembered. If the device is revoked the dashboard answers 401 and the pairing screen returns.
 */
public final class MainActivity extends Activity {
    private static final String PREFS = Session.PREFS;
    private static final String KEY_SERVER = Session.KEY_SERVER;
    private static final int REQ_NOTIFY = 2;
    private static final int REQ_FILE = 1;
    private static final int REQ_MIC = 3;

    private SharedPreferences prefs;
    private FrameLayout root;
    private WebView web;
    private int topInsetPx; // the status bar's height (the cut-out's, when taller), which the page pads its header by
    private int insetBottomPx; // what the window insets report below the page: the navigation bar, and the keyboard when the ROM says so
    private int keyboardPx; // how far the keyboard covers the window, read off the visible frame
    private Speech speech;
    private Recorder recorder;
    private AppBridge bridge;
    private View pairScreen;
    private TextView exit; // the way back to the native screens, over the page's bottom-left corner
    private String active; // the server's fallback address while the paired one cannot be reached; null otherwise
    private String pendingOrigin; // the server being paired with, until the dashboard has signed this device in
    private ValueCallback<Uri[]> fileCallback;
    private Intent[] picks; // the pickers to try for the pending file request, in order
    private int pickAt;
    private Uri shot; // where the camera is writing the photo for the pending request, when it was asked
    private PermissionRequest pendingMic; // a page's mic request held while the OS asks for RECORD_AUDIO
    private volatile Shared shared; // what another app last shared to us, until the dashboard has taken it

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        // The status bar stays (clock, network, battery) and the window runs under it, so the page's header paints behind
        // it instead of leaving a strip of another colour. The page pads its own header by the bar's height (`--safe-top`,
        // set below) so no text sits under the bar's icons. The sides and bottom stay clear of the navigation bar and keyboard.
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                insetBottomPx = bars.bottom;
                v.setPadding(bars.left, 0, bars.right, Math.max(insetBottomPx, keyboardPx));
                setTopInset(bars.top);
            } else {
                insetBottomPx = insets.getSystemWindowInsetBottom();
                v.setPadding(insets.getSystemWindowInsetLeft(), 0, insets.getSystemWindowInsetRight(), Math.max(insetBottomPx, keyboardPx));
                setTopInset(insets.getSystemWindowInsetTop());
            }
            return insets;
        });
        // Some ROMs never put the keyboard in the window insets, so the page stayed under it; the visible frame always shrinks.
        root.getViewTreeObserver().addOnGlobalLayoutListener(this::fitKeyboard);
        setContentView(root);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBackOrFinish);
        }

        String server = prefs.getString(KEY_SERVER, null);
        if (server != null) {
            Intent launch = getIntent();
            withReachableServer(server, at -> {
                if (Shared.isShare(launch)) receiveShare(at, launch);
                else showDashboard(at, launch.getStringExtra(Notices.EXTRA_PANE), launch.getStringExtra(DashboardLink.EXTRA_VIEW));
            });
            startNotifications();
        } else showPairScreen(null);
        if (!offerHelper(getIntent())) MessageListener.offerOnce(this);
    }

    private void fitKeyboard() {
        Rect frame = new Rect();
        root.getWindowVisibleDisplayFrame(frame);
        int[] at = new int[2];
        root.getLocationOnScreen(at);
        int covered = at[1] + root.getHeight() - frame.bottom;
        // A navigation bar is a few per cent of the screen; anything taller is the keyboard.
        int px = covered > root.getHeight() / 5 ? covered : 0;
        if (px == keyboardPx) return;
        keyboardPx = px;
        root.setPadding(root.getPaddingLeft(), 0, root.getPaddingRight(), Math.max(insetBottomPx, keyboardPx));
        syncExit();
    }

    /** Tells the page how tall the status bar is; it resets on every full page load, so onPageFinished repeats it. */
    private void setTopInset(int px) {
        topInsetPx = px;
        applyTopInset();
    }

    private void applyTopInset() {
        if (web == null) return;
        float css = topInsetPx / getResources().getDisplayMetrics().density;
        web.evaluateJavascript("document.documentElement.style.setProperty('--safe-top','" + css + "px')", null);
    }

    /** A {@code wording-helper://} link (the QR code from the Wording repo): offer to use that Reply helper. False when the intent is something else. */
    private boolean offerHelper(Intent intent) {
        Uri data = intent.getData();
        if (data == null || !WordingHelper.SCHEME.equals(data.getScheme())) return false;
        WordingHelper helper = WordingHelper.parse(data.toString());
        if (helper == null) Toast.makeText(this, R.string.wording_bad_link, Toast.LENGTH_LONG).show();
        else helper.confirm(this, prefs, () -> {
            if (web != null) web.reload();
            MessageListener.offerAccess(this);
        });
        return true;
    }

    /** Another app shared pictures or text: copy them off the main thread, then open the dashboard's "send to which pane" page. */
    private void receiveShare(String server, Intent intent) {
        webView().setVisibility(View.VISIBLE);
        Shared old = shared;
        new Thread(() -> {
            Shared taken = Shared.take(this, intent, old);
            runOnUiThread(() -> {
                if (taken.isEmpty()) {
                    Toast.makeText(this, R.string.share_nothing, Toast.LENGTH_LONG).show();
                    showDashboard(server, null, null);
                    return;
                }
                if (taken.skipped() > 0) Toast.makeText(this, getString(R.string.share_skipped, taken.skipped()), Toast.LENGTH_LONG).show();
                shared = taken;
                web.loadUrl(server + "/?share=1");
            });
        }).start();
    }

    /** A tap on a notification brings the app to the front: show that pane. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (offerHelper(intent)) return;
        String server = prefs.getString(KEY_SERVER, null);
        if (server == null) return;
        withReachableServer(server, at -> {
            if (Shared.isShare(intent)) receiveShare(at, intent);
            else showDashboard(at, intent.getStringExtra(Notices.EXTRA_PANE), intent.getStringExtra(DashboardLink.EXTRA_VIEW));
        });
    }

    /**
     * Opens the dashboard at the nearest address of the server that answers: its tailnet one (a phone on the PC's
     * network reaches it directly), else the paired one, else its public one (a phone away from home). While only one
     * address is known it opens at once and, in the background, learns the others for next time.
     */
    private void withReachableServer(String server, Consumer<String> open) {
        List<String> order = Session.addresses(this);
        if (order.size() < 2) {
            active = null;
            open.accept(server);
            new Thread(() -> Fallback.learn(this, server), "em-pi-fallback").start();
            return;
        }
        new Thread(() -> {
            String at = Fallback.choose(order, server, Fallback::reachable);
            runOnUiThread(() -> {
                active = at.equals(server) ? null : at;
                if (active != null) Session.mirrorCookie(this);
                open.accept(at);
            });
        }, "em-pi-reach").start();
    }

    /** Starts the background connection that shows notifications (asking for the permission first on Android 13+). */
    private void startNotifications() {
        if (!Session.wanted(this)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        }
        EventService.start(this);
    }

    // ---- pairing screen -------------------------------------------------------------------------------------

    private void showPairScreen(String problem) {
        if (web != null) web.setVisibility(View.GONE);
        syncExit();
        if (pairScreen == null) {
            pairScreen = LayoutInflater.from(this).inflate(R.layout.pair, root, false);
            ((TextView) pairScreen.findViewById(R.id.help)).setText(Html.fromHtml(getString(R.string.pair_help), Html.FROM_HTML_MODE_COMPACT));
            pairScreen.findViewById(R.id.scan).setOnClickListener(v -> scan());
            pairScreen.findViewById(R.id.pair).setOnClickListener(v -> {
                EditText link = pairScreen.findViewById(R.id.link);
                handleLink(link.getText().toString());
            });
            pairScreen.findViewById(R.id.access).setOnClickListener(v -> {
                EditText link = pairScreen.findViewById(R.id.link);
                signInWithAccess(link.getText().toString());
            });
            root.addView(pairScreen, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        pairScreen.setVisibility(View.VISIBLE);
        ((TextView) pairScreen.findViewById(R.id.status)).setText(problem == null ? "" : problem);
    }

    private void scan() {
        GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build();
        GmsBarcodeScanning.getClient(this, options)
                .startScan()
                .addOnSuccessListener(barcode -> handleLink(barcode.getRawValue()))
                .addOnFailureListener(e -> {
                    // Closing the scanner counts as a failure too; say nothing then.
                    String why = e.getMessage();
                    if (why != null && !why.toLowerCase(Locale.ROOT).contains("cancel")) showPairScreen(getString(R.string.scan_failed, why));
                });
    }

    private void handleLink(String raw) {
        PairLink link = PairLink.parse(raw);
        if (link == null) {
            showPairScreen(getString(R.string.bad_link));
            return;
        }
        pendingOrigin = link.origin;
        pairScreen.setVisibility(View.GONE);
        webView().setVisibility(View.VISIBLE);
        web.loadUrl(link.withName(Build.MANUFACTURER + " " + Build.MODEL));
    }

    /** No second device to scan from: Cloudflare Access asks for the owner's email PIN, then the server signs this phone in. */
    private void signInWithAccess(String raw) {
        // An empty box means this owner's own server: the one the sign-in exists for, when nothing was ever paired.
        String typed = raw.trim().isEmpty() ? getString(R.string.default_server) : raw;
        AccessLink link = AccessLink.parse(typed);
        if (link == null) {
            showPairScreen(getString(R.string.bad_address));
            return;
        }
        pendingOrigin = link.origin;
        pairScreen.setVisibility(View.GONE);
        webView().setVisibility(View.VISIBLE);
        web.loadUrl(link.url(Build.MANUFACTURER + " " + Build.MODEL));
    }

    // ---- dashboard ------------------------------------------------------------------------------------------

    private void showDashboard(String server, String pane, String view) {
        webView().setVisibility(View.VISIBLE);
        syncExit();
        web.loadUrl(DashboardLink.of(server, pane, view));
    }

    /** The WebView; every page it loads next gets the app bridge only if it is of the paired server's origin. */
    @SuppressLint("SetJavaScriptEnabled") // the app is only a shell for the paired server: navigation is host-checked below
    private WebView webView() {
        if (web != null) {
            bridge.bind(web, server());
            return web;
        }
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // the dashboard keeps its choices in localStorage
        settings.setMediaPlaybackRequiresUserGesture(false); // the host's voice is an audio clip, which a read-aloud alert starts without a tap
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chooser());
        web.setDownloadListener((url, agent, disposition, mime, length) -> download(url, agent, disposition, mime));
        speech = new Speech(this, event -> bridge.push(event));
        recorder = new Recorder(this, () -> runOnUiThread(() ->
                requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, REQ_MIC)));
        bridge = new AppBridge(new Pages(), speech, recorder);
        bridge.bind(web, server());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        addExit();
        return web;
    }

    /**
     * A small translucent pill that leaves the dashboard for the native screens. It sits in the bottom-left corner, which the
     * dashboard leaves to its quota strip, and goes while the keyboard is up so it never rides over the message box.
     */
    private void addExit() {
        exit = UiKit.text(this, getString(R.string.exit_to_native), 12, 0xFFFFFFFF, true);
        exit.setBackground(UiKit.shape(this, 0x99101418, 0x33FFFFFF, 0.3f, 999));
        exit.setPadding(UiKit.dp(this, 10), UiKit.dp(this, 5), UiKit.dp(this, 10), UiKit.dp(this, 5));
        exit.setVisibility(View.GONE);
        exit.setOnClickListener(v -> {
            ClassicApp.set(this, false);
            startActivity(new Intent(this, NativeHomeActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            finish();
        });
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.START);
        at.setMargins(UiKit.dp(this, 8), 0, 0, UiKit.dp(this, 8));
        root.addView(exit, at);
    }

    /** Shown only for a paired device with the dashboard in front: the pairing screen has no native screens to go back to. */
    private void syncExit() {
        if (exit == null) return;
        boolean show = Session.server(this) != null && web != null && web.getVisibility() == View.VISIBLE && keyboardPx == 0;
        exit.setVisibility(show ? View.VISIBLE : View.GONE);
    }

    /** The server this app is paired with, or is being paired with. */
    private String server() {
        if (pendingOrigin != null) return pendingOrigin;
        return active != null ? active : prefs.getString(KEY_SERVER, null);
    }

    private static String originOf(Uri uri) {
        return uri.getScheme() + "://" + uri.getAuthority();
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // A subframe is a panel inside our own page - the Pi panel frames the Pi's own origin - not the app
            // leaving it. Sending it to the browser would leave a blank frame in a page that stays ours.
            if (!request.isForMainFrame()) return false;
            if (originOf(request.getUrl()).equals(server())) return false;
            // Signing in through Access passes through its own page (the email PIN), which must stay in this WebView
            // for the cookie it sets to come back to the server's sign-in.
            if (pendingOrigin != null && "https".equals(request.getUrl().getScheme()) && AccessLink.isAccessHost(request.getUrl().getHost())) return false;
            // The page is only ours on the paired server: everything else opens in the browser.
            startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            return true;
        }

        /** The pictures another app shared, served to the dashboard from the app's cache (only to a page on the paired server). */
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            Shared now = shared;
            int n = SharedJson.index(uri.getPath());
            if (n < 0 || now == null || !originOf(uri).equals(server())) return null;
            java.io.File file = now.file(n);
            try {
                if (file == null) throw new IOException("gone");
                return new WebResourceResponse(now.type(n), null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new FileInputStream(file));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new java.io.ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            applyTopInset();
            syncExit(); // pairing may have just stored the server
            Uri uri = Uri.parse(url);
            // Paired: the dashboard redirected to its home page and the WebView holds the device's cookie.
            if (pendingOrigin != null && "/".equals(uri.getPath()) && originOf(uri).equals(pendingOrigin)
                    && String.valueOf(CookieManager.getInstance().getCookie(pendingOrigin)).contains("dash_token=")) {
                prefs.edit().putString(KEY_SERVER, pendingOrigin).remove(Session.KEY_FALLBACK).remove(Session.KEY_NEAR).apply(); // a new server has its own other addresses
                pendingOrigin = null;
                CookieManager.getInstance().flush();
                startNotifications();
            }
            // The assistant runs only in the paired dashboard, never in a page the app was merely sent to.
            WordingHelper helper = WordingHelper.saved(prefs);
            if (helper != null && pendingOrigin == null && originOf(uri).equals(server())) helper.inject(MainActivity.this, view);
        }

        /** The address in use stopped answering while the dashboard was open: carry on at the next one (near, paired, public). */
        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            String url = request.getUrl().toString();
            String current = server();
            if (!request.isForMainFrame() || pendingOrigin != null || current == null || !originOf(request.getUrl()).equals(current)) return;
            String next = Fallback.next(Session.addresses(MainActivity.this), current);
            if (next == null) return;
            active = next.equals(prefs.getString(KEY_SERVER, null)) ? null : next;
            Session.mirrorCookie(MainActivity.this);
            bridge.bind(view, next);
            view.loadUrl(next + url.substring(current.length()));
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (!request.isForMainFrame()) return;
            int status = response.getStatusCode();
            String path = request.getUrl().getPath();
            if (("/pair".equals(path) || "/access-login".equals(path)) && status >= 400) {
                pendingOrigin = null;
                showPairScreen(getString(R.string.pair_failed));
            } else if (status == 401 && pendingOrigin == null) {
                // The dashboard no longer knows this device: it was revoked.
                prefs.edit().remove(KEY_SERVER).remove(Session.KEY_FALLBACK).remove(Session.KEY_NEAR).apply();
                active = null;
                CookieManager.getInstance().removeAllCookies(null);
                EventService.stop(MainActivity.this);
                showPairScreen(getString(R.string.signed_out));
            }
        }
    }

    /**
     * Saves a file the dashboard offers (a session exported as Markdown) to the Downloads folder. The WebView cannot
     * save by itself, so the system's download manager fetches it with the device's cookie: only from the paired server.
     */
    private void download(String url, String agent, String disposition, String mime) {
        String origin = Origins.of(url);
        if (origin == null || !origin.equals(server())) {
            Toast.makeText(this, R.string.download_refused, Toast.LENGTH_LONG).show();
            return;
        }
        String name = URLUtil.guessFileName(url, disposition, mime);
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
                    .addRequestHeader("Cookie", String.valueOf(CookieManager.getInstance().getCookie(url)))
                    .addRequestHeader("User-Agent", agent)
                    .setTitle(name)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            if (mime != null && !mime.isEmpty()) request.setMimeType(mime);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(request);
            Toast.makeText(this, getString(R.string.download_started, name), Toast.LENGTH_SHORT).show();
        } catch (RuntimeException e) {
            Toast.makeText(this, getString(R.string.download_failed, String.valueOf(e.getMessage())), Toast.LENGTH_LONG).show();
        }
    }

    /** What the page can ask of the app (see AppBridge): the notifications switch and what was shared to the app, which a WebView does not offer through the web. */
    private final class Pages implements AppBridge.Host {
        @Override
        public String server() {
            return MainActivity.this.server();
        }

        public boolean notificationsOn() {
            return Session.notificationsOn(MainActivity.this);
        }

        public void setNotifications(boolean on) {
            prefs.edit().putBoolean(Session.KEY_NOTIFY, on).apply();
            runOnUiThread(() -> {
                if (on) startNotifications();
                else EventService.stop(MainActivity.this);
            });
        }

        public void setLightStatusBar(boolean light) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.view.WindowInsetsController c = getWindow().getInsetsController();
                    if (c != null) c.setSystemBarsAppearance(light ? android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS : 0, android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
                } else if (Build.VERSION.SDK_INT >= 23) {
                    View d = getWindow().getDecorView();
                    int flags = d.getSystemUiVisibility();
                    d.setSystemUiVisibility(light ? flags | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : flags & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                }
            });
        }

        public String notifyPrefs() {
            String saved = Session.notifyPrefs(MainActivity.this);
            return saved == null ? "" : saved;
        }

        public void setNotifyPrefs(String json) {
            try {
                new JSONObject(json); // only an object the filter can read is kept
            } catch (JSONException | NullPointerException e) {
                return;
            }
            if (json.length() <= 2000) prefs.edit().putString(Session.KEY_NOTIFY_PREFS, json).apply();
        }

        /** The pictures and text another app shared, as JSON, or "" when there are none (see SharedJson). */
        public String sharedPending() {
            Shared now = shared;
            return now == null || now.isEmpty() ? "" : now.json();
        }

        public void clearShared() {
            Shared now = shared;
            shared = null;
            if (now != null) now.clear();
        }
    }

    /**
     * Lets the dashboard's picture button open the phone's file picker. The page's own request is tried first, then the
     * system document picker, which every phone has. A picker that closes OK without handing back a file (some phones'
     * galleries do) moves on to the next one; when none works the button says what came back instead of doing nothing.
     */
    private final class Chooser extends WebChromeClient {
        /**
         * The composer's mic button needs getUserMedia, which a WebView denies unless the app grants it. Allow it only
         * for the paired dashboard and only for audio; the OS RECORD_AUDIO permission is asked for first if missing.
         */
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean wantsMic = false;
            for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) wantsMic = true;
            if (!wantsMic || !originOf(request.getOrigin()).equals(server())) {
                request.deny();
                return;
            }
            grantMic(request);
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent[] pickers = {
                    params.createIntent(),
                    new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true),
            };
            // The page's capture hint (its Take a photo button): the camera first, the pickers when no camera app answers.
            shot = params.isCaptureEnabled() ? CameraShots.create(MainActivity.this) : null;
            if (shot == null) {
                picks = pickers;
            } else {
                Intent camera = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
                        .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, shot)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                camera.setClipData(android.content.ClipData.newRawUri("", shot)); // the clip is what carries the grant to the camera app
                picks = new Intent[] {camera, pickers[0], pickers[1]};
            }
            if (launchPick(0)) return true;
            fileCallback = null;
            Toast.makeText(MainActivity.this, R.string.no_picker, Toast.LENGTH_LONG).show();
            return false;
        }
    }

    /** Grants the page's mic request, asking the user for RECORD_AUDIO first when the app does not hold it yet. */
    private void grantMic(PermissionRequest request) {
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            return;
        }
        if (pendingMic != null) pendingMic.deny();
        pendingMic = request;
        requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, REQ_MIC);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != REQ_MIC) return;
        PermissionRequest request = pendingMic;
        pendingMic = null;
        boolean granted = results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (request != null) {
            if (granted) request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else request.deny();
        }
        // After "Don't allow" Android stops showing the prompt, so the only way left is the app's own settings page.
        if (!granted && !shouldShowRequestPermissionRationale(android.Manifest.permission.RECORD_AUDIO)) {
            Toast.makeText(this, R.string.mic_settings, Toast.LENGTH_LONG).show();
            startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        }
    }

    /** Opens the first picker from {@code from} on that this phone can start; false when none can. */
    private boolean launchPick(int from) {
        for (int i = from; i < picks.length; i++) {
            try {
                startActivityForResult(picks[i], REQ_FILE);
                pickAt = i;
                return true;
            } catch (RuntimeException e) {
                // No app handles this request: try the next. A camera that cannot start says why, or the gallery that follows looks like a bug.
                if (i == 0 && shot != null) Toast.makeText(this, getString(R.string.camera_failed, e.getClass().getSimpleName() + ": " + e.getMessage()), Toast.LENGTH_LONG).show();
            }
        }
        return false;
    }

    /** The files a picker returned: its clip, its single result, or the stream some pickers answer with. */
    @SuppressWarnings("deprecation") // the typed getParcelableExtra needs API 33
    private static Uri[] urisOf(Intent data) {
        if (data == null) return new Uri[0];
        java.util.ArrayList<Uri> out = new java.util.ArrayList<>();
        android.content.ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) if (clip.getItemAt(i).getUri() != null) out.add(clip.getItemAt(i).getUri());
        if (out.isEmpty() && data.getData() != null) out.add(data.getData());
        if (out.isEmpty() && data.getParcelableExtra(Intent.EXTRA_STREAM) instanceof Uri) out.add((Uri) data.getParcelableExtra(Intent.EXTRA_STREAM));
        return out.toArray(new Uri[0]);
    }

    @Override
    @SuppressWarnings("deprecation") // the file picker result; the Activity result API needs AppCompat
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE) return;
        if (fileCallback == null) {
            // The app was restarted while the picker was open (the phone reclaimed it): the page that asked is gone.
            Toast.makeText(this, R.string.picker_lost, Toast.LENGTH_LONG).show();
            return;
        }
        // The camera answers with no data: the photo is the file it was told to write.
        boolean fromCamera = shot != null && pickAt == 0;
        Uri[] picked = resultCode != RESULT_OK ? null : fromCamera ? (CameraShots.taken(this, shot) ? new Uri[] {shot} : new Uri[0]) : urisOf(data);
        if (resultCode == RESULT_OK && picked.length == 0) {
            // OK but nothing in it: try the next picker; after the last, say what came back so a report can name it.
            if (picks != null && launchPick(pickAt + 1)) return;
            String what = String.valueOf(data);
            Toast.makeText(this, getString(R.string.picker_empty, what.length() > 160 ? what.substring(0, 160) : what), Toast.LENGTH_LONG).show();
        }
        fileCallback.onReceiveValue(picked);
        fileCallback = null;
    }

    // ---- lifecycle ------------------------------------------------------------------------------------------

    @Override
    protected void onPause() {
        CookieManager.getInstance().flush(); // keep the device's cookie through a restart
        super.onPause();
    }

    // Before API 33 the system calls this; from 33 the registered callback above handles back.
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation") // API 33+ goes through the registered callback instead
    public void onBackPressed() {
        goBackOrFinish();
    }

    private void goBackOrFinish() {
        if (pendingOrigin != null) { // a sign-in that is not finished: back to the choices, not out of the app
            pendingOrigin = null;
            showPairScreen(null);
            return;
        }
        if (web != null && web.getVisibility() == View.VISIBLE && web.canGoBack()) web.goBack();
        else finish();
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) bridge.shutdown();
        if (speech != null) speech.shutdown();
        if (recorder != null) recorder.release();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
