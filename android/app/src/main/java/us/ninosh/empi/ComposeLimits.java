package us.ninosh.empi;

import java.util.Locale;
import java.util.regex.Pattern;

/** What the server accepts as an attachment (uploads.ts), so a file it would refuse is not sent first. */
final class ComposeLimits {
    static final long MAX_IMAGE_BYTES = 15L * 1024 * 1024;
    static final long MAX_FILE_BYTES = 50L * 1024 * 1024;
    /** Enough for an agent to read a screenshot, and keeps a phone photo from being 8 MB (the web's image.ts). */
    static final int MAX_SIDE = 2048;
    static final long KEEP_AS_IS = 3L * 1024 * 1024;

    private static final Pattern PICTURE_NAME = Pattern.compile(".*\\.(png|jpe?g|gif|webp|heic|heif)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAIN_TYPE = Pattern.compile("image/(png|jpeg|webp|gif)");
    private static final Pattern DOC_EXT = Pattern.compile("(docx?|xlsx?|xlsm|pptx?|pdf|txt|md|markdown|csv|tsv|json|log|xml|ya?ml|html?|py|js|ts|tsx|jsx|rs|go|c|h|sh)", Pattern.CASE_INSENSITIVE);

    private ComposeLimits() {}

    /** A picture goes up through the image route, anything else through the file route. */
    static boolean isImage(String name, String type) {
        return (type != null && type.startsWith("image/")) || (name != null && PICTURE_NAME.matcher(name).matches());
    }

    /** A format the server stores as it is, so a small one needs no re-encoding. */
    static boolean isPlainImage(String type) {
        return type != null && PLAIN_TYPE.matcher(type).matches();
    }

    /** The size a picture is scaled to, longest side at most `max`, never below 1. */
    static int[] fit(int w, int h, int max) {
        double k = Math.min(1.0, (double) max / Math.max(w, h));
        return new int[] {Math.max(1, (int) Math.round(w * k)), Math.max(1, (int) Math.round(h * k))};
    }

    /** The server's own wording when `size` bytes cannot go up as a picture (checked after it is scaled) or as a file; null when they can. */
    static String tooBig(boolean image, long size) {
        if (image) return size < 1 || size > MAX_IMAGE_BYTES ? "Image must be 1 byte to 15 MB." : null;
        return size < 1 || size > MAX_FILE_BYTES ? "File must be 1 byte to 50 MB." : null;
    }

    /** The server's refusal wording for a document of a kind it does not take; null for a picture or an accepted document. */
    static String refuse(String name, String type) {
        if (isImage(name, type)) return null;
        int dot = name == null ? -1 : name.lastIndexOf('.');
        String ext = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        return DOC_EXT.matcher(ext).matches() ? null : "Attach a document (docx, xlsx, pptx, pdf, txt, csv) or an image.";
    }

    /** Why a pick could not be attached, naming what was picked so a report says more than "nothing happened". */
    static String attachFailure(String why, String name, String type, long size) {
        String what = (name == null || name.isEmpty() ? "picture" : name) + " (" + (type == null || type.isEmpty() ? "unknown type" : type) + ", " + Math.max(0, size) + " bytes)";
        return "Could not attach " + what + ": " + (why == null || why.isEmpty() ? "unknown error" : why);
    }
}
