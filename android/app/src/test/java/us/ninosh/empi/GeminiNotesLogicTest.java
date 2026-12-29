package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class GeminiNotesLogicTest {
    private static final long HOUR = 3_600_000L;

    @Test
    public void parseSplitsTheTitleFromTheBodyAndStripsTheAutomaticMarker() throws Exception {
        List<GeminiNotesLogic.Note> l = GeminiNotesLogic.parse("{\"ok\":true,\"unread\":2,\"notes\":["
            + "{\"id\":\"1-a.json\",\"at\":5,\"paneId\":\"%1\",\"project\":\"em-pi\",\"text\":\"(automatic) omp has 12 zombies\\nparent: bash\\nkill it\",\"read\":false},"
            + "{\"id\":\"read/2-b.json\",\"at\":4,\"paneId\":null,\"project\":null,\"text\":\"done\",\"read\":true}]}");
        GeminiNotesLogic.Note a = l.get(0);
        assertTrue(a.automatic);
        assertEquals("omp has 12 zombies", a.title);
        assertEquals("parent: bash\nkill it", a.body);
        assertEquals("%1", a.paneId);
        GeminiNotesLogic.Note b = l.get(1);
        assertFalse(b.automatic);
        assertEquals("", b.body);
        assertNull(b.paneId);
        assertNull(b.project);
    }

    @Test
    public void sideKeepsTheServersOrderWithinEachHalf() throws Exception {
        List<GeminiNotesLogic.Note> l = GeminiNotesLogic.parse("{\"notes\":["
            + "{\"id\":\"a\",\"at\":9,\"text\":\"x\",\"read\":false,\"paneId\":null,\"project\":null},"
            + "{\"id\":\"b\",\"at\":8,\"text\":\"y\",\"read\":true,\"paneId\":null,\"project\":null},"
            + "{\"id\":\"c\",\"at\":7,\"text\":\"z\",\"read\":false,\"paneId\":null,\"project\":null}]}");
        assertEquals("a", GeminiNotesLogic.side(l, false).get(0).id);
        assertEquals("c", GeminiNotesLogic.side(l, false).get(1).id);
        assertEquals("b", GeminiNotesLogic.side(l, true).get(0).id);
    }

    @Test
    public void theChipShowsHowManyNotesWaitAndNothingWhenNone() {
        assertEquals(3, GeminiNotesLogic.waiting("{\"ok\":true,\"unread\":3}"));
        assertEquals(-1, GeminiNotesLogic.waiting("<html>login</html>"));
        assertEquals("Gemini", GeminiNotesLogic.chipLabel(0));
        assertEquals("Gemini \u00b7 3", GeminiNotesLogic.chipLabel(3));
        assertEquals("Gemini \u00b7 99+", GeminiNotesLogic.chipLabel(140));
    }

    @Test
    public void changingANoteSendsItsIdAsJson() throws Exception {
        assertEquals("a/b\"c", new org.json.JSONObject(GeminiNotesLogic.idBody("a/b\"c")).getString("id"));
    }

    @Test
    public void deletingTogetherNamesEveryNoteOnScreen() throws Exception {
        java.util.List<GeminiNotesLogic.Note> l = GeminiNotesLogic.parse("{\"ok\":true,\"unread\":0,\"notes\":["
            + "{\"id\":\"read/a.json\",\"at\":9,\"text\":\"x\",\"read\":true,\"paneId\":null,\"project\":null},"
            + "{\"id\":\"read/b\\\"c.json\",\"at\":8,\"text\":\"y\",\"read\":true,\"paneId\":null,\"project\":null}]}");
        org.json.JSONArray ids = new org.json.JSONObject(GeminiNotesLogic.idsBody(l)).getJSONArray("ids");
        assertEquals(2, ids.length());
        assertEquals("read/a.json", ids.getString(0));
        assertEquals("read/b\"c.json", ids.getString(1));
    }

    @Test
    public void aDeleteAnswerCarriesTheUndoIdAndHowManyWereTaken() throws Exception {
        assertEquals("1700-ab12cd34", GeminiNotesLogic.undoId("{\"ok\":true,\"undo\":\"1700-ab12cd34\"}"));
        assertEquals(null, GeminiNotesLogic.undoId("{\"ok\":true,\"removed\":0}"));
        assertEquals(null, GeminiNotesLogic.undoId("<html>login</html>"));
        assertEquals(3, GeminiNotesLogic.removed("{\"ok\":true,\"removed\":3,\"undo\":\"x\"}"));
        assertEquals(1, GeminiNotesLogic.removed("{\"ok\":true,\"undo\":\"x\"}"));
        assertEquals("Deleted 1 note", GeminiNotesLogic.deletedLabel(1));
        assertEquals("Deleted 4 notes", GeminiNotesLogic.deletedLabel(4));
        assertEquals("a\"b", new org.json.JSONObject(GeminiNotesLogic.undoBody("a\"b")).getString("undo"));
    }

    @Test
    public void subNamesTheProjectAndHowLongAWaitingNoteHasWaited() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note n = new GeminiNotesLogic.Note("a", 99 * HOUR, null, "em-pi", "t", false, 0);
        assertEquals("em-pi \u00b7 waiting 1h", GeminiNotesLogic.sub(n, now));
        assertEquals("no project \u00b7 waiting 1h", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("a", 99 * HOUR, null, null, "t", false, 0), now));
        assertEquals("em-pi \u00b7 waiting 5m", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("a", now - 5 * 60_000L, null, "em-pi", "t", false, 0), now));
        assertEquals("em-pi \u00b7 waiting 2d", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("a", now - 49 * HOUR, null, "em-pi", "t", false, 0), now));
        assertEquals("em-pi \u00b7 just arrived", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("a", now - 20_000L, null, "em-pi", "t", false, 0), now));
    }

    @Test
    public void parseReadsWhenAReadNoteWasRead() throws Exception {
        List<GeminiNotesLogic.Note> l = GeminiNotesLogic.parse("{\"notes\":["
                + "{\"id\":\"read/a.json\",\"at\":5,\"paneId\":null,\"project\":null,\"text\":\"x\",\"read\":true,\"readAt\":9000},"
                + "{\"id\":\"b.json\",\"at\":6,\"paneId\":null,\"project\":null,\"text\":\"y\",\"read\":false,\"readAt\":null}]}");
        assertEquals(9000L, l.get(0).readAt);
        assertEquals(0L, l.get(1).readAt);
    }

    @Test
    public void readStampShowsTheClockTodayAndTheDayOrDateBefore() {
        java.util.TimeZone sgt = java.util.TimeZone.getTimeZone("Asia/Singapore");
        java.util.Locale uk = java.util.Locale.UK;
        java.util.Calendar c = java.util.Calendar.getInstance(sgt, uk);
        c.clear();
        c.set(2026, java.util.Calendar.DECEMBER, 29, 15, 0, 0); // Tuesday
        long now = c.getTimeInMillis();
        java.util.function.BiFunction<Integer, int[], Long> at = (day, hm) -> {
            java.util.Calendar x = java.util.Calendar.getInstance(sgt, uk);
            x.clear();
            x.set(2026, java.util.Calendar.DECEMBER, day, hm[0], hm[1], 0);
            return x.getTimeInMillis();
        };
        assertEquals("Read 12:40", GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, at.apply(29, new int[] {12, 40})), now, sgt, uk));
        assertEquals("Read 00:05", GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, at.apply(29, new int[] {0, 5})), now, sgt, uk));
        assertEquals("Read Mon 23:59", GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, at.apply(28, new int[] {23, 59})), now, sgt, uk));
        assertEquals("Read Wed 09:00", GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, at.apply(23, new int[] {9, 0})), now, sgt, uk));
        assertEquals("Read 22 Dec 09:00", GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, at.apply(22, new int[] {9, 0})), now, sgt, uk));
        assertNull(GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("a", 1, null, null, "t", false, 0), now, sgt, uk));
        assertNull(GeminiNotesLogic.readStamp(new GeminiNotesLogic.Note("read/a", 1, null, null, "t", true, 0), now, sgt, uk));
    }

    @Test
    public void waitingTotalCountsTheNotesAndNamesTheOldestWait() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("a", now - 5 * 60_000L, null, null, "a", false, 0);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("b", now - 49 * HOUR, null, null, "b", false, 0);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("c", now - 20_000L, null, null, "c", false, 0);
        assertEquals("3 notes \u00b7 oldest 2d \u00b7 newest <1m", GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(a, b, c), now).text());
        assertEquals("2 notes \u00b7 oldest 5m \u00b7 newest <1m", GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(c, a), now).text());
        assertEquals("2 notes \u00b7 oldest 2d \u00b7 newest 5m", GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(a, b), now).text());
        assertEquals("1 note \u00b7 oldest <1m", GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(c), now).text());
        assertEquals("0 notes", GeminiNotesLogic.waitingTotal(java.util.Collections.<GeminiNotesLogic.Note>emptyList(), now).text());
    }

    @Test
    public void readTotalCountsTheNotesAndNamesTheOldestAndNewestReadTime() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("read/a", 1, null, null, "a", true, now - 5 * 60_000L);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("read/b", 1, null, null, "b", true, now - 49 * HOUR);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("read/c", 1, null, null, "c", true, now - 20_000L);
        GeminiNotesLogic.Note old = new GeminiNotesLogic.Note("read/d", 1, null, null, "d", true, 0);
        assertEquals("3 notes \u00b7 oldest read 2d \u00b7 newest read <1m", GeminiNotesLogic.readTotal(java.util.Arrays.asList(a, b, c), now).text());
        assertEquals("2 notes \u00b7 oldest read 2d \u00b7 newest read 5m", GeminiNotesLogic.readTotal(java.util.Arrays.asList(a, b), now).text());
        assertEquals("1 note \u00b7 oldest read 5m", GeminiNotesLogic.readTotal(java.util.Arrays.asList(a), now).text());
        assertEquals("2 notes \u00b7 oldest read 5m", GeminiNotesLogic.readTotal(java.util.Arrays.asList(old, a), now).text());
        assertEquals("1 note", GeminiNotesLogic.readTotal(java.util.Arrays.asList(old), now).text());
    }

    @Test
    public void newestAgeIsTheAgeOfTheLatestWrittenOrReadNoteAndNullWithoutATime() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("a", now - 5 * 60_000L, null, null, "a", false, 0);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("b", now - 49 * HOUR, null, null, "b", false, 0);
        assertEquals("5m", GeminiNotesLogic.newestAge(java.util.Arrays.asList(b, a), false, now));
        assertNull(GeminiNotesLogic.newestAge(java.util.Collections.<GeminiNotesLogic.Note>emptyList(), false, now));
        GeminiNotesLogic.Note r1 = new GeminiNotesLogic.Note("read/1", now, null, null, "1", true, now - 3 * HOUR);
        GeminiNotesLogic.Note r0 = new GeminiNotesLogic.Note("read/0", now - 60_000L, null, null, "0", true, 0);
        assertEquals("3h", GeminiNotesLogic.newestAge(java.util.Arrays.asList(r0, r1), true, now));
        assertEquals("<1m", GeminiNotesLogic.newestAge(java.util.Arrays.asList(r0, r1), false, now));
        assertNull(GeminiNotesLogic.newestAge(java.util.Arrays.asList(r0), true, now));
    }

    @Test
    public void pillLabelAddsHowLongAgoTheNewestNoteWasWrittenOrRead() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("a", now - 5 * 60_000L, null, null, "a", false, 0);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("b", now - 49 * HOUR, null, null, "b", false, 0);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("c", now - 20_000L, null, null, "c", false, 0);
        assertEquals("Waiting \u00b7 3 \u00b7 2d\u2013<1m", GeminiNotesLogic.pillLabel("Waiting", java.util.Arrays.asList(a, b, c), false, now));
        assertEquals("Waiting \u00b7 2 \u00b7 2d\u20135m", GeminiNotesLogic.pillLabel("Waiting", java.util.Arrays.asList(b, a), false, now));
        assertEquals("Waiting \u00b7 1 \u00b7 5m", GeminiNotesLogic.pillLabel("Waiting", java.util.Arrays.asList(a), false, now));
        assertEquals("Waiting \u00b7 0", GeminiNotesLogic.pillLabel("Waiting", java.util.Collections.<GeminiNotesLogic.Note>emptyList(), false, now));
        GeminiNotesLogic.Note r1 = new GeminiNotesLogic.Note("read/1", now, null, null, "1", true, now - 3 * HOUR);
        GeminiNotesLogic.Note r2 = new GeminiNotesLogic.Note("read/2", now, null, null, "2", true, now - 26 * HOUR);
        GeminiNotesLogic.Note r0 = new GeminiNotesLogic.Note("read/0", now, null, null, "0", true, 0);
        assertEquals("Read \u00b7 3 \u00b7 1d\u20133h", GeminiNotesLogic.pillLabel("Read", java.util.Arrays.asList(r2, r0, r1), true, now));
        assertEquals("Read \u00b7 1", GeminiNotesLogic.pillLabel("Read", java.util.Arrays.asList(r0), true, now));
    }

    @Test
    public void totalsPointAtTheOldestAndNewestNoteSoTheScreenCanJumpToThem() {
        long now = 100 * HOUR;
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("a", now - 5 * 60_000L, null, null, "a", false, 0);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("b", now - 49 * HOUR, null, null, "b", false, 0);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("c", now - 20_000L, null, null, "c", false, 0);
        GeminiNotesLogic.Total t = GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(a, b, c), now);
        assertEquals("oldest 2d", t.oldestLabel);
        assertEquals("newest <1m", t.newestLabel);
        assertSame(b, t.oldest);
        assertSame(c, t.newest);
        GeminiNotesLogic.Total same = GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(a, a2(now)), now);
        assertNotSame(same.oldest, same.newest);
        assertNull(GeminiNotesLogic.waitingTotal(java.util.Arrays.asList(a), now).newest);
        GeminiNotesLogic.Note r1 = new GeminiNotesLogic.Note("read/1", 1, null, null, "1", true, now - 3 * HOUR);
        GeminiNotesLogic.Note r2 = new GeminiNotesLogic.Note("read/2", 1, null, null, "2", true, now - 60_000L);
        GeminiNotesLogic.Note r0 = new GeminiNotesLogic.Note("read/0", 1, null, null, "0", true, 0);
        GeminiNotesLogic.Total r = GeminiNotesLogic.readTotal(java.util.Arrays.asList(r2, r0, r1), now);
        assertSame(r1, r.oldest);
        assertSame(r2, r.newest);
    }

    private static GeminiNotesLogic.Note a2(long now) {
        return new GeminiNotesLogic.Note("a2", now - 5 * 60_000L, null, null, "a2", false, 0);
    }

    @Test
    public void longestWaitingFirstPutsTheEarliestWrittenNoteFirstAndKeepsTiesInOrder() {
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("a", 300, null, null, "a", false, 0);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("b", 100, null, null, "b", false, 0);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("c", 200, null, null, "c", false, 0);
        GeminiNotesLogic.Note d = new GeminiNotesLogic.Note("d", 100, null, null, "d", false, 0);
        List<GeminiNotesLogic.Note> in = java.util.Arrays.asList(a, b, c, d);
        List<GeminiNotesLogic.Note> out = GeminiNotesLogic.longestWaitingFirst(in);
        assertEquals(java.util.Arrays.asList(b, d, c, a), out);
        assertEquals(java.util.Arrays.asList(a, b, c, d), in);
    }

    @Test
    public void byReadTimePutsTheNoteReadLastFirstAndUnknownTimesLast() {
        GeminiNotesLogic.Note a = new GeminiNotesLogic.Note("read/a", 9, null, null, "a", true, 100);
        GeminiNotesLogic.Note b = new GeminiNotesLogic.Note("read/b", 8, null, null, "b", true, 300);
        GeminiNotesLogic.Note c = new GeminiNotesLogic.Note("read/c", 7, null, null, "c", true, 0);
        GeminiNotesLogic.Note d = new GeminiNotesLogic.Note("read/d", 6, null, null, "d", true, 0);
        List<GeminiNotesLogic.Note> sorted = GeminiNotesLogic.byReadTime(java.util.Arrays.asList(a, c, b, d));
        assertEquals(java.util.Arrays.asList("read/b", "read/a", "read/c", "read/d"), java.util.Arrays.asList(sorted.get(0).id, sorted.get(1).id, sorted.get(2).id, sorted.get(3).id));
    }

    @Test
    public void aReadNoteAlsoSaysHowLongAgoGeminiReadIt() {
        long now = 100 * HOUR;
        assertEquals("em-pi \u00b7 5h ago \u00b7 read 1h ago", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("read/a", 95 * HOUR, null, "em-pi", "t", true, 99 * HOUR), now));
        assertEquals("em-pi \u00b7 5h ago \u00b7 read just now", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("read/a", 95 * HOUR, null, "em-pi", "t", true, now), now));
        assertEquals("em-pi \u00b7 5h ago", GeminiNotesLogic.sub(new GeminiNotesLogic.Note("read/a", 95 * HOUR, null, "em-pi", "t", true, 0), now)); // an older server sends no readAt
    }
}
