package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import org.junit.Test;

public class AskErrorsTest {
    @Test
    public void goneAndMovedAreTheRoutesTwoDifferentRefusals() {
        assertTrue(AskErrors.questionGone(410));
        assertFalse(AskErrors.questionGone(409));
        assertTrue(AskErrors.questionMoved(409));
        assertFalse(AskErrors.questionMoved(410));
        assertTrue(AskErrors.paneGone(404));
        assertFalse(AskErrors.paneGone(0));
    }

    @Test
    public void onlyARefusalCarriesAStatus() {
        assertEquals(409, AskErrors.status(new NativeApi.Refusal("moved", 409)));
        assertEquals(0, AskErrors.status(new IOException("timeout")));
    }

    @Test
    public void aFailureIsToldInTheServersWordsOrAsUnreachable() {
        assertEquals("No such choice.", AskErrors.words(new NativeApi.Refusal("No such choice.", 400)));
        assertEquals("Not reachable.", AskErrors.words(new IOException()));
        assertEquals("Not reachable. timeout", AskErrors.words(new IOException("timeout")));
    }

    @Test
    public void aTmuxPaneIdIsEscapedInItsRoute() {
        assertEquals("/api/panes/%251/ask", AskErrors.path("%1", "ask"));
    }
}
