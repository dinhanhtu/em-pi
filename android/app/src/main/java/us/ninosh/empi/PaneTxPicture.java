package us.ninosh.empi;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Outline;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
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

    /** The picture on the whole screen, black behind it; a tap closes it. */
    static void open(Activity host, Palette p, String url) {
        Dialog d = new Dialog(host, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        FrameLayout root = new FrameLayout(host);
        TextView wait = UiKit.text(host, "Loading\u2026", 14, p.muted, false);
        root.addView(wait, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        ImageView img = new ImageView(host);
        img.setScaleType(ImageView.ScaleType.FIT_CENTER);
        img.setContentDescription("Pasted image");
        root.addView(img, new FrameLayout.LayoutParams(-1, -1));
        root.setOnClickListener(v -> d.dismiss());
        d.setContentView(root);
        d.show();
        load(host, url, FULL_EDGE, bmp -> {
            if (bmp != null) {
                wait.setVisibility(View.GONE);
                img.setImageBitmap(bmp);
            } else wait.setText("This picture could not be opened.");
        });
    }
}
