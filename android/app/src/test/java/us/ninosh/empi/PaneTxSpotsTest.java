package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.Test;

public class PaneTxSpotsTest {
    private static final long NOW = 1_000_000_000_000L;

    @Test
    public void roundTripsWhatWasWritten() {
        Map<String, PaneTxSpots.Spot> in = new LinkedHashMap<>();
        in.put("s\"1", new PaneTxSpots.Spot("m-9", -40));
        Map<String, PaneTxSpots.Spot> out = PaneTxSpots.parse(PaneTxSpots.toJson(in, NOW), NOW + 1000);
        assertEquals("m-9", out.get("s\"1").id);
        assertEquals(-40, out.get("s\"1").offset);
    }

    @Test
    public void aStoreOlderThanHalfAnHourIsDropped() {
        String raw = PaneTxSpots.toJson(Map.of("a", new PaneTxSpots.Spot("m", 3)), NOW);
        assertEquals(1, PaneTxSpots.parse(raw, NOW + PaneTxSpots.FRESH_MS).size());
        assertTrue(PaneTxSpots.parse(raw, NOW + PaneTxSpots.FRESH_MS + 1).isEmpty());
    }

    @Test
    public void corruptOrShapelessStoresAreEmpty() {
        assertTrue(PaneTxSpots.parse("{not json", NOW).isEmpty());
        assertTrue(PaneTxSpots.parse("{\"spots\":{\"a\":{\"id\":\"m\",\"offset\":1}}}", NOW).isEmpty());
        assertTrue(PaneTxSpots.parse(null, NOW).isEmpty());
    }

    @Test
    public void aSpotWithoutAMessageOrAUsableOffsetIsDroppedAndOffsetsAreRounded() {
        String raw = "{\"at\":" + NOW + ",\"spots\":{\"noid\":{\"id\":\"\",\"offset\":1},\"nooff\":{\"id\":\"m\"},"
                + "\"str\":{\"id\":\"m\",\"offset\":\"x\"},\"ok\":{\"id\":\"m2\",\"offset\":-12.6}}}";
        Map<String, PaneTxSpots.Spot> out = PaneTxSpots.parse(raw, NOW);
        assertEquals(1, out.size());
        assertEquals(-13, out.get("ok").offset);
        assertNull(out.get("nooff"));
    }

    @Test
    public void presetsCountBackFromTheLastMessageAndNeverBeforeTheEpoch() {
        long[] span = {1000, 5_000_000};
        assertEquals(5_000_000 - 3_600_000, PaneTxJump.ago(span, NOW, 3_600_000));
        assertEquals(0, PaneTxJump.ago(span, NOW, 86_400_000));
        assertEquals(NOW - 3_600_000, PaneTxJump.ago(null, NOW, 3_600_000));
    }
}
