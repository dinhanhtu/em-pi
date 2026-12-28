package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;

import org.junit.Test;

public class RoutineYamlTest {
    private static final String FILE = "# keep me\nname: watch\nschedule:\n  days: [mon, tue]\n  windows: [\"07:00-21:00\"] # work hours\n  repeat: 10m\nsteps:\n  - id: poll\n    timeout: 2m\n    sh: run.sh\n  - id: ask\n    gate:\n      prompt: ok?\n      timeout: 1h\n  - id: last\n    sh: |\n      echo timeout: 5\n";

    @Test
    public void readsScheduleAndLimits() {
        RoutineYaml.Form f = RoutineYaml.read(FILE);
        assertEquals(Arrays.asList("mon", "tue"), f.days);
        assertEquals(Arrays.asList("07:00-21:00"), f.windows);
        assertEquals("10m", f.repeat);
        assertEquals(3, f.steps.size());
        assertEquals("2m", f.steps.get(0).timeout);
        assertTrue(f.steps.get(1).gate);
        assertEquals("1h", f.steps.get(1).timeout);
        assertEquals("", f.steps.get(2).timeout);
    }

    @Test
    public void unchangedFormLeavesTheTextAlone() {
        assertEquals(FILE, RoutineYaml.apply(FILE, RoutineYaml.read(FILE)));
    }

    @Test
    public void editsKeepCommentsAndLeaveScriptsAlone() {
        RoutineYaml.Form f = RoutineYaml.read(FILE);
        f.repeat = "30m";
        f.days = Arrays.asList("fri");
        f.steps.get(0).timeout = "";
        f.steps.get(1).timeout = "2h";
        f.steps.get(2).timeout = "5m";
        String out = RoutineYaml.apply(FILE, f);
        assertEquals("# keep me\nname: watch\nschedule:\n  days: [fri]\n  windows: [\"07:00-21:00\"]\n  repeat: 30m\nsteps:\n  - id: poll\n    sh: run.sh\n  - id: ask\n    gate:\n      prompt: ok?\n      timeout: 2h\n  - id: last\n    timeout: 5m\n    sh: |\n      echo timeout: 5\n", out.replace(" # work hours", ""));
    }

    @Test
    public void addsAScheduleAboveTheSteps() {
        String bare = "name: x\nsteps:\n  - id: a\n    sh: ls\n";
        RoutineYaml.Form f = RoutineYaml.read(bare);
        f.days = Arrays.asList("mon", "wed");
        f.windows = Arrays.asList("09:00-12:00");
        assertEquals("name: x\nschedule:\n  days: [mon, wed]\n  windows: [\"09:00-12:00\"]\nsteps:\n  - id: a\n    sh: ls\n", RoutineYaml.apply(bare, f));
    }

    @Test
    public void clearingEverythingDropsTheScheduleAndReadsBlockLists() {
        String block = "schedule:\n  days:\n    - mon\n    - tue\n  repeat: 1h\nsteps:\n  - id: a\n    sh: ls\n";
        RoutineYaml.Form f = RoutineYaml.read(block);
        assertEquals(Arrays.asList("mon", "tue"), f.days);
        f.days.clear();
        f.repeat = "";
        assertEquals("steps:\n  - id: a\n    sh: ls\n", RoutineYaml.apply(block, f));
    }
}
