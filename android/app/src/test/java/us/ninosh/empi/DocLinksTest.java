package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.List;

public class DocLinksTest {
    private static final List<String> DOCS = Arrays.asList("README.md", "docs/plan.md", "docs/input/a b.md", "mobile/README.md");

    @Test
    public void aRelativeLinkResolvesFromTheFileThatHoldsItAndOnlyToAListedFile() {
        assertEquals("docs/plan.md", DocLinks.resolve("README.md", "docs/plan.md#goals", DOCS));
        assertEquals("README.md", DocLinks.resolve("docs/plan.md", "../README.md", DOCS));
        assertEquals("docs/plan.md", DocLinks.resolve("docs/input/a b.md", "../plan.md?x=1", DOCS));
        assertEquals("docs/input/a b.md", DocLinks.resolve("README.md", "./docs/input/a%20b.md", DOCS));
        assertEquals("mobile/README.md", DocLinks.resolve("docs/plan.md", "/mobile/README.md", DOCS));
        assertNull(DocLinks.resolve("README.md", "docs/missing.md", DOCS));
        assertNull(DocLinks.resolve("README.md", "../../outside.md", DOCS));
        assertNull(DocLinks.resolve("README.md", "https://example.com/README.md", DOCS));
        assertNull(DocLinks.resolve("README.md", "//example.com/README.md", DOCS));
        assertNull(DocLinks.resolve("README.md", "#top", DOCS));
        assertNull(DocLinks.resolve("README.md", "docs/%zz.md", DOCS));
    }

    @Test
    public void anAnchorIsDecodedAndLowercasedAndMissingMeansEmpty() {
        assertEquals("goals", DocLinks.anchorOf("docs/plan.md#Goals"));
        assertEquals("a b", DocLinks.anchorOf("#A%20B"));
        assertEquals("c++", DocLinks.anchorOf("#C++"));
        assertEquals("", DocLinks.anchorOf("docs/plan.md"));
        assertEquals("", DocLinks.anchorOf("#%zz"));
    }

    @Test
    public void headingsGetGithubStyleAnchorsAndRepeatsAreNumbered() {
        List<String> slugs = DocLinks.slugs(Arrays.asList("Goals", "What's next?", "Goals", "Goals", "Ünï code", "a  b"));
        assertEquals(Arrays.asList("goals", "whats-next", "goals-1", "goals-2", "ünï-code", "a--b"), slugs);
    }

    @Test
    public void onlyAPlainLinkRunBecomesAFileLinkNotCodeOrAWebLink() {
        List<PaneReplyInline.Run> runs = DocLinks.mark(PaneReplyInline.parse("see [the plan](docs/plan.md#goals), `[x](y.md)` and [web](https://e.com) or **[bold](a.md)**"));
        int files = 0;
        for (PaneReplyInline.Run r : runs) {
            if (!(r instanceof DocLinks.Run)) continue;
            files++;
            DocLinks.Run f = (DocLinks.Run) r;
            if (f.text.equals("the plan")) assertEquals("docs/plan.md#goals", f.href);
            else {
                assertEquals("bold", f.text);
                assertTrue((f.flags & PaneReplyInline.BOLD) != 0);
            }
        }
        assertEquals(2, files);
        StringBuilder text = new StringBuilder();
        for (PaneReplyInline.Run r : runs) text.append(r.text);
        assertEquals("see the plan, [x](y.md) and web or bold", text.toString().replace("`", ""));
    }

    @Test
    public void aHeadingReadsAsItsLabelNotItsTarget() {
        assertEquals("Read the plan now", GitDocsLogic.headingText("Read [the plan](docs/plan.md) **now**"));
    }
}
