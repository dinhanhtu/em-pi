package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

import us.ninosh.empi.PaneReplyBlocks.Block;
import us.ninosh.empi.PaneReplyBlocks.Kind;

public class PaneReplyParseTest {
    private static void assertNoMath(String s) {
        StringBuilder all = new StringBuilder();
        for (PaneReplyInline.Run r : runs(s)) {
            assertEquals(0, r.flags);
            all.append(r.text);
        }
        assertEquals(s, all.toString());
    }

    private static List<PaneReplyInline.Run> runs(String s) {
        return PaneReplyInline.parse(s);
    }

    @Test
    public void tableCellsKeepAnEscapedPipeAndTheOuterPipesAreOptional() {
        assertEquals(List.of("a|b", "c"), PaneReplyProse.cells("| a\\|b | c |"));
        assertEquals(List.of("a", "b"), PaneReplyProse.cells("a | b"));
    }

    @Test
    public void aFenceStillBeingWrittenIsNotClosedSoItIsNotDrawn() {
        List<Block> open = PaneReplyBlocks.parse("text\n```mermaid\ngraph TD\n  A --> B");
        assertEquals(Kind.CODE, open.get(1).kind);
        assertEquals(false, open.get(1).closed);
        List<Block> shut = PaneReplyBlocks.parse("```mermaid\ngraph TD\n  A --> B\n```\nafter");
        assertEquals(true, shut.get(0).closed);
        assertEquals("mermaid", shut.get(0).lang);
    }

    @Test
    public void aTableNeedsItsDividerRow() {
        List<Block> t = PaneReplyBlocks.parse("| a | b |\n|:--|--:|\n| 1 | 2 |\n| 3 |");
        assertEquals(1, t.size());
        assertEquals(Kind.TABLE, t.get(0).kind);
        assertEquals(List.of("left", "right"), t.get(0).align);
        assertEquals(2, t.get(0).rows.size());
        assertEquals(Kind.PARA, PaneReplyBlocks.parse("| a | b |\n| 1 | 2 |").get(0).kind);
    }

    @Test
    public void aCalloutHoldsAFenceWithoutEndingEarly() {
        List<Block> b = PaneReplyBlocks.parse(":::warning Careful\n```\n:::\n```\ntext\n:::\nafter");
        assertEquals(2, b.size());
        assertEquals(Kind.CALLOUT, b.get(0).kind);
        assertEquals("warning", b.get(0).name);
        assertEquals("Careful", b.get(0).text);
        assertEquals(Kind.CODE, b.get(0).body.get(0).kind);
        assertEquals("after", b.get(1).text);
    }

    @Test
    public void aCalloutWithoutATitleIsNamedAfterItsKind() {
        assertEquals("Tip", PaneReplyBlocks.parse(":::tip\nhi\n:::").get(0).text);
    }

    @Test
    public void nestedListItemsKeepTheirDepth() {
        Block l = PaneReplyBlocks.parse("- one\n  - two\n1. three").get(0);
        assertEquals(Kind.LIST, l.kind);
        assertEquals(3, l.items.size());
        assertEquals(0, l.items.get(0).depth);
        assertEquals(1, l.items.get(1).depth);
    }

    @Test
    public void codeToCopyDropsOnlyTheClosingNewline() {
        assertEquals("ls\n", PaneReplyBlocks.codeToCopy("ls\n\n"));
        assertNull(PaneReplyBlocks.codeToCopy(" \n"));
    }

    @Test
    public void moneyAndShellVariablesAreNotMath() {
        assertNoMath("costs $5 and $6 today");
        assertNoMath("use $HOME/$PATH here");
        List<PaneReplyInline.Run> m = runs("area $x^2$ done");
        assertEquals(3, m.size());
        assertEquals(PaneReplyInline.MATH, m.get(1).flags);
    }

    @Test
    public void aWordInOnlyAColourCommandIsColouredText() {
        PaneReplyInline.Run r = runs("$\\textcolor{red}{stop}$").get(0);
        assertEquals("stop", r.text);
        assertEquals(Integer.valueOf(0xffff0000), r.color);
        PaneReplyInline.Run box = runs("$\\fcolorbox{#f00}{#0f0}{ok}$").get(0);
        assertEquals(Integer.valueOf(0xffff0000), box.border);
        assertEquals(Integer.valueOf(0xff00ff00), box.bg);
        assertEquals(PaneReplyInline.MATH, runs("$\\textcolor{red}{x^2}$").get(0).flags);
        assertNull(PaneReplyInline.tint("\\textcolor{nocolour}{x}", 0));
    }

    @Test
    public void emphasisNestsAndLinksNeedHttp() {
        List<PaneReplyInline.Run> r = runs("**use `ls` now**");
        assertEquals(PaneReplyInline.BOLD, r.get(0).flags);
        assertEquals("ls", r.get(1).text);
        assertEquals(PaneReplyInline.BOLD | PaneReplyInline.CODE, r.get(1).flags);
        assertEquals("https://a.b", runs("[x](https://a.b)").get(0).url);
        assertNull(runs("[x](rel/path)").get(0).url);
    }

    @Test
    public void bareAddressesDropTrailingPunctuationAndAnUnmatchedBracket() {
        List<PaneReplyInline.Run> r = runs("see (https://a.b/c). ok");
        assertEquals("https://a.b/c", r.get(1).url);
        assertEquals(". ok", r.get(2).text.substring(r.get(2).text.indexOf(')') + 1));
        assertEquals("https://en.wikipedia.org/wiki/A_(b)", runs("https://en.wikipedia.org/wiki/A_(b)").get(0).url);
    }

    @Test
    public void pinSnippetPrefixesAToolResult() {
        assertEquals("bash: ok", PaneReplyFoot.pinSnippet("result", "bash", "ok"));
        assertEquals("result: ok", PaneReplyFoot.pinSnippet("result", null, "ok"));
        assertEquals("ok", PaneReplyFoot.pinSnippet("assistant", "bash", "ok"));
        assertTrue(PaneReplyView.isCollapsible("a\nb"));
        assertTrue(!PaneReplyView.isCollapsible("short"));
    }

    @Test
    public void aPictureIsReadFromEitherFormAndIsNotALink() {
        List<PaneReplyInline.Run> md = runs("see ![the chart](out/a.png) and ![x](out/c.png)");
        assertEquals(4, md.size());
        assertEquals("the chart", md.get(1).text);
        // a space ends the source, so a path with one is not a picture and stays text
        assertEquals("![the chart](out/a b.png)", runs("![the chart](out/a b.png)").get(0).text);
        PaneReplyInline.Run tag = runs("<img alt='A \"quoted\" one' src=\"/tmp/x.png\">").get(0);
        assertEquals("/tmp/x.png", tag.url);
        assertEquals("A \"quoted\" one", tag.text);
        assertTrue((tag.flags & PaneReplyInline.IMAGE) != 0);
        assertEquals(1, runs("<img alt=\"no source\">").size());
        assertEquals(0, runs("<img alt=\"no source\">").get(0).flags & PaneReplyInline.IMAGE);
    }

    @Test
    public void onlyAPathOrAFileAddressIsFetchedFromTheHost() {
        assertTrue(PaneReplyInline.isHostPath("out/a.png"));
        assertTrue(PaneReplyInline.isHostPath("/tmp/a.png"));
        assertTrue(PaneReplyInline.isHostPath("file:///tmp/a.png"));
        assertTrue(PaneReplyInline.isHostPath("FILE:///tmp/a.png"));
        assertTrue(!PaneReplyInline.isHostPath("https://example.com/a.png"));
        assertTrue(!PaneReplyInline.isHostPath("data:image/png;base64,AAAA"));
    }
}
