package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.LruCache;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * The pictures any paired device attached lately, newest first, kept on the server (web RecentPictures): a tap attaches one by
 * its path without uploading it again, one already in the message is shown taken. The list is read when the tray opens and the
 * thumbnails one after another, so a closed tray costs nothing.
 */
final class ComposeRecent {
    /** What a tap on a thumbnail gives: the picture and its thumbnail if that has been downloaded yet (else null). */
    interface Choose {
        void choose(ComposePictures.Picture picture, Bitmap thumb);
    }

    private static final int THUMB_DP = 64;
    private static final LruCache<String, Bitmap> CACHE = new LruCache<String, Bitmap>(6 * 1024 * 1024) {
        @Override
        protected int sizeOf(String key, Bitmap value) {
            return value.getByteCount();
        }
    };

    private final Activity host;
    private final Palette p;
    private final Choose choose;
    private final HorizontalScrollView scroll;
    private final LinearLayout row;
    private final List<ImageView> images = new ArrayList<>();
    private List<ComposePictures.Picture> list;
    private boolean failed;
    private List<String> taken = Collections.emptyList();
    // A closed tray or a newer open makes the answers still on their way stale.
    private int generation;

    ComposeRecent(Activity host, Palette p, Choose choose) {
        this.host = host;
        this.p = p;
        this.choose = choose;
        scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        row = UiKit.row(host);
        scroll.addView(row);
    }

    View view() {
        return scroll;
    }

    /** The tray opened: read the list again (the first time with a "Loading..." note), then the thumbnails. */
    void open() {
        int gen = ++generation;
        failed = false;
        draw();
        Bg.run(host, () -> ComposePictures.parse(NativeApi.get(host, "/api/uploads")), (got, e) -> {
            if (gen != generation) return;
            if (got != null) list = got;
            else if (list == null) failed = true;
            draw();
            thumbs(gen, 0);
        });
    }

    /** The tray closed. */
    void close() {
        generation++;
    }

    /** The paths already in the message; their tiles are shown taken. */
    void taken(List<String> paths) {
        if (paths.equals(taken)) return; // called on every keystroke of the box
        taken = paths;
        if (list != null) draw();
    }

    private void draw() {
        row.removeAllViews();
        images.clear();
        if (list == null || list.isEmpty()) {
            String text = failed ? "Could not load the recent pictures." : list == null ? "Loading\u2026" : "No picture has been attached yet.";
            row.addView(note(text, failed));
            return;
        }
        int size = UiKit.dp(host, THUMB_DP);
        for (ComposePictures.Picture pic : list) {
            ImageView img = new ImageView(host);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            img.setBackground(UiKit.shape(host, p.surface, p.border, 1, 10));
            img.setClipToOutline(true);
            img.setContentDescription("Attach this picture");
            Bitmap cached = CACHE.get(pic.url);
            if (cached != null) img.setImageBitmap(cached);
            boolean used = taken.contains(pic.path);
            img.setEnabled(!used);
            img.setAlpha(used ? 0.4f : 1f);
            img.setOnClickListener(v -> choose.choose(pic, CACHE.get(pic.url)));
            images.add(img);
            row.addView(img, UiKit.lp(size, size, 0, 0, UiKit.dp(host, 8), 0));
        }
    }

    private TextView note(String text, boolean bad) {
        return UiKit.text(host, text, 12, bad ? p.bad : p.muted, false);
    }

    /** Downloads the missing thumbnails one at a time, in list order; a picture that cannot be had stays an empty tile. */
    private void thumbs(int gen, int from) {
        if (list == null) return;
        for (int i = from; i < list.size(); i++) {
            ComposePictures.Picture pic = list.get(i);
            if (CACHE.get(pic.url) != null) continue;
            int at = i;
            Bg.run(host, () -> decode(NativeApi.getBytes(host, pic.url)), (bmp, e) -> {
                if (gen != generation) return;
                if (bmp != null) {
                    CACHE.put(pic.url, bmp);
                    if (at < images.size()) images.get(at).setImageBitmap(bmp);
                }
                thumbs(gen, at + 1);
            });
            return;
        }
    }

    private Bitmap decode(byte[] bytes) {
        int target = UiKit.dp(host, THUMB_DP);
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
        o.inJustDecodeBounds = false;
        o.inSampleSize = ComposePictures.sample(o.outWidth, o.outHeight, target);
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
    }
}
