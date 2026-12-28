package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.view.View;
import android.widget.ImageView;

/** A picture the PC sent (a screen shot or a camera frame): hidden until there is one, and decoded no larger than a phone can show. */
final class PcPicture {
    private static final int MAX_WIDTH = 1600;

    final ImageView view;

    PcPicture(Activity host, String description) {
        view = new ImageView(host);
        view.setAdjustViewBounds(true);
        view.setScaleType(ImageView.ScaleType.FIT_CENTER);
        view.setContentDescription(description);
        view.setVisibility(View.GONE);
    }

    void show(Bitmap b) {
        if (b == null) return;
        view.setImageBitmap(b);
        view.setVisibility(View.VISIBLE);
    }

    /** Null when the bytes are not a picture. A 4K desktop is read at half size: the card is a glance, not a screen. */
    static Bitmap decode(byte[] bytes) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
        int sample = 1;
        while (o.outWidth / sample > MAX_WIDTH) sample *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = sample;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
    }
}
