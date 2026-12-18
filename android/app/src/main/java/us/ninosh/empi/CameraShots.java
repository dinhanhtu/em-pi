package us.ninosh.empi;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Where the camera app writes a photo taken for the page's file picker. The app has no AndroidX, so no FileProvider: this is the
 * smallest provider that hands one cache file to the camera (write) and to the WebView (read). It exposes nothing else.
 */
public final class CameraShots extends ContentProvider {
    private static final String DIR = "camera";

    /** A fresh empty photo file and the content address to give the camera; older shots are deleted first. */
    static Uri create(Context context) {
        File dir = new File(context.getCacheDir(), DIR);
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        String name = "photo-" + System.currentTimeMillis() + ".jpg";
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".camera").appendPath(name).build();
    }

    /** True when the camera wrote something at {@code uri}: a cancelled or crashed camera app leaves an empty file. */
    static boolean taken(Context context, Uri uri) {
        File f = fileOf(context, uri);
        return f != null && f.length() > 0;
    }

    private static File fileOf(Context context, Uri uri) {
        String name = uri.getLastPathSegment();
        // The one segment is a name this class made; anything with a separator in it is not.
        if (name == null || name.contains("/") || name.contains("..")) return null;
        return new File(new File(context.getCacheDir(), DIR), name);
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileOf(getContext(), uri);
        if (f == null) throw new FileNotFoundException(String.valueOf(uri));
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode) | ParcelFileDescriptor.MODE_CREATE);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        File f = fileOf(getContext(), uri);
        MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        if (f != null) c.addRow(new Object[] {f.getName(), f.length()});
        return c;
    }

    @Override
    public String getType(Uri uri) {
        return "image/jpeg";
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] args) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] args) {
        return 0;
    }
}
