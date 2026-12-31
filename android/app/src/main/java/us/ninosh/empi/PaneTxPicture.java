package us.ninosh.empi;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Outline;
import android.util.LruCache;
import android.view.Gravity;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The pictures a session holds: fetched from the dashboard, shrunk while decoding, kept for the next time, and opened full size on a tap (web Bubbles.tsx Pictures, PaneImages.tsx). */
final class PaneTxPicture {
    interface Done {
        /** Null when the picture could not be read. */
        void bitmap(Bitmap bitmap);
    }

    private static final int FULL_EDGE = 2048;
    private static final LruCache<String, Bitmap> CACHE = new LruCache<String, Bitmap>(12 * 1024 * 1024) {
        @Override
        protected int sizeOf(String key, Bitmap value) {
            return value.getByteCount();
        }
    };

    private PaneTxPicture() {}

    /** `url` shrunk so its longer side is about `edge` pixels at most, on the main thread; a cached one answers at once. */
    static void load(Activity host, String url, int edge, Done done) {
        String key = url + "@" + edge;
        Bitmap hit = CACHE.get(key);
        if (hit != null) {
            done.bitmap(hit);
            return;
        }
        Bg.run(host, () -> decode(NativeApi.getBytes(host, url), edge), (bmp, e) -> {
            if (bmp != null) CACHE.put(key, bmp);
            done.bitmap(bmp);
        });
    }

    private static Bitmap decode(byte[] bytes, int edge) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
        int longer = Math.max(o.outWidth, o.outHeight);
        int sample = 1;
        while (longer / (sample * 2) >= edge) sample *= 2;
        o.inJustDecodeBounds = false;
        o.inSampleSize = sample;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
    }

    static int screenWidth(Activity host) {
        return host.getResources().getDisplayMetrics().widthPixels;
    }

    /** A picture inside a message: as wide as the message allows, at most 280 dp tall, rounded. `failed` (may be null) runs when it cannot be read. */
    static ImageView inline(Activity host, Palette p, String url, Runnable failed) {
        ImageView v = new ImageView(host);
        v.setAdjustViewBounds(true);
        v.setMaxHeight(UiKit.dp(host, 280));
        v.setMinimumHeight(UiKit.dp(host, 64));
        v.setScaleType(ImageView.ScaleType.FIT_START);
        v.setBackground(UiKit.shape(host, Palette.mix(p.accentText, p.surface, 0.10f), 0, 0, 8));
        v.setContentDescription("Open image full size");
        rounded(host, v);
        v.setOnClickListener(x -> open(host, p, url));
        load(host, url, screenWidth(host), bmp -> {
            if (bmp == null) {
                if (failed != null) failed.run();
                return;
            }
            v.setMinimumHeight(0);
            v.setImageBitmap(bmp);
        });
        return v;
    }

    static void rounded(Activity host, View v) {
        float r = UiKit.dp(host, 8);
        v.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View view, Outline out) {
                out.setRoundRect(0, 0, view.getWidth(), view.getHeight(), r);
            }
        });
        v.setClipToOutline(true);
    }

    /** The picture on the whole screen, black behind it, with pinch-to-zoom and −/100%/+ controls. */
    static void open(Activity host, Palette p, String url) {
        Dialog d = new Dialog(host, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        FrameLayout root = new FrameLayout(host);
        TextView wait = UiKit.text(host, "Loading\u2026", 14, p.muted, false);
        root.addView(wait, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        ImageView img = new ImageView(host);
        img.setScaleType(ImageView.ScaleType.FIT_CENTER);
        img.setContentDescription("Pasted image");
        root.addView(img, new FrameLayout.LayoutParams(-1, -1));

        float[] scale = {1f};
        LinearLayout bar = UiKit.row(host);
        bar.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        int pad = UiKit.dp(host, 12);
        bar.setPadding(pad, UiKit.dp(host, 24), pad, pad / 2);
        TextView pct = viewerBtn(host, "100%");
        Runnable applyScale = () -> {
            scale[0] = Math.max(1f, Math.min(4f, scale[0]));
            img.setScaleX(scale[0]);
            img.setScaleY(scale[0]);
            pct.setText(Math.round(scale[0] * 100) + "%");
        };
        ScaleGestureDetector detector = new ScaleGestureDetector(host, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override
            public boolean onScale(ScaleGestureDetector gd) {
                scale[0] *= gd.getScaleFactor();
                applyScale.run();
                return true;
            }
        });
        img.setOnTouchListener((v, ev) -> {
            detector.onTouchEvent(ev);
            return true;
        });
        TextView minus = viewerBtn(host, "\u2212");
        minus.setContentDescription("Zoom out");
        minus.setOnClickListener(v -> { scale[0] -= 0.5f; applyScale.run(); });
        pct.setContentDescription("Reset zoom");
        pct.setOnClickListener(v -> { scale[0] = 1f; applyScale.run(); });
        TextView plus = viewerBtn(host, "+");
        plus.setContentDescription("Zoom in");
        plus.setOnClickListener(v -> { scale[0] += 0.5f; applyScale.run(); });
        TextView close = viewerBtn(host, "\u00d7");
        close.setContentDescription("Close image viewer");
        close.setOnClickListener(v -> d.dismiss());
        bar.addView(minus);
        bar.addView(pct, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        bar.addView(plus, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        bar.addView(close, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        root.addView(bar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        root.setOnClickListener(v -> d.dismiss());
        UsageTouch.named(root, "Close the image viewer by tapping it");
        d.setContentView(root);
        d.show();
        load(host, url, FULL_EDGE, bmp -> {
            if (bmp != null) {
                wait.setVisibility(View.GONE);
                img.setImageBitmap(bmp);
            } else wait.setText("This picture could not be opened.");
        });
    }

    private static TextView viewerBtn(Activity host, String label) {
        TextView t = UiKit.text(host, label, 14, 0xFFFFFFFF, true);
        t.setGravity(Gravity.CENTER);
        t.setMinWidth(UiKit.dp(host, 44));
        t.setMinHeight(UiKit.dp(host, 44));
        t.setPadding(UiKit.dp(host, 10), 0, UiKit.dp(host, 10), 0);
        t.setBackground(UiKit.shape(host, 0x44FFFFFF, 0x55FFFFFF, 1, 999));
        return t;
    }
}
