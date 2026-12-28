package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONArray;
import org.junit.Test;

import java.util.Map;

public class RoutineSpendTest {
    private static final String TODAY = "{\"ok\":true,\"range\":\"today\",\"routines\":[{\"routine\":\"daily\",\"requests\":4,\"cost\":41.94,\"tokens\":1200000}]}";
    private static final String WEEK = "{\"ok\":true,\"range\":\"7d\",\"routines\":[{\"routine\":\"daily\",\"requests\":9,\"cost\":78.654,\"tokens\":9000000},"
        + "{\"routine\":\"agy-only\",\"requests\":2,\"cost\":0,\"tokens\":2500000},{\"routine\":\"quiet\",\"requests\":0,\"cost\":0,\"tokens\":0}]}";

    @Test
    public void aRoutineShowsTodayAndTheWeekPricedOrInTokens() throws Exception {
        Map<String, double[]> today = RoutineSpend.parse(TODAY);
        Map<String, double[]> week = RoutineSpend.parse(WEEK);
        assertEquals("Spent today $41.94 \u00b7 7 days $78.65", RoutineSpend.line(today, week, "daily"));
        assertEquals("Spent today $0.00 \u00b7 7 days 2.5M tokens", RoutineSpend.line(today, week, "agy-only"));
        assertNull(RoutineSpend.line(today, week, "never-ran"));
    }

    @Test
    public void optionsSayWhichChoicesDifferFromTheFilesDefaults() throws Exception {
        String json = "[{\"key\":\"model\",\"label\":\"Model\",\"choices\":[\"fast\",\"deep\"],\"default\":\"fast\",\"value\":\"deep\"},"
            + "{\"key\":\"agent\",\"label\":\"Agent\",\"choices\":[\"omp\",\"agy\"],\"default\":\"omp\",\"value\":\"omp\"}]";
        java.util.List<RoutineOptions.Option> options = RoutineOptions.parse(new JSONArray(json));
        assertEquals("Options \u00b7 Model deep", RoutineOptions.summary(options));
        options.get(0).value = "fast";
        assertEquals("Options (2) \u00b7 all default", RoutineOptions.summary(options));
        assertEquals(2, options.get(1).choices.size());
    }
}
