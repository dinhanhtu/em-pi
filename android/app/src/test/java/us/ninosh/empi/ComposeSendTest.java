package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.io.IOException;
import java.util.Arrays;
import java.util.Collections;

public class ComposeSendTest {
    @Test
    public void fileReferencesComeFirstAndTheModeNoteLeadsTheWhole() {
        String t = ComposeSend.text(Arrays.asList("/u/x.png", "/u/y.png"), "what is this", ComposeMode.CHAT);
        assertTrue(t, t.startsWith("[mode: chat"));
        assertTrue(t, t.endsWith("@/u/x.png @/u/y.png what is this"));
    }

    @Test
    public void aPictureAloneIsSentWithoutADanglingSpace() {
        String t = ComposeSend.text(Collections.singletonList("/u/x.png"), "", ComposeMode.EXPLAIN);
        assertTrue(t, t.endsWith(" @/u/x.png"));
    }

    @Test
    public void aSlashCommandIsNotGivenANote() {
        assertEquals("/compact", ComposeSend.text(Collections.emptyList(), "/compact", ComposeMode.ROUTINE));
    }

    @Test
    public void aRefusalShowsTheServersOwnWords() {
        assertEquals("Text must be 1-4000 characters.", ComposeSend.error(new NativeApi.Refusal("Text must be 1-4000 characters.", 400)));
        assertEquals("Sign in again", ComposeSend.error(new NativeApi.Refusal("Sign in again", 401)));
    }

    @Test
    public void aBareStatusIsNotShownAsTheServersWords() {
        String gateway = ComposeSend.error(new NativeApi.Refusal("Server answered 530", 530));
        assertTrue(gateway, gateway.contains("can't be reached (530)"));
        String teapot = ComposeSend.error(new NativeApi.Refusal("Server answered 418", 418));
        assertEquals("The server sent an unexpected reply (418).", teapot);
    }

    @Test
    public void aDeadConnectionIsSaidToBeUnreachable() {
        assertEquals("The dashboard can't be reached. Check the connection and try again.", ComposeSend.error(new IOException("timeout")));
    }

    @Test
    public void aTmuxPaneIdIsEscapedInThePath() {
        assertEquals("/api/panes/%2512/send", ComposeSend.path("%12", "send"));
        assertEquals("/api/panes/rx:ab12cd/queue", ComposeSend.path("rx:ab12cd", "queue"));
    }

    @Test
    public void theBodyKeepsQuotesAndNewlinesOfTheText() throws JSONException {
        String text = "say \"hi\"\nthen \\ stop";
        assertEquals(text, new JSONObject(ComposeSend.sendBody(text)).getString("text"));
    }

    @Test
    public void theQueueBodyHasFilesAndTimeOnlyWhenGiven() throws JSONException {
        JSONObject bare = new JSONObject(ComposeSender.queueBody("later", Collections.emptyList(), null));
        assertTrue(!bare.has("files") && !bare.has("at"));
        JSONObject full = new JSONObject(ComposeSender.queueBody("later", Arrays.asList("/u/a.png"), 1_704_103_200_000L));
        assertEquals("/u/a.png", full.getJSONArray("files").getString(0));
        assertEquals(1_704_103_200_000L, full.getLong("at"));
    }
}
