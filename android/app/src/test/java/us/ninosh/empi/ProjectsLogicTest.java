package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.junit.Test;

public class ProjectsLogicTest {
    private static List<StewardAtProjects.Project> projects(String... names) {
        List<StewardAtProjects.Project> out = new ArrayList<>();
        for (String n : names) out.add(new StewardAtProjects.Project(n, true, 0));
        return out;
    }

    private static String names(List<ProjectsLogic.Entry> list) {
        StringBuilder b = new StringBuilder();
        for (ProjectsLogic.Entry e : list) b.append(e.project.name).append(e.recent ? "*" : "").append(' ');
        return b.toString().trim();
    }

    @Test
    public void recentProjectsComeFirstNewestFirstAndUnknownOnesAreSkipped() {
        List<ProjectsLogic.Entry> out = ProjectsLogic.order(projects("a", "b", "c", "d"), Arrays.asList("d", "gone", "b", "d"));
        assertEquals("d* b* a c", names(out));
    }

    @Test
    public void onlySixRecentProjectsAreRaised() {
        List<ProjectsLogic.Entry> out = ProjectsLogic.order(projects("a", "b", "c", "d", "e", "f", "g", "h"), Arrays.asList("h", "g", "f", "e", "d", "c", "b"));
        assertEquals("h* g* f* e* d* c* a b", names(out));
    }

    @Test
    public void everyWordMustBeInTheNameInAnyCaseAndOrder() {
        List<StewardAtProjects.Project> all = projects("em-pi", "Koufu-V1", "koufu-cms");
        assertEquals(2, ProjectsLogic.filter(all, "KOUFU").size());
        assertEquals(1, ProjectsLogic.filter(all, "v1 koufu").size());
        assertEquals(3, ProjectsLogic.filter(all, "  ").size());
        assertEquals(0, ProjectsLogic.filter(all, "koufu pi").size());
    }

    @Test
    public void theRowsSublineNamesRecentGitAndOpenPanes() {
        StewardAtProjects.Project two = new StewardAtProjects.Project("x", false, 2);
        assertEquals("recent \u00b7 folder \u00b7 2 panes open", ProjectsLogic.sub(new ProjectsLogic.Entry(two, true)));
        assertEquals("git \u00b7 1 pane open", ProjectsLogic.sub(new ProjectsLogic.Entry(new StewardAtProjects.Project("y", true, 1), false)));
        assertEquals("git", ProjectsLogic.sub(new ProjectsLogic.Entry(new StewardAtProjects.Project("z", true, 0), false)));
    }

    @Test
    public void aBlipIsOnlyANetworkFailureOrAGatewayTimeout() {
        assertTrue(ProjectsLogic.mayStillRun(new IOException("reset")));
        assertTrue(ProjectsLogic.mayStillRun(new NativeApi.Refusal("gateway", 504)));
        assertFalse(ProjectsLogic.mayStillRun(new NativeApi.Refusal("no such project", 404)));
        assertFalse(ProjectsLogic.mayStillRun(new NativeApi.Refusal("sign in", 401)));
    }

    @Test
    public void openedMeansTheLiveCountWentUp() throws Exception {
        List<StewardAtProjects.Project> now = new ProjectsLogic.Listing("{\"projects\":[{\"name\":\"a\",\"git\":true,\"open\":2},{\"name\":\"b\",\"open\":1}],\"opens\":\"tmux\"}").projects;
        assertTrue(ProjectsLogic.opened(now, "a", 1));
        assertFalse(ProjectsLogic.opened(now, "b", 1));
        assertFalse(ProjectsLogic.opened(now, "gone", 0));
    }

    @Test
    public void theNotesSayWhatHappened() {
        assertEquals("It opened on the workstation \u2014 it is in Panes now.", ProjectsLogic.openBlipNote(true));
        assertEquals("It did not open. Try again.", ProjectsLogic.openBlipNote(false));
        assertEquals("The dashboard can't be reached. Try again in a moment.", ProjectsLogic.openBlipNote(null));
        assertTrue(ProjectsLogic.openFailNote("tmux could not open it: no display").startsWith("The workstation's terminal would not open a window."));
        assertEquals("nope", ProjectsLogic.openFailNote("nope"));
        assertEquals("Opens in this app", ProjectsLogic.openHint("pty"));
        assertEquals("Opens in rex", ProjectsLogic.openHint("rex"));
        assertNull(ProjectsLogic.openHint(""));
    }

    @Test
    public void aProjectDetailReadsGitPanesAndSessions() throws Exception {
        long now = 10L * 3600_000;
        String body = "{\"ok\":true,\"git\":{\"branch\":\"main\",\"head\":\"abc\",\"changed\":3,\"ahead\":1,\"behind\":0,\"subject\":\"fix it\",\"at\":" + (now - 2 * 3600_000) + "},"
            + "\"panes\":[{\"paneId\":\"%1\",\"name\":\"api\",\"agent\":\"omp\",\"status\":\"attention\"},{\"paneId\":\"%2\",\"name\":\"zsh\",\"agent\":null,\"status\":\"idle\"}],"
            + "\"sessions\":[{\"id\":\"s1\",\"agent\":\"claude\",\"title\":\"Fix it\",\"updated\":" + (now - 3600_000) + "}]}";
        ProjectsLogic.Detail d = new ProjectsLogic.Detail(body, now);
        assertEquals("main \u00b7 3 changed \u00b7 \u21911", d.git);
        assertEquals("2h ago: fix it", d.commit);
        assertEquals("omp \u00b7 needs you", d.panes.get(0)[2]);
        assertEquals("idle", d.panes.get(1)[2]); // a shell pane has no agent to name
        assertEquals("claude \u00b7 1h ago", d.sessions.get(0)[2]);
    }

    @Test
    public void aFolderWithoutGitHasNoGitLineAndNothingOpenIsEmpty() throws Exception {
        ProjectsLogic.Detail d = new ProjectsLogic.Detail("{\"ok\":true,\"git\":null,\"panes\":[],\"sessions\":[]}", 0);
        assertNull(d.git);
        assertNull(d.commit);
        assertTrue(d.panes.isEmpty() && d.sessions.isEmpty());
    }
}
