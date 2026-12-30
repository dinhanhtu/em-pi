package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.After;
import org.junit.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class ConsoleDraftTest {
    @After
    public void clear() {
        ConsoleDraft.target(null);
        ConsoleDraft.take("x");
    }

    @Test
    public void aCommandIsTakenOnceByTheConsoleItWasMeantFor() {
        ConsoleDraft.stash("%3", "make test");
        assertEquals("make test", ConsoleDraft.take("%3"));
        assertNull(ConsoleDraft.take("%3"));
    }

    @Test
    public void anotherPanesConsoleDoesNotGetItAndItIsNotKeptForLater() {
        ConsoleDraft.stash("%3", "rm -rf build");
        assertNull(ConsoleDraft.take("%4"));
        assertNull(ConsoleDraft.take("%3"));
    }

    @Test
    public void runGoesToTheNewestPageAndAReleasedPageLeavesItsSuccessorBe() {
        List<String> got = new ArrayList<>();
        Consumer<String> old = c -> got.add("old:" + c);
        Consumer<String> now = c -> got.add("new:" + c);
        assertFalse(ConsoleDraft.ready());
        ConsoleDraft.target(old);
        ConsoleDraft.target(now);
        ConsoleDraft.release(old);
        assertTrue(ConsoleDraft.ready());
        assertTrue(ConsoleDraft.run("ls"));
        ConsoleDraft.release(now);
        assertFalse(ConsoleDraft.run("ls"));
        assertEquals(List.of("new:ls"), got);
    }
}
