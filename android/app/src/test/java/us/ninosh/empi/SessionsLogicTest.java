package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Calendar;
import java.util.List;
import java.util.Map;

public class SessionsLogicTest {
    private static final String LIST = "{\"ok\":true,\"sessions\":["
        + "{\"id\":\"a1\",\"agent\":\"omp\",\"project\":\"em-pi\",\"cwd\":\"/home/t/em-pi\",\"title\":\"Fix the Devices screen\",\"updated\":2000,\"size\":340000,\"cost\":1.2,\"tokens\":2100000,\"provider\":\"alibaba-token-plan\"},"
        + "{\"id\":\"b2\",\"agent\":\"claude\",\"project\":\"pcnode\",\"cwd\":\"/home/t/pcnode\",\"title\":\"Proximity lock\",\"routine\":\"nightly\",\"updated\":1000,\"size\":900},"
        + "{\"id\":\"c3\",\"project\":\"voice\",\"cwd\":\"/home/t/voice\",\"title\":\"Whisper bench\",\"updated\":500,\"size\":2097152,\"cost\":0.5,\"tokens\":10}]}";

    private static List<SessionsLogic.Session> rows() throws Exception {
        return SessionsLogic.parse(LIST);
    }

    @Test
    public void aSessionWithoutAnAgentIsOmpAndAlibabaIsAProviderFilter() throws Exception {
        List<SessionsLogic.Session> r = rows();
        assertEquals("omp", r.get(2).agent);
        assertEquals(2, SessionsLogic.count(r, "omp"));
        assertEquals(1, SessionsLogic.count(r, "alibaba"));
        assertEquals(3, SessionsLogic.count(r, "all"));
    }

    @Test
    public void filtersCombineAndEveryTypedWordMustMatchTitleProjectOrFolder() throws Exception {
        List<SessionsLogic.Session> r = rows();
        Map<String, SessionsLogic.Open> open = SessionsLogic.parseOpen("{\"sessions\":[{\"id\":\"c3\",\"paneId\":\"rx:1\",\"label\":\"main:2\"}]}");
        assertEquals(1, SessionsLogic.filter(r, "all", false, open, false, "", "devices em-pi").size());
        assertEquals(0, SessionsLogic.filter(r, "all", false, open, false, "", "devices pcnode").size());
        assertEquals("c3", SessionsLogic.filter(r, "all", true, open, false, "", "").get(0).id);
        assertEquals("b2", SessionsLogic.filter(r, "all", false, open, true, "", "").get(0).id);
        assertEquals(0, SessionsLogic.filter(r, "all", false, open, true, "weekly", "").size());
        assertEquals(2, SessionsLogic.filter(r, "omp", false, open, false, "", "").size());
    }

    @Test
    public void anEmptyOrFailedOpenAnswerMeansNothingIsMarkedOpen() throws Exception {
        assertTrue(SessionsLogic.parseOpen("").isEmpty());
        assertTrue(SessionsLogic.parseOpen(null).isEmpty());
    }

    @Test
    public void aStoredRoutineThatNoSessionNamesIsIgnored() throws Exception {
        assertEquals("nightly", SessionsLogic.validRoutine("nightly", SessionsLogic.routineNames(rows())));
        assertEquals("", SessionsLogic.validRoutine("gone", SessionsLogic.routineNames(rows())));
    }

    @Test
    public void cappedWhenAShownAgentFilledItsLimit() throws Exception {
        List<SessionsLogic.Session> r = rows();
        assertTrue(SessionsLogic.capped(r, r, 2));
        assertFalse(SessionsLogic.capped(r, r, 3));
        assertFalse(SessionsLogic.capped(SessionsLogic.filter(r, "claude", false, java.util.Collections.emptyMap(), false, "", ""), r, 2));
    }

    @Test
    public void totalsSayWhenAgyHasNoPriceAndWhenTheListIsCut() throws Exception {
        List<SessionsLogic.Session> r = rows();
        assertTrue(SessionsLogic.totals(r.subList(0, 1), 0).startsWith("1 session \u00b7 $1.20"));
        assertTrue(SessionsLogic.totals(r, 100).endsWith("latest 100 per agent"));
        String agy = SessionsLogic.totals(SessionsLogic.parse("{\"sessions\":[{\"id\":\"x\",\"agent\":\"agy\",\"updated\":1}]}"), 0);
        assertTrue(agy, agy.contains("no price"));
    }

    @Test
    public void sizeIsInMegabytesFromOneAndNeverBelowOneKilobyte() {
        assertEquals("2.0 MB", SessionsLogic.sizeLabel(2097152));
        assertEquals("340 KB", SessionsLogic.sizeLabel(348160));
        assertEquals("1 KB", SessionsLogic.sizeLabel(900));
    }

    @Test
    public void aDayHeadingStartsEachNewDayOnly() throws Exception {
        Calendar noon = Calendar.getInstance();
        noon.set(2026, Calendar.DECEMBER, 20, 12, 0, 0);
        long now = noon.getTimeInMillis();
        String json = "{\"sessions\":[{\"id\":\"n1\",\"updated\":" + now + "},{\"id\":\"n2\",\"updated\":" + (now - 60000) + "},{\"id\":\"y1\",\"updated\":" + (now - 86400000L) + "}]}";
        Map<String, String> h = SessionsLogic.dayHeadings(SessionsLogic.parse(json), now);
        assertEquals(2, h.size());
        assertEquals("Today", h.get("n1"));
        assertEquals("Yesterday", h.get("y1"));
    }

    @Test
    public void aSessionPageGivesItsSubAgentsNestedAndNoneWhenAbsent() throws Exception {
        String page = "{\"ok\":true,\"entries\":[],\"children\":[{\"id\":\"k1\",\"agentName\":\"explore\",\"title\":\"Find it\",\"updated\":1000,\"children\":[{\"id\":\"k2\",\"title\":\"Deeper\",\"updated\":900}]}]}";
        List<PaneTxSubs.Row> rows = PaneTxSubs.rows(SessionsLogic.subAgents(page), true, 2000);
        assertEquals(2, rows.size());
        assertEquals("explore", rows.get(0).agentName);
        assertEquals(1, rows.get(1).depth);
        assertEquals(0, SessionsLogic.subAgents("{\"ok\":true,\"entries\":[]}").length());
    }

    @Test
    public void anEmptyFoldSaysWhetherNoneRanOrOnlyOlderOnes() {
        assertEquals("No sub-agents.", SessionsLogic.noSubsNote(0, 0));
        assertEquals("No sub-agents in 3 days.", SessionsLogic.noSubsNote(0, 4));
        assertEquals("", SessionsLogic.noSubsNote(2, 4));
    }

    @Test
    public void aSubAgentRowSaysHowLongAgoItRan() throws Exception {
        long now = 10L * 3600 * 1000;
        String page = "{\"children\":[{\"id\":\"k1\",\"title\":\"a\",\"updated\":" + (now - 2 * 3600 * 1000) + "},{\"id\":\"k2\",\"title\":\"b\",\"updated\":" + (now - 1000) + "}]}";
        List<PaneTxSubs.Row> rows = PaneTxSubs.rows(SessionsLogic.subAgents(page), true, now);
        assertEquals("just now", PaneTxSubs.small(rows.get(0), now));
        assertTrue(PaneTxSubs.small(rows.get(1), now).startsWith("2h ago"));
    }

    @Test
    public void aPreviewTakesTheNewestPromptAndReplyAndSkipsToolsAndBlanks() throws Exception {
        String page = "{\"entries\":[{\"kind\":\"user\",\"text\":\"old\"},{\"kind\":\"user\",\"text\":\"fix it\"},{\"kind\":\"assistant\",\"text\":\"done\"},{\"kind\":\"tool\",\"text\":\"ls\"},{\"kind\":\"assistant\",\"text\":\"  \"}]}";
        String[] got = SessionsLogic.preview(page);
        assertEquals("fix it", got[0]);
        assertEquals("done", got[1]);
        assertEquals("", SessionsLogic.preview("{\"entries\":[{\"kind\":\"tool\",\"text\":\"x\"}]}")[0]);
        String long400 = "a".repeat(400);
        String clipped = SessionsLogic.preview("{\"entries\":[{\"kind\":\"user\",\"text\":\"" + long400 + "\"}]}")[0];
        assertEquals(321, clipped.length());
    }

    @Test
    public void aSubAgentTitleFindsItsSessionAndTheCardNamesWhichOne() throws Exception {
        List<SessionsLogic.Session> r = SessionsLogic.parse("{\"sessions\":[{\"id\":\"a1\",\"project\":\"em-pi\",\"cwd\":\"/h/em-pi\",\"title\":\"Fix Devices\","
            + "\"subTitles\":[\"Explore the QR encoder\",\"Review lint\"]},{\"id\":\"b2\",\"project\":\"voice\",\"cwd\":\"/h/voice\",\"title\":\"Whisper bench\"}]}");
        Map<String, SessionsLogic.Open> none = SessionsLogic.parseOpen("");
        assertEquals(1, SessionsLogic.filter(r, "all", false, none, false, "", "qr encoder").size());
        assertEquals(1, SessionsLogic.filter(r, "all", false, none, false, "", "devices qr").size());
        assertEquals(0, SessionsLogic.filter(r, "all", false, none, false, "", "whisper qr").size());
        assertEquals("Explore the QR encoder", SessionsLogic.subHit(r.get(0), "devices qr"));
        assertEquals("", SessionsLogic.subHit(r.get(0), "devices"));
        assertEquals("", SessionsLogic.subHit(r.get(0), ""));
        assertEquals("", SessionsLogic.subHit(r.get(1), "qr"));
    }
}
