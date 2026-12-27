package us.ninosh.empi;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLEncoder;

/** Reads a picked picture or file and uploads it the way the web's message box does (image.ts, attachUpload.ts). */
final class ComposeUpload {
    /** A file that went up: the path an agent reads it at, the name to show, and a small picture of it when it is one. */
    static final class Sent {
        final String path;
        final String name;
        final Bitmap thumb;

        Sent(String path, String name, Bitmap thumb) {
            this.path = path;
            this.name = name;
            this.thumb = thumb;
        }
    }

    private static final int THUMB = 160;

    private ComposeUpload() {}

    /** Uploads one pick; blocks, so call it off the main thread. A failure is an IOException whose text is for the person. */
    static Sent send(Context ctx, Uri uri) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        String name = "file";
        long size = -1;
        try (Cursor c = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
            }
        } catch (RuntimeException ignored) {
            // a provider without those columns: the name stays generic and the size unknown
        }
        String type = cr.getType(uri);
        try {
            return upload(ctx, uri, name, type, size);
        } catch (IOException e) {
            // The refusal keeps its kind, so a message box can tell a refused file from a server that is out of reach.
            String why = ComposeLimits.attachFailure(ComposeSend.error(e), name, type, size);
            throw e instanceof NativeApi.Refusal ? new NativeApi.Refusal(why, ((NativeApi.Refusal) e).status) : new NativeApi.Refusal(why, 0);
        }
    }

    private static Sent upload(Context ctx, Uri uri, String name, String type, long size) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        if (!ComposeLimits.isImage(name, type)) {
            String no = ComposeLimits.refuse(name, type);
            if (no == null) no = size >= 0 ? ComposeLimits.tooBig(false, size) : null;
            if (no != null) throw new NativeApi.Refusal(no, 0);
            String answer = ComposeHttp.upload(ctx, "/api/upload/file?name=" + URLEncoder.encode(name, "UTF-8"), "application/octet-stream", new ComposeHttp.Body() {
                @Override
                public InputStream open() throws IOException {
                    InputStream in = cr.openInputStream(uri);
                    if (in == null) throw new NativeApi.Refusal("Could not read the file.", 0);
                    return in;
                }

                @Override
                public long length() {
                    return size;
                }
            });
            return new Sent(path(answer), name, null);
        }
        byte[] raw = readAll(cr, uri);
        byte[] bytes = prepare(raw, type);
        String no = ComposeLimits.tooBig(true, bytes.length);
        if (no != null) throw new NativeApi.Refusal(no, 0);
        // The server reads the format from the bytes; the type only says what they are for anyone reading the request.
        String sent = bytes == raw && type != null ? type : "image/jpeg";
        String answer = ComposeHttp.upload(ctx, "/api/upload/image", sent, new ComposeHttp.Body() {
            @Override
            public InputStream open() {
                return new ByteArrayInputStream(bytes);
            }

            @Override
            public long length() {
                return bytes.length;
            }
        });
        return new Sent(path(answer), name, thumb(bytes));
    }

    private static String path(String answer) throws IOException {
        try {
            String p = new JSONObject(answer).optString("path", "");
            if (p.isEmpty()) throw new NativeApi.Refusal("The server's answer was not understood.", 0);
            return p;
        } catch (JSONException e) {
            throw new NativeApi.Refusal("The server's answer was not understood.", 0);
        }
    }

    /** The picture to upload: as picked when a small PNG/JPEG/WebP/GIF within the size limit, else scaled down and made a JPEG. */
    private static byte[] prepare(byte[] raw, String type) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
        boolean plain = ComposeLimits.isPlainImage(type);
        if (plain && raw.length <= ComposeLimits.KEEP_AS_IS && "image/gif".equals(type)) return raw;
        if (bounds.outWidth <= 0) return raw; // not something the phone can decode: the server checks the bytes
        int[] fit = ComposeLimits.fit(bounds.outWidth, bounds.outHeight, ComposeLimits.MAX_SIDE);
        int turn = turn(raw);
        if (plain && turn == 0 && fit[0] == bounds.outWidth && fit[1] == bounds.outHeight && raw.length <= ComposeLimits.KEEP_AS_IS) return raw;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = Math.max(1, Math.min(bounds.outWidth / fit[0], bounds.outHeight / fit[1]));
        Bitmap src = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (src == null) return raw;
        Matrix m = new Matrix();
        m.postScale((float) fit[0] / src.getWidth(), (float) fit[1] / src.getHeight());
        m.postRotate(turn);
        Bitmap scaled = Bitmap.createBitmap(src, 0, 0, src.getWidth(), src.getHeight(), m, true);
        if (scaled != src) src.recycle();
        Bitmap flat = Bitmap.createBitmap(scaled.getWidth(), scaled.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(flat);
        canvas.drawColor(Color.WHITE); // JPEG has no transparency
        canvas.drawBitmap(scaled, 0, 0, null);
        scaled.recycle();
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        boolean ok = flat.compress(Bitmap.CompressFormat.JPEG, 90, jpeg);
        flat.recycle();
        if (!ok) throw new NativeApi.Refusal("Could not read that picture.", 0);
        return jpeg.toByteArray();
    }

    /** Degrees the photo must be turned to stand upright; browsers apply the camera's orientation, a decoder does not. */
    private static int turn(byte[] raw) {
        try {
            switch (new ExifInterface(new ByteArrayInputStream(raw)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                case ExifInterface.ORIENTATION_ROTATE_90:
                    return 90;
                case ExifInterface.ORIENTATION_ROTATE_180:
                    return 180;
                case ExifInterface.ORIENTATION_ROTATE_270:
                    return 270;
                default:
                    return 0;
            }
        } catch (IOException | RuntimeException e) {
            return 0;
        }
    }

    private static byte[] readAll(ContentResolver cr, Uri uri) throws IOException {
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new NativeApi.Refusal("Could not read the picture.", 0);
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16 * 1024];
            for (int n; (n = in.read(chunk)) > 0; ) {
                if (buf.size() + n > 4 * ComposeLimits.MAX_IMAGE_BYTES) throw new NativeApi.Refusal("Image must be 1 byte to 15 MB.", 0);
                buf.write(chunk, 0, n);
            }
            return buf.toByteArray();
        }
    }

    private static Bitmap thumb(byte[] bytes) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
        o.inJustDecodeBounds = false;
        o.inSampleSize = Math.max(1, Math.max(o.outWidth, o.outHeight) / THUMB);
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
    }
}
