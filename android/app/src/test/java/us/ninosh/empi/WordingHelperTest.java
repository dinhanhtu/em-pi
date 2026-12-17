package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class WordingHelperTest {
    private static final String TOKEN = "abcDEF0123456789abcDEF0123456789";

    private static String link(String url, String token) {
        return "wording-helper://setup?url=" + java.net.URLEncoder.encode(url, java.nio.charset.StandardCharsets.UTF_8)
                + "&token=" + token;
    }

    @Test
    public void takesAnHttpsTailnetHelper() {
        WordingHelper h = WordingHelper.parse(link("https://travis.tail433491.ts.net:9322/anything", TOKEN));
        assertNotNull(h);
        assertEquals("https://travis.tail433491.ts.net:9322", h.url);
        assertEquals(TOKEN, h.token);
    }

    @Test
    public void refusesAHelperThatCouldBeSomewhereElse() {
        assertNull(WordingHelper.parse(link("http://travis.tail433491.ts.net:9322", TOKEN))); // plain http
        assertNull(WordingHelper.parse(link("https://evil.example", TOKEN)));
        assertNull(WordingHelper.parse(link("https://travis.ts.net.evil.example", TOKEN))); // lookalike suffix
        assertNull(WordingHelper.parse(link("https://travis.ts.net@evil.example", TOKEN))); // user info hides the host
        assertNull(WordingHelper.parse(link("https://192.168.1.5:9322", TOKEN)));
    }

    @Test
    public void refusesOtherLinksAndBadTokens() {
        assertNull(WordingHelper.parse(null));
        assertNull(WordingHelper.parse("https://travis.tail433491.ts.net/pair?code=abcdefgh"));
        assertNull(WordingHelper.parse("wording-helper://other?url=https%3A%2F%2Fa.ts.net&token=" + TOKEN));
        assertNull(WordingHelper.parse(link("https://a.ts.net", "short")));
        assertNull(WordingHelper.parse(link("https://a.ts.net", TOKEN + "%22%3Balert(1)")));
        assertNull(WordingHelper.parse("wording-helper://setup?url=https%3A%2F%2Fa.ts.net"));
    }

    @Test
    public void pageScriptCarriesTheConfigThenTheBundleOncePerPage() throws Exception {
        WordingHelper h = WordingHelper.parse(link("https://a.ts.net", TOKEN));
        String script = h.script("window.bundleRan = true;");
        assertTrue(script.startsWith("if (!globalThis.__wordingInjected) {"));
        assertTrue(script.indexOf("__WORDING_CONFIG__") < script.indexOf("window.bundleRan"));
        String json = script.substring(script.indexOf("= {") + 2, script.indexOf("};") + 1);
        JSONObject config = new JSONObject(json);
        assertEquals("https://a.ts.net", config.getString("replyHelperUrl"));
        assertEquals(TOKEN, config.getString("replyHelperToken"));
        assertTrue(config.getBoolean("completeViaHelper"));
        assertFalse(config.has("apiKey")); // the phone never holds a model key
    }
}
