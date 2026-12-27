package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.util.List;

public class ComposeSnippetDataTest {
    private static List<ComposeSnippetData.Snip> parse(String json) throws JSONException {
        return ComposeSnippetData.parse(json);
    }

    @Test
    public void parseKeepsTheScopeAndSkipsEntriesWithoutIdOrText() throws JSONException {
        List<ComposeSnippetData.Snip> all = parse("{\"snippets\":[{\"id\":\"a\",\"text\":\"one\",\"project\":null},{\"text\":\"no id\"},7,{\"id\":\"b\",\"text\":\"two\",\"project\":\"app\"}]}");
        assertEquals(2, all.size());
        assertNull(all.get(0).project);
        assertEquals("app", all.get(1).project);
    }

    @Test
    public void aPaneSeesTheSnippetsForAllAndForItsOwnProject() throws JSONException {
        List<ComposeSnippetData.Snip> all = parse("{\"snippets\":[{\"id\":\"a\",\"text\":\"x\"},{\"id\":\"b\",\"text\":\"y\",\"project\":\"app\"},{\"id\":\"c\",\"text\":\"z\",\"project\":\"other\"}]}");
        List<ComposeSnippetData.Snip> mine = ComposeSnippetData.mine(all, "app");
        assertEquals(2, mine.size());
        assertEquals("b", mine.get(1).id);
    }

    @Test
    public void editLeavesTheScopeAloneWhenItIsNotTheUsersToChange() throws JSONException {
        JSONObject keep = new JSONObject(ComposeSnippetData.editBody("t", "app", null));
        assertEquals(1, keep.length());
        JSONObject unscoped = new JSONObject(ComposeSnippetData.editBody("t", "app", Boolean.FALSE));
        assertEquals(JSONObject.NULL, unscoped.get("project"));
        assertEquals("app", new JSONObject(ComposeSnippetData.editBody("t", "app", Boolean.TRUE)).getString("project"));
    }

    @Test
    public void addIsScopedOnlyWhenAskedAndAProjectIsKnown() throws JSONException {
        assertEquals("app", new JSONObject(ComposeSnippetData.addBody("t", "app", true)).getString("project"));
        assertEquals(JSONObject.NULL, new JSONObject(ComposeSnippetData.addBody("t", "app", false)).get("project"));
        assertEquals(JSONObject.NULL, new JSONObject(ComposeSnippetData.addBody("t", null, true)).get("project"));
    }

    @Test
    public void moveSendsTopAsAWordAndStepsAsNumbers() throws JSONException {
        assertEquals("top", new JSONObject(ComposeSnippetData.moveBody("a", "top")).getString("by"));
        assertEquals(-1, new JSONObject(ComposeSnippetData.moveBody("a", "-1")).getInt("by"));
        assertEquals(1, new JSONObject(ComposeSnippetData.moveBody("a", "1")).getInt("by"));
    }

    @Test
    public void theScopeBoxStartsFromWhereTheMessageIsKept() {
        assertEquals(Boolean.FALSE, ComposeSnippetData.scopeOf(new ComposeSnippetData.Snip("a", "x", null), "app"));
        assertEquals(Boolean.TRUE, ComposeSnippetData.scopeOf(new ComposeSnippetData.Snip("a", "x", "app"), "app"));
        assertNull(ComposeSnippetData.scopeOf(new ComposeSnippetData.Snip("a", "x", "other"), "app"));
        assertNull(ComposeSnippetData.scopeOf(new ComposeSnippetData.Snip("a", "x", null), null));
    }
}
