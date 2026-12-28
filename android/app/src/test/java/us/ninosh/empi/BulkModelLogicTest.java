package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONArray;
import org.json.JSONException;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class BulkModelLogicTest {
    private static final List<String> MODELS = Arrays.asList("anthropic/opus", "alibaba-token-plan/qwen-max", "alibaba-token-plan/qwen-flash", "openai/gpt", "openai/mini", "local/x", "opus");

    @Test
    public void aSelectorReadsItsProviderAndABareNameHasNone() {
        assertEquals("alibaba-token-plan", BulkModelLogic.providerOf("alibaba-token-plan/qwen-max"));
        assertEquals("", BulkModelLogic.providerOf("opus"));
        assertEquals("", BulkModelLogic.providerOf("/odd"));
    }

    @Test
    public void matchesKeepOmpsOrderAndStopAtTheLimit() {
        assertEquals(Arrays.asList("anthropic/opus", "opus"), BulkModelLogic.matches(MODELS, " OPUS ", 5));
        assertEquals(Collections.singletonList("anthropic/opus"), BulkModelLogic.matches(MODELS, "", 1));
    }

    @Test
    public void agyModelsFollowOmpsAndGetTheirOwnProviderChipAndMatch() {
        List<String> all = BulkModelLogic.withAgy(MODELS, Arrays.asList("agy/gemini-3", "agy/claude-4"));
        assertEquals(MODELS.size() + 2, all.size());
        assertEquals("agy/gemini-3", all.get(MODELS.size()));
        assertEquals(Collections.singletonList("agy/gemini-3"), BulkModelLogic.matches(all, "gemini", 5));
        assertEquals(Arrays.asList("alibaba-token-plan", "anthropic", "agy", "openai", "local"), BulkModelLogic.providers(all, 5));
        assertEquals(MODELS, BulkModelLogic.withAgy(MODELS, null));
        assertEquals(MODELS, BulkModelLogic.withAgy(MODELS, Collections.<String>emptyList()));
    }

    @Test
    public void theTwoFavouriteProvidersLeadThenTheBiggest() {
        assertEquals(Arrays.asList("alibaba-token-plan", "anthropic", "openai"), BulkModelLogic.providers(MODELS, 3));
    }

    @Test
    public void aWorkingPaneIsLeftAloneAndARefusalNamesThePaneByItsTitle() throws JSONException {
        JSONArray results = new JSONArray("[{\"paneId\":\"%1\",\"ok\":true},{\"paneId\":\"%2\",\"ok\":false,\"status\":409},{\"paneId\":\"%3\",\"ok\":false,\"status\":500,\"error\":\"no such model\"}]");
        Map<String, String> titles = new HashMap<>();
        titles.put("%3", "api");
        assertEquals("Model changed on 1 of 3 panes \u00b7 1 working, left alone \u00b7 api: no such model", BulkModelLogic.summary(results, titles));
    }
}
