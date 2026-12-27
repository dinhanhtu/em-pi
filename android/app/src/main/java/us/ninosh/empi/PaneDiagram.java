package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;

/** A maths or Mermaid block as a picture (web/src/ui/Math.tsx, Mermaid.tsx): its source shows until it is drawn and stays when it cannot be. */
final class PaneDiagram {
    private PaneDiagram() {}

    static boolean isMermaid(String lang) {
        return lang.equals("mermaid") || lang.equals("mmd");
    }

    static boolean isMath(String lang) {
        return lang.equals("math") || lang.equals("latex") || lang.equals("tex");
    }

    static View of(Activity host, Palette p, boolean mermaid, String code, View source) {
        Diagram.Request r = new Diagram.Request(mermaid, true, p.dark, p.text, code);
        Diagram.Image hit = DiagramRenderer.cached(r);
        if (hit != null) return picture(host, p, hit, mermaid);
        LinearLayout holder = UiKit.column(host);
        holder.addView(source);
        DiagramRenderer.draw(host, r, image -> {
            if (image == null || host.isDestroyed()) return;
            holder.removeAllViews();
            holder.addView(picture(host, p, image, mermaid));
        });
        return holder;
    }

    private static View picture(Activity host, Palette p, Diagram.Image image, boolean mermaid) {
        ImageView v = new ImageView(host);
        v.setImageBitmap(image.bitmap);
        v.setScaleType(ImageView.ScaleType.FIT_XY);
        v.setLayoutParams(new LinearLayout.LayoutParams(UiKit.dp(host, image.w), UiKit.dp(host, image.h)));
        // A wide drawing keeps its readable size and scrolls sideways, as on the web.
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        int pad = UiKit.dp(host, mermaid ? 10 : 4);
        scroll.setPadding(pad, pad, pad, pad);
        if (mermaid) scroll.setBackground(UiKit.shape(host, Palette.mix(p.text, p.surface, 0.06f), p.border, 1, 10));
        scroll.addView(v);
        return scroll;
    }
}
