package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;

/** A maths, Mermaid, Graphviz or Kroki block as a picture (web/src/ui/Math.tsx, Mermaid.tsx, Diagram.tsx): its source shows until it is drawn and stays when it cannot be. */
final class PaneDiagram {
    private PaneDiagram() {}

    /** How a fence's language is drawn: "mermaid", "dot", "math", or a Kroki engine's name; null for plain code. */
    static String kindOf(String lang) {
        switch (lang) {
            case "mermaid": case "mmd": return "mermaid";
            case "dot": case "graphviz": case "gv": return "dot";
            case "math": case "latex": case "tex": return "math";
            case "plantuml": case "puml": return "plantuml";
            case "d2": case "dbml": return lang;
            default: return null;
        }
    }

    static View of(Activity host, Palette p, String kind, String code, View source) {
        boolean kroki = DiagramKroki.isEngine(kind);
        Diagram.Request r = new Diagram.Request(kroki ? "svg" : kind, true, p.dark, p.text, code);
        Diagram.Image hit = kroki ? null : DiagramRenderer.cached(r);
        boolean framed = !kind.equals("math");
        if (hit != null) return picture(host, p, hit, framed);
        LinearLayout holder = UiKit.column(host);
        holder.addView(source);
        Diagram.Ready show = image -> {
            if (image == null || host.isDestroyed()) return;
            holder.removeAllViews();
            holder.addView(picture(host, p, image, framed));
        };
        if (!kroki) {
            DiagramRenderer.draw(host, r, show);
        } else {
            DiagramKroki.svg(host, kind, code, svg -> {
                if (svg != null) DiagramRenderer.draw(host, new Diagram.Request("svg", true, p.dark, p.text, svg), show);
            });
        }
        return holder;
    }

    private static View picture(Activity host, Palette p, Diagram.Image image, boolean framed) {
        ImageView v = new ImageView(host);
        v.setImageBitmap(image.bitmap);
        v.setScaleType(ImageView.ScaleType.FIT_XY);
        v.setLayoutParams(new LinearLayout.LayoutParams(UiKit.dp(host, image.w), UiKit.dp(host, image.h)));
        // A wide drawing keeps its readable size and scrolls sideways, as on the web.
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        int pad = UiKit.dp(host, framed ? 10 : 4);
        scroll.setPadding(pad, pad, pad, pad);
        if (framed) scroll.setBackground(UiKit.shape(host, Palette.mix(p.text, p.surface, 0.06f), p.border, 1, 10));
        scroll.addView(v);
        return scroll;
    }
}
