package us.ninosh.empi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

/** The hidden page KaTeX and Mermaid draw in (assets/diagram): the bundled files only, no network, no file access. */
final class DiagramWeb {
    private DiagramWeb() {}

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface", "JavascriptInterface"})
    static WebView create(Activity host, Object bridge, Runnable loaded) {
        WebViewAssetLoader assets = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(host)).build();
        WebView web = new WebView(host);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setTextZoom(100);
        web.getSettings().setSupportZoom(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setBackgroundColor(0);
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        web.setTranslationX(-100000); // laid out and drawn, but never seen
        web.addJavascriptInterface(bridge, "Bridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return assets.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                loaded.run();
            }
        });
        ((ViewGroup) host.findViewById(android.R.id.content)).addView(web, new FrameLayout.LayoutParams(1, 1));
        web.loadUrl("https://appassets.androidplatform.net/assets/diagram/page.html");
        return web;
    }
}
