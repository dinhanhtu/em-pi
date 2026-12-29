package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class LookTest {
    @Test
    public void eachLookHasTheTintTheWebStylesheetUses() {
        assertEquals(0f, Look.tint(Look.ORIGINAL), 0f);
        assertEquals(0.5f, Look.tint(Look.MODERATE), 0f);
        assertEquals(1f, Look.tint(Look.COLORFUL), 0f);
    }

    @Test
    public void onlyTheThreeLooksAreValid() {
        assertTrue(Look.valid(0));
        assertTrue(Look.valid(2));
        assertFalse(Look.valid(-1));
        assertFalse(Look.valid(3));
    }

    @Test
    public void anUnknownLookIsShownAsTheDefault() {
        assertEquals(Look.name(Look.COLORFUL), Look.name(7));
    }

    @Test
    public void aWashFadesInWithTheTint() {
        Palette plain = new Palette(false, 0f);
        Palette half = new Palette(false, 0.5f);
        Palette full = new Palette(false, 1f);
        assertEquals(plain.surface | 0xFF000000, plain.wash(plain.warn, 0.3f));
        assertNotEquals(half.wash(half.warn, 0.3f), full.wash(full.warn, 0.3f));
        assertNotEquals(plain.surface, full.wash(full.warn, 0.3f));
    }

    @Test
    public void mixingKeepsTheEndsAndClampsTheAmount() {
        assertEquals(0xFF102030, Palette.mix(0xFFFFFFFF, 0xFF102030, 0f));
        assertEquals(0xFFFFFFFF, Palette.mix(0xFFFFFFFF, 0xFF102030, 1f));
        assertEquals(0xFFFFFFFF, Palette.mix(0xFFFFFFFF, 0xFF102030, 5f));
        assertEquals(0xFF808080, Palette.mix(0xFFFFFFFF, 0xFF000000, 0.5f));
    }

    @Test
    public void paneStatesAndAgentsGetTheirHues() {
        Palette p = new Palette(true, 1f);
        assertEquals(p.warn, p.state("attention"));
        assertEquals(p.ok, p.state("idle"));
        assertEquals(p.teal, p.state("working"));
        assertEquals(p.ok, p.dot("idle"));
        assertEquals(p.warn, p.dot("attention"));
        assertEquals(p.bad, p.dot("working"));
        assertEquals(p.amber, p.agent("claude"));
        assertEquals(p.blue, p.agent("agy"));
        assertEquals(p.accentText, p.agent("omp"));
    }
}
