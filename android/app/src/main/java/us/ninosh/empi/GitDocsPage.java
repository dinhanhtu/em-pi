package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * One Markdown file drawn as the Docs tab's page: a copy button, a Contents list that scrolls to a heading, a find box in a
 * long file, and the text, whose links to other files and to headings go through `links`.
 */
final class GitDocsPage {
    private final Activity host;
    private final Palette p;
    private final Consumer<View> reveal;
    private final Function<LinearLayout, View> finder;
    private final DocLinks.Target links;
    private final Map<String, View> anchors = new HashMap<>();

    private static final class Head {
        final int level;
        final String text;
        final View view;

        Head(int level, String text, View view) {
            this.level = level;
            this.text = text;
            this.view = view;
        }
    }

    /** `reveal` scrolls the screen to a view of the page; `finder` gives the find box for the page's Markdown column. */
    GitDocsPage(Activity host, Palette p, Consumer<View> reveal, Function<LinearLayout, View> finder, DocLinks.Target links) {
        this.host = host;
        this.p = p;
        this.reveal = reveal;
        this.finder = finder;
        this.links = links;
    }

    void into(LinearLayout page, GitDocsLogic.Doc shown) {
        page.addView(UiKit.bar(host, PaneReplyCopy.button(host, p, "Copy text", () -> shown.text)), UiKit.wide(host, 6));
        LinearLayout md = UiKit.column(host);
        List<Head> heads = new ArrayList<>();
        new PaneReplyRender(host, p, () -> { }, null).selectable().docs(links).heads((level, text, v) -> heads.add(new Head(level, text, v)))
                .into(md, PaneReplyBlocks.parse(shown.text));
        anchors.clear();
        List<String> texts = new ArrayList<>();
        for (Head h : heads) texts.add(h.text);
        List<String> slugs = DocLinks.slugs(texts);
        for (int i = 0; i < heads.size(); i++) anchors.put(slugs.get(i), heads.get(i).view);
        if (heads.size() >= GitDocsLogic.CONTENTS_FROM) page.addView(contents(heads), UiKit.wide(host, 6));
        if (GitDocsLogic.findable(shown.text)) page.addView(finder.apply(md), UiKit.wide(host, 6));
        page.addView(md, UiKit.wide(host, 6));
        if (shown.truncated) page.addView(ExplorerRows.note(host, p, "Cut at 200 KB."), UiKit.wide(host, 6));
    }

    /** Scrolls to the heading an anchor names; false when the page has none. */
    boolean jump(String anchor) {
        View v = anchors.get(anchor);
        if (v == null) return false;
        reveal.accept(v);
        return true;
    }

    /** A fold of the page's headings; a tap scrolls to one and leaves the list open, as on the web. */
    private LinearLayout contents(List<Head> heads) {
        LinearLayout box = UiKit.column(host);
        LinearLayout entries = UiKit.column(host);
        entries.setVisibility(View.GONE);
        box.addView(UiKit.button(host, p, "Contents (" + heads.size() + ")", UiKit.PLAIN, v ->
                entries.setVisibility(entries.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE)));
        for (Head h : heads) {
            Button b = UiKit.button(host, p, h.text, UiKit.PLAIN, v -> reveal.accept(h.view));
            UsageTouch.named(b, "Jump to a heading");
            b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            b.setAllCaps(false);
            entries.addView(b, UiKit.lp(-1, -2, UiKit.dp(host, GitDocsLogic.indent(h.level)), UiKit.dp(host, 2), 0, 0));
        }
        box.addView(entries, UiKit.wide(host, 4));
        return box;
    }
}
