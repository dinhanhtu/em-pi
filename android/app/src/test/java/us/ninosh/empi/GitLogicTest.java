package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.time.OffsetDateTime;
import java.util.List;

public class GitLogicTest {
    private static final String STATUS = "{\"ok\":true,\"repo\":{\"root\":\"/h/app\",\"name\":\"app\",\"branch\":\"main\",\"head\":\"abc1234\","
        + "\"upstream\":\"origin/main\",\"ahead\":2,\"behind\":1,\"files\":["
        + "{\"path\":\"a.ts\",\"index\":\"M\",\"worktree\":\"M\"},"
        + "{\"path\":\"new.ts\",\"from\":\"old.ts\",\"index\":\"R\",\"worktree\":\".\"},"
        + "{\"path\":\"notes.md\",\"index\":\"?\",\"worktree\":\"?\",\"untracked\":true},"
        + "{\"path\":\"clash.ts\",\"index\":\"U\",\"worktree\":\"U\",\"conflict\":true},"
        + "{\"path\":\"b.ts\",\"index\":\".\",\"worktree\":\"D\"}],"
        + "\"remotes\":[{\"name\":\"origin\",\"url\":\"git@h:a/app.git\"}],\"author\":{\"name\":\"Ann\",\"email\":\"ann@x.io\"}}}";

    @Test
    public void aFolderOutsideAnyRepositoryReadsAsNoRepo() throws Exception {
        assertNull(GitLogic.repo("{\"ok\":true,\"repo\":null}"));
    }

    @Test
    public void theRepositoryKeepsItsBranchRemotesAndAuthor() throws Exception {
        GitLogic.Repo r = GitLogic.repo(STATUS);
        assertEquals("app", r.name);
        assertEquals(5, r.files.size());
        assertEquals("origin: git@h:a/app.git", r.remotes.get(0));
        assertEquals("Ann <ann@x.io>", r.author);
        assertEquals("old.ts \u2192 new.ts", r.files.get(1).shown());
    }

    @Test
    public void aFileEditedOnBothSidesIsListedTwiceAndConflictsAndUntrackedStandApart() throws Exception {
        GitLogic.Sections s = GitLogic.sections(GitLogic.repo(STATUS).files);
        assertEquals(2, s.staged.size());
        assertEquals("a.ts", s.staged.get(0).path);
        assertEquals("new.ts", s.staged.get(1).path);
        assertEquals(2, s.changes.size());
        assertEquals("b.ts", s.changes.get(1).path);
        assertEquals(1, s.conflicts.size());
        assertEquals(1, s.untracked.size());
    }

    @Test
    public void filterMatchesPathPreviousNameAndStatusWordInAnyOrder() throws Exception {
        List<GitLogic.File> files = GitLogic.repo(STATUS).files;
        assertEquals(5, GitLogic.filter(files, "  ").size());
        assertEquals(1, GitLogic.filter(files, "OLD").size());
        assertEquals(1, GitLogic.filter(files, "deleted b").size());
        assertEquals(1, GitLogic.filter(files, "untracked").size());
        assertEquals(0, GitLogic.filter(files, "a.ts deleted").size());
    }

    @Test
    public void theBranchLineSaysWhereYouAreAndHowFarFromTheUpstream() throws Exception {
        assertEquals("main \u00b7 2 ahead, 1 behind of origin/main", GitLogic.branchLine(GitLogic.repo(STATUS)));
        String clean = STATUS.replace("\"ahead\":2,\"behind\":1", "\"ahead\":0,\"behind\":0");
        assertEquals("main \u00b7 up to date", GitLogic.branchLine(GitLogic.repo(clean)));
        String local = clean.replace("\"upstream\":\"origin/main\"", "\"upstream\":null");
        assertEquals("main", GitLogic.branchLine(GitLogic.repo(local)));
        String detached = local.replace("\"branch\":\"main\"", "\"branch\":null");
        assertEquals("detached at abc1234", GitLogic.branchLine(GitLogic.repo(detached)));
        assertEquals("no commits yet", GitLogic.branchLine(GitLogic.repo(detached.replace("\"head\":\"abc1234\"", "\"head\":null"))));
    }

    @Test
    public void paneIdsAndPathsAreEncodedIntoTheUrls() {
        assertEquals("/api/panes/%2512/git", GitLogic.base("%12"));
        assertEquals("/api/panes/rx%3Aabc123/git", GitLogic.base("rx:abc123"));
        assertEquals("/api/panes/%2512/git/diff?path=src%2Fmy%20file%26.ts&staged=1", GitLogic.diffPath("/api/panes/%2512/git", "src/my file&.ts", true));
        assertTrue(GitLogic.diffPath("/b", "x", false).endsWith("&staged=0"));
    }

    @Test
    public void requestBodiesCarryTheActionAndOnlyWhatItNeeds() throws Exception {
        assertEquals("stage-all", new JSONObject(GitLogic.simple("stage-all")).getString("action"));
        JSONObject stage = new JSONObject(GitLogic.paths("stage", "a b.ts"));
        assertEquals("a b.ts", stage.getJSONArray("paths").getString(0));
        JSONObject commit = new JSONObject(GitLogic.commit("  fix: it\n\nbody \n"));
        assertEquals("commit", commit.getString("action"));
        assertEquals("fix: it\n\nbody", commit.getString("message"));
        JSONObject sw = new JSONObject(GitLogic.branch("switch", " feat/x "));
        assertEquals("feat/x", sw.getString("branch"));
    }

    @Test
    public void anActionAnswerShowsGitsMessageElseTheNewCommit() {
        assertEquals("Committed 1a2b3c4", GitLogic.note("{\"ok\":true,\"commit\":\"1a2b3c4\"}"));
        assertEquals("Already up to date.", GitLogic.note("{\"ok\":true,\"message\":\" Already up to date.\\n\"}"));
        assertNull(GitLogic.note("{\"ok\":true}"));
        assertNull(GitLogic.note("not json"));
    }

    @Test
    public void aLogPageKeepsCommitsRefsAndWhetherThereIsMore() throws Exception {
        GitLog.Page page = new GitLog.Page("{\"commits\":[{\"hash\":\"h1\",\"short\":\"h1\",\"author\":\"Ann\",\"date\":\"2026-12-20T10:00:00+08:00\","
            + "\"refs\":[\"HEAD -> main\",\"origin/main\"],\"subject\":\"fix it\"}],\"more\":true}");
        assertEquals(1, page.commits.size());
        assertEquals(2, page.commits.get(0).refs.size());
        assertTrue(page.more);
        assertEquals("/b/log?skip=30&limit=30&q=a%20b", GitLog.page("/b", 30, new GitLogFilter(" a b ", "", "", "")));
        assertEquals("/b/log?skip=0&limit=30", GitLog.page("/b", 0, GitLogFilter.NONE));
    }

    @Test
    public void aLogFilterSendsPathAndDaysAndKeepsThemWhilePaging() {
        GitLogFilter f = new GitLogFilter("fix", " mobile/git log.ts ", "2026-12-01", "2026-12-31");
        assertEquals("/b/log?skip=30&limit=30&q=fix&path=mobile%2Fgit%20log.ts&since=2026-12-01&until=2026-12-31", GitLog.page("/b", 30, f));
        assertEquals("No commits match these filters.", f.none());
    }

    @Test
    public void aLogFilterWaitsForAWholeDayAndRefusesAnImpossibleOrReversedOne() {
        assertNull(new GitLogFilter("", "", "2026-1", "").problem());
        assertFalse(new GitLogFilter("", "", "2026-1", "").ready());
        assertTrue(new GitLogFilter("", "", "2026-12-01", "").ready());
        assertEquals("From must be a date like 2026-12-31.", new GitLogFilter("", "", "2026-02-31", "").problem());
        assertEquals("To must be a date like 2026-12-31.", new GitLogFilter("", "", "", "2026-13-01").problem());
        assertEquals("The first day is after the last day.", new GitLogFilter("", "", "2026-12-31", "2026-12-01").problem());
        assertTrue(new GitLogFilter("", "", "2026-12-01", "2026-12-01").ready());
    }

    @Test
    public void aCommitDetailKeepsItsBodyAndFilesAndTheDiffItsTruncation() throws Exception {
        GitLog.Detail d = new GitLog.Detail("{\"commit\":{\"hash\":\"h\",\"body\":\"why\",\"files\":[{\"path\":\"n\",\"from\":\"o\",\"status\":\"R\"},{\"path\":\"x\",\"status\":\"A\"}]}}");
        assertEquals("why", d.body);
        assertEquals("o \u2192 n", d.files.get(0).shown());
        assertEquals("A", d.files.get(1).status);
        assertEquals("/b/commit?hash=h&path=a%2Fb", GitLog.commitFile("/b", "h", "a/b"));
        GitLog.Diff diff = new GitLog.Diff("{\"diff\":\"@@ -1 +1 @@\",\"truncated\":true}");
        assertTrue(diff.truncated);
        assertFalse(new GitLog.Diff("{\"diff\":\"\"}").truncated);
    }

    @Test
    public void ageReadsAsTimeAgoWhenRecentAndAsTheDateWhenOld() {
        long now = OffsetDateTime.parse("2026-12-20T12:00:00+08:00").toInstant().toEpochMilli();
        assertEquals("3h ago", GitLog.age("2026-12-20T09:00:00+08:00", now));
        assertEquals("2026-01-05", GitLog.age("2026-01-05T09:00:00+08:00", now));
        assertEquals("", GitLog.age("garbage", now));
    }

    @Test
    public void anEmptyHistoryNamesTheSearchThatFoundNothing() {
        assertEquals("No commits yet.", new GitLogFilter("  ", "", "", "").none());
        assertEquals("No commits match \u201cfoo\u201d.", new GitLogFilter(" foo ", "", "", "").none());
    }

    @Test
    public void diffLinesAreToldApartByTheirFirstCharacters() {
        assertEquals('a', GitDiffView.kind("+added"));
        assertEquals('d', GitDiffView.kind("-removed"));
        assertEquals(' ', GitDiffView.kind("+++ b/file"));
        assertEquals(' ', GitDiffView.kind("--- a/file"));
        assertEquals('h', GitDiffView.kind("@@ -1,2 +1,3 @@"));
        assertEquals(' ', GitDiffView.kind(" context"));
    }
}
