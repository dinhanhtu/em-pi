package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public class ComposeUndoTest {
    /** Time is a list of timers a test fires by hand; threads run on the spot. */
    private static final class Env implements ComposeUndo.Env {
        final List<Runnable> timers = new ArrayList<>();

        @Override
        public Object later(long ms, Runnable r) {
            timers.add(r);
            return r;
        }

        @Override
        public void cancel(Object handle) {
            timers.remove(handle);
        }

        @Override
        public void background(Runnable r) {
            r.run();
        }

        @Override
        public void main(Runnable r) {
            r.run();
        }
    }

    @Test
    public void aMessageWaitsForItsTimerAndThenGoesOut() {
        Env env = new Env();
        ComposeUndo undo = new ComposeUndo(env);
        int[] sent = {0};
        undo.queue("%1", "app", "go on", () -> sent[0]++, ComposeUndo.UNDO_MS);
        assertEquals(1, undo.of("%1").size());
        assertEquals(0, sent[0]);
        env.timers.get(0).run();
        assertEquals(1, sent[0]);
        assertTrue(undo.of("%1").isEmpty());
    }

    @Test
    public void undoBeforeTheTimerSendsNothing() {
        Env env = new Env();
        ComposeUndo undo = new ComposeUndo(env);
        int[] sent = {0};
        undo.queue("%1", "app", "go on", () -> sent[0]++, ComposeUndo.UNDO_MS);
        undo.drop(undo.of("%1").get(0).id);
        assertTrue(env.timers.isEmpty());
        assertEquals(0, sent[0]);
        assertTrue(undo.of("%1").isEmpty());
    }

    @Test
    public void aSecondTapOnTheSamePaneWhileOneWaitsIsIgnored() {
        Env env = new Env();
        ComposeUndo undo = new ComposeUndo(env);
        undo.queue("%1", "app", "one", () -> {}, ComposeUndo.UNDO_MS);
        undo.queue("%1", "app", "two", () -> {}, ComposeUndo.UNDO_MS);
        undo.queue("%2", "other", "three", () -> {}, ComposeUndo.UNDO_MS);
        assertEquals(1, undo.of("%1").size());
        assertEquals("one", undo.of("%1").get(0).text);
        assertEquals(1, undo.of("%2").size());
    }

    @Test
    public void aFailedSendStaysWithItsReasonAndDoesNotBlockTheNextTap() {
        Env env = new Env();
        ComposeUndo undo = new ComposeUndo(env);
        undo.queue("%1", "app", "one", () -> {
            throw new IOException("That pane is gone.");
        }, ComposeUndo.UNDO_MS);
        undo.now(undo.of("%1").get(0).id);
        ComposeUndo.Send failed = undo.of("%1").get(0);
        assertTrue(failed.failed);
        assertEquals("That pane is gone.", failed.error);
        undo.queue("%1", "app", "two", () -> {}, ComposeUndo.UNDO_MS);
        assertEquals(2, undo.of("%1").size());
        assertFalse(undo.of("%1").get(1).failed);
    }

    @Test
    public void nowOnASendThatAlreadyWentDoesNotSendItTwice() {
        Env env = new Env();
        ComposeUndo undo = new ComposeUndo(env);
        int[] sent = {0};
        undo.queue("%1", "app", "one", () -> sent[0]++, ComposeUndo.UNDO_MS);
        long id = undo.of("%1").get(0).id;
        undo.now(id);
        undo.now(id);
        assertEquals(1, sent[0]);
    }
}
