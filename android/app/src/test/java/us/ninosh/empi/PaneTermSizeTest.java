package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PaneTermSizeTest {
    /** Android's Pattern throws IllegalArgumentException for any flag above CANON_EQ (128), e.g. UNICODE_CHARACTER_CLASS; the JVM accepts them, so a unit test would not notice. */
    @Test
    public void thePatternsUseOnlyFlagsAndroidSupports() throws Exception {
        java.lang.reflect.Field rule = PaneTermSize.class.getDeclaredField("RULE");
        rule.setAccessible(true);
        assertEquals(0, ((java.util.regex.Pattern) rule.get(null)).flags() & ~0xFF);
        assertEquals("a\u2500\u2500", PaneTermSize.clipRules("a\u2500\u2500", 10));
        assertEquals("\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500", PaneTermSize.clipRules("\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500", 8));
    }
    @Test
    public void colsIgnoreColourCodesTrailingSpaceAndCountCodePoints() {
        assertEquals(5, PaneTermSize.cols("\u001b[31mhello\u001b[0m   \nab"));
        assertEquals(2, PaneTermSize.cols("\ud83d\ude00\ud83d\ude00"));
        assertEquals(0, PaneTermSize.cols("   \n"));
    }

    @Test
    public void fitFillsTheWidthInHalfStepsWithinTheLimits() {
        assertEquals(12f, PaneTermSize.fit(0, 80, 8, 16), 0);
        assertEquals(12f, PaneTermSize.fit(300, 0, 8, 16), 0);
        assertEquals(8f, PaneTermSize.fit(300, 120, 8, 16), 0); // 300/(120*.6) = 4.16: scrolls sideways at the floor
        assertEquals(12f, PaneTermSize.fit(300, 120, 12, 16), 0);
        assertEquals(16f, PaneTermSize.fit(300, 10, 8, 16), 0);
        assertEquals(10.5f, PaneTermSize.fit(342, 54, 8, 16), 0); // 342/32.4 = 10.56
    }

    @Test
    public void colsForNeedsAMeasuredWidth() {
        assertEquals(0, PaneTermSize.colsFor(0, 12));
        assertEquals(41, PaneTermSize.colsFor(300, 12));
    }

    @Test
    public void clipRulesCutsOnlyWideRulesAndKeepsColourCodes() {
        String rule = "\u001b[2m" + "\u2500".repeat(20) + "\u001b[0m";
        assertEquals("\u001b[2m" + "\u2500".repeat(10) + "\u001b[0m", PaneTermSize.clipRules(rule, 10));
        assertEquals("text that is longer than ten", PaneTermSize.clipRules("text that is longer than ten", 10));
        assertEquals("\u2500".repeat(5), PaneTermSize.clipRules("\u2500".repeat(5), 10));
        assertEquals("--------------------", PaneTermSize.clipRules("--------------------", 10)); // dashes alone are not a rule
        assertEquals(rule, PaneTermSize.clipRules(rule, 7)); // too narrow to tell: left alone
    }

    @Test
    public void clipRulesSpansAColourChangeInsideARule() {
        String line = "\u2500".repeat(6) + "\u001b[31m" + "\u2500".repeat(6);
        assertEquals("\u2500".repeat(6) + "\u001b[31m" + "\u2500".repeat(2), PaneTermSize.clipRules(line, 8));
    }

    @Test
    public void bumpIsClampedToTheReadersRangeAndTheFontLimits() {
        assertEquals(14f, PaneTermSize.bump(12, 2), 0);
        assertEquals(10f, PaneTermSize.bump(12, -9), 0);
        assertEquals(24f, PaneTermSize.bump(16, 99), 0);
        assertEquals(6f, PaneTermSize.bump(6, -2), 0);
    }

    @Test
    public void aBoxThatDoesNotOverflowIsAtBothEnds() {
        assertEquals(true, PaneTermSize.atTop(0, 48));
        assertEquals(true, PaneTermSize.atBottom(0, 500, 500, 48));
        assertEquals(false, PaneTermSize.atBottom(0, 1000, 500, 48));
        assertEquals(true, PaneTermSize.atBottom(460, 1000, 500, 48));
    }
}
