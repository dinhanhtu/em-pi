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

    private static List<PaneTxPin> twoProjects() throws JSONException {
        return PaneTxPin.parse("{\"ok\":true,\"pins\":["
                + "{\"session\":\"s1\",\"id\":\"a\",\"kind\":\"user\",\"snippet\":\"Fix login\",\"project\":\"koufu\"},"
                + "{\"session\":\"s2\",\"id\":\"b\",\"kind\":\"user\",\"snippet\":\"Fix login too\",\"project\":\"em-pi\"},"
                + "{\"session\":\"s3\",\"id\":\"c\",\"kind\":\"user\",\"snippet\":\"Fix login again\"},"
                + "{\"session\":\"s1\",\"id\":\"d\",\"kind\":\"user\",\"snippet\":\"Other\",\"project\":\"koufu\"}]}");
    }

    @Test
    public void aProjectScopesTheSearchAndNoneMeansAll() throws JSONException {
        assertEquals(3, PaneTxPin.filter(twoProjects(), "login", "").size());
        assertEquals("b", PaneTxPin.filter(twoProjects(), "login", "em-pi").get(0).id);
        assertEquals(0, PaneTxPin.filter(twoProjects(), "login", "none").size());
    }

    @Test
    public void projectsCountInFirstSeenOrderAndSkipPinsWithoutOne() throws JSONException {
        assertEquals("{koufu=2, em-pi=1}", PaneTxPin.projects(twoProjects()).toString());
    }

    @Test
    public void aPinWithoutProjectIsNamedByItsSessionStart() throws JSONException {
        assertEquals("s3 \u00b7 You", PaneTxPin.parse("{\"pins\":[{\"session\":\"s3\",\"id\":\"c\",\"kind\":\"user\"}]}").get(0).line());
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
