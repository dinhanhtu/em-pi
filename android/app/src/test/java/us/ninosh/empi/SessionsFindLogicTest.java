package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class SessionsFindLogicTest {
    private static final String ANSWER = "{\"ok\":true,\"results\":["
        + "{\"id\":\"a1\",\"agent\":\"omp\",\"project\":\"em-pi\",\"title\":\"Fix it\",\"updated\":2000,"
        + "\"hits\":[{\"id\":\"m7\",\"at\":4096,\"snippet\":\"the Proximity lock\"},{\"id\":\"m9\",\"at\":9000,\"snippet\":\"proximity again\"}]}],"
        + "\"searched\":40,\"total\":120,\"partial\":true}";

    @Test
    public void anAnswerKeepsEachHitsMessageAndWhereItCanBeOpened() throws Exception {
        SessionsFindLogic.Found f = new SessionsFindLogic.Found(ANSWER);
        SessionsFindLogic.Result r = f.results.get(0);
        assertEquals("a1", r.id);
        assertEquals(2, r.hits.size());
        assertEquals("m9", r.hits.get(1).id);
        assertEquals(9000, r.hits.get(1).at);
    }

    @Test
    public void theNoteSaysHowFarBackItLookedAndWhenItStoppedShort() throws Exception {
        assertEquals("1 session with those words \u00b7 looked through 40 of the latest 120; pick one agent to go further", SessionsFindLogic.note(new SessionsFindLogic.Found(ANSWER)));
        String none = "{\"results\":[],\"searched\":30,\"total\":30,\"partial\":false}";
        assertEquals("No session has those words \u00b7 looked through the latest 30", SessionsFindLogic.note(new SessionsFindLogic.Found(none)));
    }

    @Test
    public void onlyWordsOfTheLengthTheServerTakesAreSent() {
        assertFalse(SessionsFindLogic.valid(" a "));
        assertTrue(SessionsFindLogic.valid(" ab "));
        assertTrue(SessionsFindLogic.valid("x".repeat(200)));
        assertFalse(SessionsFindLogic.valid("x".repeat(201)));
    }

    @Test
    public void anAgentScopeIsOnlyAskedForWhenOneIsPicked() {
        assertEquals("/api/search?q=lock", SessionsFindLogic.path("lock", "all"));
        assertEquals("/api/search?q=lock&agent=claude", SessionsFindLogic.path("lock", "claude"));
    }

    @Test
    public void everyOccurrenceIsMarkedWhateverItsCase() {
        List<int[]> m = SessionsFindLogic.marks("the Proximity lock, proximity", " PROXIMITY ");
        assertEquals(2, m.size());
        assertEquals(4, m.get(0)[0]);
        assertEquals(13, m.get(0)[1]);
        assertEquals(20, m.get(1)[0]);
        assertTrue(SessionsFindLogic.marks("anything", "  ").isEmpty());
    }
}
