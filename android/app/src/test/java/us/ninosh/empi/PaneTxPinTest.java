package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONException;
import org.junit.Test;

import java.util.List;

public class PaneTxPinTest {
    private static List<PaneTxPin> pins() throws JSONException {
        return PaneTxPin.parse("{\"ok\":true,\"pins\":["
                + "{\"id\":\"a\",\"at\":10,\"kind\":\"user\",\"snippet\":\"Fix the Login page\",\"project\":\"koufu\",\"title\":\"CMS bugs\"},"
                + "{\"id\":\"b\",\"at\":99,\"kind\":\"result\",\"snippet\":\"bash: tests passed\",\"project\":\"koufu\",\"title\":\"CMS bugs\"}]}");
    }

    @Test
    public void everyTypedWordMustMatchInAnyCaseAndOrder() throws JSONException {
        assertEquals(2, PaneTxPin.filter(pins(), "  ").size());
        assertEquals("a", PaneTxPin.filter(pins(), "LOGIN you").get(0).id);
        assertEquals(1, PaneTxPin.filter(pins(), "you login").size());
        assertEquals(0, PaneTxPin.filter(pins(), "login passed").size());
        // the speaker's label counts, not its raw kind
        assertEquals("b", PaneTxPin.filter(pins(), "tool result").get(0).id);
    }
}
