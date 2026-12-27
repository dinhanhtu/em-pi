package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;

public class StewardLogicTest {
    private static List<PaneInfo> panes(String... objects) throws JSONException {
        return PaneInfo.parse("[" + String.join(",", objects) + "]");
    }

    private static String pane(String id, String status, String extra) {
        return "{\"paneId\":\"" + id + "\",\"status\":\"" + status + "\",\"agent\":\"omp\",\"name\":\"" + "abcdefghi".charAt(Integer.parseInt(id.substring(1)) - 1) + "\"" + extra + "}";
    }

    @Test
    public void theDeskCountsOnlyAgentPanesAndSaysWhatIsWorthALook() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "attention", ""), pane("%2", "working", ",\"git\":{\"ahead\":2}"), pane("%3", "idle", ",\"context\":{\"tokens\":80,\"window\":100}"),
                "{\"paneId\":\"%9\",\"status\":\"attention\",\"agent\":null}");
        StewardLogic.Desk d = StewardLogic.deskGlance(list);
        assertEquals("1 needs you \u00b7 1 working \u00b7 1 idle", StewardLogic.deskSummary(d));
        assertEquals("1 with a full context \u00b7 1 not pushed", StewardLogic.deskHint(d));
        assertEquals("1 pane needs you: a. 1 working. Context is getting full in c. Not pushed yet: b.", StewardLogic.deskPlain(d));
        assertEquals("No agent panes", StewardLogic.deskSummary(StewardLogic.deskGlance(new ArrayList<>())));
    }

    @Test
    public void aContextWithoutAKnownWindowIsFullFrom200KTokens() throws JSONException {
        assertTrue(StewardLogic.contextFull(panes(pane("%1", "idle", ",\"context\":{\"tokens\":200000,\"window\":null}")).get(0)));
        assertFalse(StewardLogic.contextFull(panes(pane("%1", "idle", ",\"context\":{\"tokens\":199999,\"window\":null}")).get(0)));
        assertFalse(StewardLogic.contextFull(panes(pane("%1", "idle", "")).get(0)));
    }

    @Test
    public void openingTheAppSaysNothingAndOnlyAPaneThatStartedWaitingGetsAWord() throws JSONException {
        StewardLogic.Desk d = StewardLogic.deskGlance(panes(pane("%1", "attention", ""), pane("%2", "attention", "")));
        assertTrue(StewardLogic.newlyWaiting(null, d).isEmpty());
        List<PaneInfo> fresh = StewardLogic.newlyWaiting(new HashSet<>(Collections.singletonList("%1")), d);
        assertEquals(1, fresh.size());
        assertEquals("b needs you.", StewardLogic.needsSentence(fresh));
        assertEquals("a, b need you.", StewardLogic.needsSentence(d.waiting));
    }

    @Test
    public void aNeedIsWhatTheAgentSaidElseTheQuestionOnItsScreen() throws JSONException {
        assertEquals("Which one?", StewardLogic.needLine(panes(pane("%1", "attention", ",\"lastReply\":\"Which one?\"")).get(0)));
        assertEquals("Overwrite it?", StewardLogic.needLine(panes(pane("%1", "attention", ",\"preview\":\"x\\nOverwrite it?\\n> \"")).get(0)));
        assertEquals("tail", StewardLogic.needLine(panes(pane("%1", "attention", ",\"preview\":\"head\\n\\ntail\\n\"")).get(0)));
    }

    @Test
    public void dismissAllNeedsMoreThanOneCardLeft() {
        List<StewardJob.Send> sends = Arrays.asList(new StewardJob.Send("%1", "a", "x"), new StewardJob.Send("%2", "b", "y"));
        assertEquals(3, StewardLogic.cardsLeft(sends, Collections.singletonList("api"), new HashSet<>()).size());
        assertEquals(1, StewardLogic.cardsLeft(sends, Collections.singletonList("api"), new HashSet<>(Arrays.asList(StewardLogic.sendKey("%1"), StewardLogic.openKey("api")))).size());
    }

    @Test
    public void onlyTextThatOpensLikeACommandIsSentToTheTellRoute() {
        assertTrue(StewardTellLogic.opensLikeTell("tell raspberry to run the tests"));
        assertTrue(StewardTellLogic.opensLikeTell("  Please ask to @em-pi fix it"));
        assertTrue(StewardTellLogic.opensLikeTell("send to api: go"));
        assertFalse(StewardTellLogic.opensLikeTell("which pane first?"));
        assertFalse(StewardTellLogic.opensLikeTell("tell"));
        assertFalse(StewardTellLogic.opensLikeTell("I will tell them later"));
    }

    @Test
    public void aTellOutcomeSaysWhatWentThroughAndNothingWhenNothingDid() throws JSONException {
        StewardTellLogic.Result sent = new StewardTellLogic.Result(new JSONObject("{\"kind\":\"match\",\"name\":\"api\",\"text\":\"go\",\"sent\":true}"));
        assertEquals("Sent to api: go", StewardTellLogic.done(sent));
        assertNull(StewardTellLogic.done(new StewardTellLogic.Result(new JSONObject("{\"kind\":\"match\",\"name\":\"api\",\"sent\":false}"))));
        StewardTellLogic.Result start = new StewardTellLogic.Result(new JSONObject("{\"kind\":\"start\",\"project\":\"web\",\"text\":\"go\",\"sent\":false,\"reason\":\"no such folder\"}"));
        assertEquals("no such folder", StewardTellLogic.done(start));
        assertEquals("web has no agent running. Start omp there and send \"go\"?", StewardTellLogic.startQuestion(start));
    }

    @Test
    public void routedForwardDropsTheAddressingWordsAndEncodesThePane() throws JSONException {
        StewardRouteLogic.Proposal p = new StewardRouteLogic.Proposal(new JSONObject("{\"state\":\"proposed\",\"decision\":{\"do\":\"forward\",\"pane\":\"%12\",\"skip\":3}}"));
        StewardRouteLogic.Exec e = StewardRouteLogic.execRequest(p, "tell raspberry to run tests now");
        assertEquals("/api/panes/%2512/send", e.url);
        assertEquals("run tests now", e.body.getString("text"));
        assertEquals("only one word", StewardRouteLogic.dropWords("only one word", 3));
        assertEquals("a b", StewardRouteLogic.dropWords("  tell x  a b ", 2));
    }

    @Test
    public void aRoutedCallFillsItsPathAndKeepsTheOtherArgsInTheBody() throws JSONException {
        StewardRouteLogic.Proposal p = new StewardRouteLogic.Proposal(new JSONObject("{\"state\":\"proposed\",\"decision\":{\"do\":\"call\",\"tool\":\"POST /api/panes/:id/answer\",\"args\":{\"id\":\"%3\",\"choice\":\"1\"}}}"));
        StewardRouteLogic.Exec e = StewardRouteLogic.execRequest(p, "yes");
        assertEquals("POST", e.method);
        assertEquals("/api/panes/%253/answer", e.url);
        assertEquals("{\"choice\":\"1\"}", e.body.toString());
        assertNull(StewardRouteLogic.execRequest(new StewardRouteLogic.Proposal(new JSONObject("{\"state\":\"proposed\",\"decision\":{\"do\":\"call\",\"tool\":\"rm -rf\"}}")), "x"));
    }

    @Test
    public void aProposalForAPaneThatIsGoneTypesNothing() throws JSONException {
        StewardRouteLogic.Proposal p = new StewardRouteLogic.Proposal(new JSONObject("{\"state\":\"proposed\",\"decision\":{\"do\":\"forward\",\"pane\":\"%1\"}}"));
        assertEquals("That pane is gone. Nothing was sent.", StewardRouteLogic.refusalFor(p, Collections.singletonList("%2")));
        assertNull(StewardRouteLogic.refusalFor(p, Collections.singletonList("%1")));
    }

    @Test
    public void theRouterHealthLineHandlesAnUnprobedRouter() throws JSONException {
        assertEquals("router up \u00b7 p50 120 ms \u00b7 7 decisions collected", StewardRouteLogic.healthLine(new JSONObject("{\"up\":true,\"p50Ms\":120,\"rows\":7}")));
        assertEquals("router up \u00b7 p50 \u2014 ms \u00b7 0 decisions collected", StewardRouteLogic.healthLine(new JSONObject("{\"up\":true,\"p50Ms\":null}")));
        assertEquals("router down (not probed)", StewardRouteLogic.healthLine(new JSONObject("{\"up\":false,\"lastError\":null}")));
    }

    @Test
    public void atMatchesRankPrefixesThenOpenThenGitAndSkipNestedAndCompleteNames() {
        List<StewardAtProjects.Project> all = Arrays.asList(
                new StewardAtProjects.Project("em-pi", true, 0), new StewardAtProjects.Project("empty", false, 0), new StewardAtProjects.Project("the-em", true, 2),
                new StewardAtProjects.Project("em/sub", true, 0), new StewardAtProjects.Project("other", true, 0));
        List<StewardAtProjects.Project> m = StewardAtProjects.matches(all, "em");
        assertEquals(Arrays.asList("em-pi", "empty", "the-em"), names(m));
        assertTrue(StewardAtProjects.matches(all, "em-pi").isEmpty());
        List<StewardAtProjects.Project> two = Arrays.asList(new StewardAtProjects.Project("ab", true, 0), new StewardAtProjects.Project("ac", false, 1));
        assertEquals(Arrays.asList("ac", "ab"), names(StewardAtProjects.matches(two, "a")));
    }

    private static List<String> names(List<StewardAtProjects.Project> list) {
        List<String> out = new ArrayList<>();
        for (StewardAtProjects.Project p : list) out.add(p.name);
        return out;
    }

    @Test
    public void theTrailingAtIsFinishedAndAnEmailIsNotAnAt() {
        assertEquals("", StewardAtProjects.prefix("ask to @"));
        assertEquals("em", StewardAtProjects.prefix("@em"));
        assertNull(StewardAtProjects.prefix("me@example.com"));
        assertNull(StewardAtProjects.prefix("@em done"));
        assertEquals("ask to @em-pi ", StewardAtProjects.complete("ask to @em", "em-pi"));
    }
}
