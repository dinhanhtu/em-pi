package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class StatsLogicTest {
    private static StatsTotals.Agent agent(String json) throws Exception {
        return new StatsTotals.Agent(new JSONObject(json));
    }

    @Test
    public void versusBeforeNamesTheChangeAndStaysSilentWithoutAnEarlierStretch() {
        assertEquals("+25% vs the 7 days before", StatsLogic.versusBefore("7d", 5, 4.0));
        assertEquals("\u221250% vs yesterday so far", StatsLogic.versusBefore("today", 1, 2.0));
        assertEquals("same as the 30 days before", StatsLogic.versusBefore("30d", 4, 4.0));
        assertEquals("5\u00d7 the 7 days before", StatsLogic.versusBefore("7d", 20, 4.0));
        assertNull(StatsLogic.versusBefore("7d", 3, 0.0));
        assertNull(StatsLogic.versusBefore("7d", 3, null));
        assertNull(StatsLogic.versusBefore("all", 3, 1.0));
    }

    @Test
    public void totalsVersusFallsBackToTokensWhenNothingIsPriced() throws Exception {
        List<StatsTotals.Agent> priced = Arrays.asList(
            agent("{\"source\":\"omp\",\"available\":true,\"requests\":1,\"cost\":6,\"tokens\":10,\"before\":{\"cost\":4,\"tokens\":10}}"),
            agent("{\"source\":\"agy\",\"available\":true,\"requests\":1,\"cost\":null,\"tokens\":50,\"before\":{\"cost\":null,\"tokens\":50}}"));
        assertEquals("Cost +50% vs the 7 days before", StatsLogic.totalsVersus(priced, "7d"));
        List<StatsTotals.Agent> unpriced = Arrays.asList(
            agent("{\"source\":\"agy\",\"available\":true,\"requests\":1,\"cost\":null,\"tokens\":30,\"before\":{\"cost\":null,\"tokens\":10}}"));
        assertEquals("Tokens 3\u00d7 the 7 days before", StatsLogic.totalsVersus(unpriced, "7d"));
        assertNull(StatsLogic.totalsVersus(Arrays.asList(agent("{\"source\":\"omp\",\"available\":true,\"cost\":1,\"tokens\":1}")), "7d"));
    }

    @Test
    public void sharesShowASliverAsLessThanOnePercent() {
        assertEquals("38%", StatsLogic.shareLabel(3.8, 10));
        assertEquals("<1%", StatsLogic.shareLabel(0.01, 10));
        assertNull(StatsLogic.shareLabel(0, 10));
        assertNull(StatsLogic.shareLabel(1, 0));
    }

    @Test
    public void restLabelNamesWhatTheListedRowsLeaveOutButNotFloatDust() {
        assertEquals("$4.00 40% in everything else", StatsLogic.restLabel(Arrays.asList(3.0, 3.0), 10, PaneHeadFormat::money));
        assertNull(StatsLogic.restLabel(Arrays.asList(0.1, 0.2), 0.30000000000000004, PaneHeadFormat::money));
    }

    @Test
    public void peakNamesTheLatestBarOnATieAndBarAtClampsToTheEnds() {
        List<StatsReport.Point> series = new ArrayList<>();
        for (String[] s : new String[][] {{"Dec 1", "5"}, {"Dec 2", "9"}, {"Dec 3", "9"}, {"Dec 4", "1"}}) {
            series.add(new StatsReport.Point(json(s[0], s[1])));
        }
        assertEquals("peak $9.00 on Dec 3", StatsLogic.peakLabel(series, true, PaneHeadFormat::money));
        assertEquals(0, StatsLogic.barAt(-30, 0, 100, 4));
        assertEquals(3, StatsLogic.barAt(500, 0, 100, 4));
        assertEquals(2, StatsLogic.barAt(60, 0, 100, 4));
        assertEquals(-1, StatsLogic.barAt(10, 0, 0, 4));
    }

    private static JSONObject json(String label, String cost) {
        try {
            return new JSONObject("{\"label\":\"" + label + "\",\"cost\":" + cost + ",\"tokens\":0,\"requests\":1}");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    public void folderLabelDropsTheDevelopPrefix() {
        assertEquals("em-pi", StatsLogic.folderLabel("-Develop-em-pi"));
        assertEquals("other", StatsLogic.folderLabel("other"));
    }
}
