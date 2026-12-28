package us.ninosh.empi;

import android.graphics.Bitmap;

/** What the maths and diagram renderer is asked for and gives back (see DiagramRenderer). */
final class Diagram {
    private Diagram() {}

    static final class Request {
        /** "mermaid", "dot" (Graphviz source), "svg" (a picture a Kroki server drew) or "math". */
        final String kind;
        final boolean display;
        final boolean dark;
        final int color;
        final String code;

        Request(String kind, boolean display, boolean dark, int color, String code) {
            this.kind = kind;
            this.display = display;
            this.dark = dark;
            this.color = color;
            this.code = code;
        }

        String key() {
            return (kind.equals("math") ? display ? "d" : "i" : kind) + (dark ? "1" : "0") + color + ":" + code;
        }
    }

    /** `w` and `h` are in dp; `below` is how far the baseline sits above the bottom edge (an inline formula's descent). */
    static final class Image {
        final Bitmap bitmap;
        final int w;
        final int h;
        final int below;

        Image(Bitmap bitmap, int w, int h, int below) {
            this.bitmap = bitmap;
            this.w = w;
            this.h = h;
            this.below = below;
        }
    }

    interface Ready {
        /** `null` when it cannot be drawn (a syntax error, too big): the source stays. */
        void ready(Image image);
    }
}
