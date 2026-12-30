package us.ninosh.empi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;

/**
 * A diagram page archify wrote, running as its own document (web PagePreview.tsx). Scripts run, but the page has no bridge
 * into the app, no file or content access, no network and no storage, so it cannot reach the token or the API. Full screen
 * moves the same view into a dialog, so the diagram keeps its place and zoom.
 */
final class GitPagePreview {
    /** The inline height, as a share of the screen: the page around it stays reachable to scroll past. */
    private static final float INLINE_SHARE = 0.65f;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final WebView web;
    private final LinearLayout inline;
    private Dialog full;

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    GitPagePreview(Activity host, Palette p, String name, String html) {
        this.host = host;
        this.p = p;
        web = new WebView(host);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setDomStorageEnabled(false);
        web.getSettings().setSupportZoom(true);
        web.getSettings().setBuiltInZoomControls(true);
        web.getSettings().setDisplayZoomControls(false);
        web.setContentDescription(name);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return true; // a diagram never navigates away from itself
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                // a page that runs the renderer out of memory must not take the app with it
                release();
                inline.addView(UiKit.text(host, "This page stopped. Open the file again.", 14, p.muted, false));
                return true;
            }
        });
        web.setOnTouchListener(GitPagePreview::claimPan); // never consumes the touch, so there is no click to perform
        web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        view = UiKit.column(host);
        view.addView(UiKit.bar(host, UiKit.button(host, p, "Full screen", UiKit.PLAIN, v -> fullScreen())), UiKit.wide(host, 0));
        inline = UiKit.column(host);
        view.addView(inline, UiKit.wide(host, 6));
        dock();
    }

    /** A drag on a diagram that can pan or a pinch pans or zooms it instead of scrolling the screen under it. */
    private static boolean claimPan(android.view.View v, MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_UP || e.getActionMasked() == MotionEvent.ACTION_CANCEL) return false;
        boolean pans = e.getPointerCount() > 1 || v.canScrollHorizontally(1) || v.canScrollHorizontally(-1)
                || v.canScrollVertically(1) || v.canScrollVertically(-1);
        if (pans && v.getParent() != null) v.getParent().requestDisallowInterceptTouchEvent(true);
        return false;
    }

    private void dock() {
        detach();
        int height = (int) (host.getResources().getDisplayMetrics().heightPixels * INLINE_SHARE);
        inline.addView(web, new LinearLayout.LayoutParams(-1, height));
    }

    /** The page is left: its scripts stop and the view is freed. */
    void release() {
        if (full != null) full.dismiss();
        detach();
        web.destroy();
    }

    private void detach() {
        if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web);
    }

    private void fullScreen() {
        Dialog d = new Dialog(host, android.R.style.Theme_Material_NoActionBar);
        LinearLayout box = UiKit.column(host);
        box.setBackgroundColor(p.bg);
        box.addView(UiKit.bar(host, UiKit.button(host, p, "Close", UiKit.PRIMARY, v -> d.dismiss())), UiKit.wide(host, 4));
        detach();
        box.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));
        d.setContentView(box);
        // back in the page, with whatever zoom the dialog left it at
        d.setOnDismissListener(x -> {
            box.removeView(web);
            dock();
        });
        full = d;
        d.show();
    }
}
