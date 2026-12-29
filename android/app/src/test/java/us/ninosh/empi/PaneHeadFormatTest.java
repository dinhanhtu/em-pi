package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.util.List;

public class PaneHeadFormatTest {
    @Test
    public void countsReadShortAndPricesKeepTheirPrecision() {
        assertEquals("999", PaneHeadFormat.compact(999));
        assertEquals("1.5K", PaneHeadFormat.compact(1500));
        assertEquals("2K", PaneHeadFormat.compact(2000));
        assertEquals("570M", PaneHeadFormat.compact(570_000_000));
        assertEquals("$149", PaneHeadFormat.money(148.6));
        assertEquals("$3.20", PaneHeadFormat.money(3.2));
        assertEquals("$0.042", PaneHeadFormat.money(0.042));
        assertEquals("$0", PaneHeadFormat.money(0));
    }

    @Test
    public void taskAgeReadsHoursAndMinutesAndStaysEmptyUntilTheServerHasAStart() throws Exception {
        long now = 1_000_000_000_000L;
        assertEquals("task 2h 10m", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":" + (now - 130 * 60_000L) + "}"), now));
        assertEquals("task 3h", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":" + (now - 180 * 60_000L) + "}"), now));
        assertEquals("task 45m", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":" + (now - 45 * 60_000L) + "}"), now));
        assertEquals("task <1m", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":" + (now - 5_000L) + "}"), now));
        assertEquals("task 2d 5h", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":" + (now - 53 * 3_600_000L) + "}"), now));
        assertEquals("", PaneHeadFormat.taskAge(new JSONObject("{\"sessionStart\":null}"), now));
        assertEquals("", PaneHeadFormat.taskAge(new JSONObject("{}"), now));
    }

    @Test
    public void uptimeReadsTheServersProcessStartAndStaysEmptyWithoutOne() throws Exception {
        long now = 1_000_000_000_000L;
        assertEquals("up 5d 3h", PaneHeadFormat.uptime(new JSONObject("{\"startedAt\":" + (now - (5 * 24 + 3) * 3_600_000L) + "}"), now));
        assertEquals("up 12m", PaneHeadFormat.uptime(new JSONObject("{\"startedAt\":" + (now - 12 * 60_000L) + "}"), now));
        assertEquals("", PaneHeadFormat.uptime(new JSONObject("{\"startedAt\":null,\"sessionStart\":" + (now - 60_000L) + "}"), now));
        assertEquals("", PaneHeadFormat.uptime(new JSONObject("{}"), now));
    }

    @Test
    public void lastCommitIsAuthorAgeAndSubjectAndEmptyUntilTheServerHasOne() throws Exception {
        long now = 1_700_000_000_000L;
        long hours3 = now - 3L * 3600 * 1000;
        assertEquals("fix: the thing", PaneHeadFormat.lastCommit(new JSONObject("{\"branch\":\"main\",\"subject\":\"fix: the thing\"}"), now));
        assertEquals("Ada \u00b7 fix: the thing", PaneHeadFormat.lastCommit(new JSONObject("{\"branch\":\"main\",\"author\":\"Ada\",\"subject\":\"fix: the thing\"}"), now));
        assertEquals("Ada \u00b7 3h ago \u00b7 fix: the thing", PaneHeadFormat.lastCommit(new JSONObject("{\"author\":\"Ada\",\"at\":" + hours3 + ",\"subject\":\"fix: the thing\"}"), now));
        assertEquals("3h ago \u00b7 fix: the thing", PaneHeadFormat.lastCommit(new JSONObject("{\"author\":null,\"at\":" + hours3 + ",\"subject\":\"fix: the thing\"}"), now));
        assertEquals("Ada \u00b7 just now", PaneHeadFormat.lastCommit(new JSONObject("{\"author\":\"Ada\",\"at\":" + now + ",\"subject\":null}"), now));
        assertEquals("Ada", PaneHeadFormat.lastCommit(new JSONObject("{\"author\":\"Ada\",\"at\":null,\"subject\":null}"), now));
        String old = PaneHeadFormat.lastCommit(new JSONObject("{\"author\":\"Ada\",\"at\":" + (now - 90L * 24 * 3600 * 1000) + ",\"subject\":\"x\"}"), now);
        assertTrue(old, old.matches("Ada \u00b7 \\d{4}-\\d{2}-\\d{2} \u00b7 x"));
        assertEquals("", PaneHeadFormat.lastCommit(new JSONObject("{\"branch\":\"main\",\"subject\":null}"), now));
        assertEquals("", PaneHeadFormat.lastCommit(new JSONObject("{\"branch\":\"main\"}"), now));
        assertEquals("", PaneHeadFormat.lastCommit(null, now));
    }

    @Test
    public void messagesReadsAsAPluralCountAndIsEmptyWithoutOne() throws Exception {
        assertEquals("42 messages", PaneHeadFormat.messages(new JSONObject("{\"messages\":42}")));
        assertEquals("1 message", PaneHeadFormat.messages(new JSONObject("{\"messages\":1}")));
        assertEquals("1.2K messages", PaneHeadFormat.messages(new JSONObject("{\"messages\":1234}")));
        assertEquals("", PaneHeadFormat.messages(new JSONObject("{\"messages\":null}")));
        assertEquals("", PaneHeadFormat.messages(new JSONObject("{}")));
    }

    @Test
    public void accountIsTheEmailWithoutItsOrganisationAndEmptyWithoutOne() throws Exception {
        assertEquals("me@x.com", PaneHeadFormat.account(new JSONObject("{\"account\":\"me@x.com\"}")));
        assertEquals("me@x.com", PaneHeadFormat.account(new JSONObject("{\"account\":\"me@x.com (Acme Ltd)\"}")));
        assertEquals("", PaneHeadFormat.account(new JSONObject("{\"account\":null}")));
        assertEquals("", PaneHeadFormat.account(new JSONObject("{\"account\":\"  \"}")));
        assertEquals("", PaneHeadFormat.account(new JSONObject("{}")));
    }

    @Test
    public void hostIsTheMachineNameAndEmptyWhenTheServerHasNone() throws Exception {
        assertEquals("travis", PaneHeadFormat.host(new JSONObject("{\"host\":\"travis\"}")));
        assertEquals("", PaneHeadFormat.host(new JSONObject("{\"host\":null}")));
        assertEquals("", PaneHeadFormat.host(new JSONObject("{}")));
    }

    @Test
    public void sessionIdIsItsFirstEightCharactersAndEmptyWithoutOne() throws Exception {
        assertEquals("07449502", PaneHeadFormat.sessionId(new JSONObject("{\"sessionId\":\"07449502-da68-465c-bae2-ae1b4a49d3ce\"}")));
        assertEquals("abc", PaneHeadFormat.sessionId(new JSONObject("{\"sessionId\":\"abc\"}")));
        assertEquals("", PaneHeadFormat.sessionId(new JSONObject("{\"sessionId\":null}")));
        assertEquals("", PaneHeadFormat.sessionId(new JSONObject("{}")));
    }

    @Test
    public void lastToolIsTheNameAndEmptyWhenTheServerHasNone() throws Exception {
        assertEquals("edit", PaneHeadFormat.lastTool(new JSONObject("{\"lastTool\":\"edit\"}")));
        assertEquals("", PaneHeadFormat.lastTool(new JSONObject("{\"lastTool\":null}")));
        assertEquals("", PaneHeadFormat.lastTool(new JSONObject("{}")));
    }

    @Test
    public void cardModelIsTheShortNameAndEmptyWithoutOne() throws Exception {
        assertEquals("sonnet-5-5", PaneHeadFormat.cardModel(new JSONObject("{\"model\":\"claude-sonnet-5-5\",\"tokens\":1}")));
        assertEquals("", PaneHeadFormat.cardModel(new JSONObject("{\"model\":null}")));
        assertEquals("", PaneHeadFormat.cardModel(new JSONObject("{\"tokens\":1}").optJSONObject("none")));
    }

    @Test
    public void subAgentsCountTheListedRowsAndHowManyAreWorking() throws Exception {
        String two = "{\"subs\":[{\"id\":\"a\",\"name\":\"scout\",\"working\":true,\"parent\":null},{\"id\":\"b\",\"name\":\"task\",\"working\":false,\"parent\":null}]}";
        assertEquals("2 sub-agents, 1 working", PaneHeadFormat.subAgents(new JSONObject(two)));
        assertEquals("1 sub-agent", PaneHeadFormat.subAgents(new JSONObject("{\"subs\":[{\"id\":\"a\",\"name\":\"x\",\"working\":false,\"parent\":null}]}")));
        assertEquals("", PaneHeadFormat.subAgents(new JSONObject("{\"subs\":[]}")));
        assertEquals("", PaneHeadFormat.subAgents(new JSONObject("{}")));
    }

    @Test
    public void toolCallsReadAsAShortCountAndStayEmptyUntilTheServerHasOne() throws Exception {
        assertEquals("128 tool calls", PaneHeadFormat.toolCalls(new JSONObject("{\"toolCalls\":128}")));
        assertEquals("1 tool call", PaneHeadFormat.toolCalls(new JSONObject("{\"toolCalls\":1}")));
        assertEquals("0 tool calls", PaneHeadFormat.toolCalls(new JSONObject("{\"toolCalls\":0}")));
        assertEquals("50.8K tool calls", PaneHeadFormat.toolCalls(new JSONObject("{\"toolCalls\":50802}")));
        assertEquals("", PaneHeadFormat.toolCalls(new JSONObject("{\"toolCalls\":null}")));
        assertEquals("", PaneHeadFormat.toolCalls(new JSONObject("{}")));
    }

    @Test
    public void gitLabelNamesADetachedHeadAndOmitsZeros() throws Exception {
        assertEquals("main", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"changed\":0,\"ahead\":0,\"behind\":0}")));
        assertEquals("main \u00b7 3 changed \u00b7 \u21912 \u21931", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"changed\":3,\"ahead\":2,\"behind\":1}")));
        assertEquals("detached abc123", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":null,\"head\":\"abc123\"}")));
        assertNull(PaneHeadFormat.gitLabel(null));
        assertEquals("main \u2192 origin/main \u00b7 3 changed \u00b7 \u21912", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":\"origin/main\",\"changed\":3,\"ahead\":2,\"behind\":0}"), true));
        assertEquals("main \u00b7 3 changed", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":\"origin/main\",\"changed\":3}")));
        assertEquals("main", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":null}"), true));
        assertEquals("main \u00b7 remote origin \u00b7 2 changed", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":null,\"changed\":2,\"remote\":{\"name\":\"origin\",\"url\":\"git@x:y\"}}"), true));
        assertEquals("main \u2192 origin/main \u00b7 up to date", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":\"origin/main\",\"remote\":{\"name\":\"origin\",\"url\":\"git@x:y\"}}"), true));
        assertEquals("main \u2192 origin/main \u00b7 1 changed \u00b7 up to date", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":\"origin/main\",\"changed\":1,\"ahead\":0,\"behind\":0}"), true));
        assertEquals("main \u2192 origin/main \u00b7 \u21931", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":\"origin/main\",\"behind\":1}"), true));
        assertEquals("main", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":\"main\",\"upstream\":null,\"remote\":null}"), true));
        assertEquals("detached abc123", PaneHeadFormat.gitLabel(new JSONObject("{\"branch\":null,\"head\":\"abc123\",\"upstream\":\"origin/main\"}"), true));
    }

    @Test
    public void folderShowsTheHomeAsATildeAndTrimsATrailingSlash() {
        assertEquals("~/Develop/em-pi", PaneHeadFormat.folder("/home/travis/Develop/em-pi"));
        assertEquals("~", PaneHeadFormat.folder("/home/travis"));
        assertEquals("~/x", PaneHeadFormat.folder("/Users/ann/x/"));
        assertEquals("/srv/app", PaneHeadFormat.folder("/srv/app"));
        assertEquals("~/a", PaneHeadFormat.folder("/home/travis/a"));
        assertEquals("/", PaneHeadFormat.folder("/"));
        assertEquals("", PaneHeadFormat.folder(null));
        assertEquals("", PaneHeadFormat.folder(""));
    }

    @Test
    public void contextToneTurnsWarnAt70AndBadAt90() throws Exception {
        PaneHeadFormat.Part a = PaneHeadFormat.cardContext(new JSONObject("{\"tokens\":250,\"window\":1000}"));
        assertEquals("context 25%", a.text);
        assertEquals(PaneHeadFormat.OK, a.tone);
        assertEquals(PaneHeadFormat.WARN, PaneHeadFormat.cardContext(new JSONObject("{\"tokens\":700,\"window\":1000}")).tone);
        assertEquals(PaneHeadFormat.BAD, PaneHeadFormat.cardContext(new JSONObject("{\"tokens\":950,\"window\":1000}")).tone);
        assertEquals("context 182K", PaneHeadFormat.cardContext(new JSONObject("{\"tokens\":182000,\"window\":null}")).text);
        assertEquals("142K of 1M \u00b7 14%", PaneHeadFormat.contextLabel(new JSONObject("{\"tokens\":142000,\"window\":1000000}")));
    }

    @Test
    public void totalsLeaveOutTheCacheWhenTheSplitIsMissing() throws Exception {
        assertEquals("1.5K tokens", PaneHeadFormat.totalsLabel(new JSONObject("{\"cost\":null,\"tokens\":1500}")));
        assertEquals("", PaneHeadFormat.tokenSplit(new JSONObject("{\"tokens\":1500}")));
        assertEquals("in 100 \u00b7 out 50", PaneHeadFormat.tokenSplit(new JSONObject("{\"tokens\":150,\"input\":100,\"output\":50}")));
        assertEquals("sonnet-4-6", PaneHeadFormat.shortModel("anthropic/claude-sonnet-4-6-20250929"));
    }

    @Test
    public void nameProblemsUseTheServersWords() {
        assertNull(PaneHeadName.problem("  fine  "));
        assertNull(PaneHeadName.problem(""));
        assertEquals(PaneHeadName.BAD_NAME, PaneHeadName.problem("x".repeat(41)));
        assertEquals(PaneHeadName.BAD_NAME, PaneHeadName.problem("a\u0007b"));
    }

    @Test
    public void actionsSummaryListsOnlyWhatTheCardOffers() {
        assertEquals("Pin \u00b7 Name \u00b7 Remove", PaneHeadActions.summaryLabel(false, false, false, false, false, false));
        assertEquals("Pinned \u00b7 Rename \u00b7 Sharing \u00b7 Expand \u00b7 Close", PaneHeadActions.summaryLabel(true, true, true, true, true, true));
    }

    @Test
    public void autopilotWaitAndNote() throws Exception {
        assertEquals("Autopilot answers in 1:05 unless you do", PaneHeadNotes.waitText(65));
        assertEquals("Autopilot is looking at it", PaneHeadNotes.waitText(0));
        assertEquals(0, PaneHeadNotes.secondsLeft(500, 900));
        assertEquals(2, PaneHeadNotes.secondsLeft(1500, 0));
        String note = PaneHeadNotes.noteText(new JSONObject("{\"action\":\"left\",\"why\":\"risky\",\"at\":0}"), 0);
        assertTrue(note.startsWith("Autopilot left it for you: risky \u00b7 "));
        assertTrue(PaneHeadNotes.noteText(new JSONObject("{\"action\":\"x\",\"at\":0}"), 0).startsWith("Autopilot: no longer waiting for you"));
    }

    @Test
    public void barsClampToTheWindowAndOldOnesDropOut() throws Exception {
        long now = 100 * 60_000L;
        JSONArray segs = new JSONArray("[{\"from\":" + (now - 60 * 60_000L) + ",\"to\":" + (now - 40 * 60_000L) + ",\"s\":\"idle\"},"
                + "{\"from\":" + (now - 40 * 60_000L) + ",\"to\":" + (now - 10 * 60_000L) + ",\"s\":\"working\"},"
                + "{\"from\":" + (now - 1000) + ",\"to\":" + now + ",\"s\":\"waiting\"}]");
        List<PaneHeadBars.Bar> bars = PaneHeadBars.bars(segs, now);
        assertEquals(2, bars.size());
        assertEquals("working", bars.get(0).status);
        assertEquals(0, bars.get(0).left, 0.001);
        assertTrue(bars.get(1).width >= 1.2);
        assertTrue(bars.get(1).left + bars.get(1).width <= 100.001);
    }

    @Test
    public void subAgentsShowTheirDepth() throws Exception {
        JSONArray subs = new JSONArray("[{\"id\":\"a\",\"name\":\"root\",\"parent\":null,\"working\":true},{\"id\":\"b\",\"name\":\"kid\",\"parent\":\"a\",\"working\":false}]");
        List<PaneHeadBars.Sub> rows = PaneHeadBars.subRows(subs);
        assertEquals(2, rows.size());
        assertEquals(0, rows.get(0).depth);
        assertEquals(1, rows.get(1).depth);
    }
}
