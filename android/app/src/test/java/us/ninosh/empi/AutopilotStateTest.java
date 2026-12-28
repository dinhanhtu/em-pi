package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class AutopilotStateTest {
    private static final ZoneId UTC = ZoneId.of("UTC");
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("h:mm a", Locale.US);
    private static final long NOW = 1_766_577_600_000L; // 2025-12-24T12:00:00Z

    private static AutopilotState on() throws Exception {
        return AutopilotState.parse("{\"ok\":true,\"active\":true,\"settings\":{\"until\":" + (NOW + 90 * 60_000L)
            + ",\"commit\":true,\"choices\":false,\"wait\":2,\"skip\":[\"nightly\",\"project:shop\"]},"
            + "\"log\":[{\"at\":" + (NOW - 5 * 60_000L) + ",\"source\":\"routine\",\"id\":\"a\",\"title\":\"Push?\",\"action\":\"answered\",\"answer\":\"Yes\",\"why\":\"recommended\"},"
            + "{\"at\":" + (NOW - 10_000L) + ",\"id\":\"b\",\"title\":\"Delete\",\"action\":\"left\",\"why\":\"destructive\"},"
            + "{\"at\":" + (NOW - 7_200_000L) + ",\"id\":\"c\",\"title\":\"Old\",\"action\":\"resolved\",\"why\":\"answered by you\"}]}");
    }

    private static AutopilotState off() throws Exception {
        return AutopilotState.parse("{\"active\":false,\"settings\":{\"until\":null,\"commit\":false,\"choices\":false,\"wait\":0},\"log\":[]}");
    }

    @Test
    public void titleNamesTheStopTimeWhileOnAndOffOtherwise() throws Exception {
        assertEquals("Autopilot \u00b7 on until 1:30 PM", on().title(CLOCK, UTC));
        assertEquals("Autopilot \u00b7 off", off().title(CLOCK, UTC));
        assertEquals("Tap to turn it on for a while", off().hint());
        assertEquals("3 in its log \u00b7 tap to turn it on for a while", on().hint());
    }

    @Test
    public void whileOnOnlyLengthsThatReallyExtendIt() throws Exception {
        // 90 minutes left: 1 hour would shorten it, 4 and 12 hours extend it
        assertEquals(Arrays.asList(1, 2), on().presets(NOW));
        assertEquals(Arrays.asList(0, 1, 2), off().presets(NOW));
    }

    @Test
    public void logLinesSayWhatAutopilotDid() throws Exception {
        List<AutopilotState.Entry> log = on().log;
        assertEquals("Autopilot answered: Yes (recommended)", log.get(0).line());
        assertEquals("Left for you: destructive", log.get(1).line());
        assertEquals("Not waiting any more: answered by you", log.get(2).line());
        assertEquals("5m ago", log.get(0).ago(NOW));
        assertEquals("just now", log.get(1).ago(NOW));
    }

    @Test
    public void leavingARoutineOutKeepsTheOthersAndTickingItBackRemovesIt() throws Exception {
        assertEquals("{\"skip\":[\"nightly\",\"project:shop\",\"daily\"]}", on().skipBody("daily", true));
        assertEquals("{\"skip\":[\"project:shop\"]}", on().skipBody("nightly", false));
    }

    @Test
    public void theListsKeepNamesAlreadyLeftOutThatNoLongerExist() throws Exception {
        AutopilotState a = on();
        assertEquals(Arrays.asList("daily", "nightly"), a.choices(Collections.singletonList("daily"), false));
        assertEquals(Arrays.asList("project:blog", "project:shop"), a.choices(Collections.singletonList("blog"), true));
    }

    @Test
    public void aProjectIsItsFolderName() {
        assertEquals("shop", AutopilotState.projectOf("/home/me/code/shop/"));
        assertEquals("/", AutopilotState.projectOf("/"));
    }
}
