package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

public class UsageTodayTest {
    private static List<StatsTotals.Agent> agents(String... json) throws Exception {
        List<StatsTotals.Agent> out = new ArrayList<>();
        for (String j : json) out.add(new StatsTotals.Agent(new JSONObject(j)));
        return out;
    }

    @Test
    public void saysNothingRanYetWhenNoAgentHasRequests() throws Exception {
        assertEquals("no requests yet", UsageToday.line(agents("{source:omp,available:true,requests:0,cost:0,tokens:0}")));
        assertEquals("no requests yet", UsageToday.line(agents()));
    }

    @Test
    public void sumsTheAgentsThatRanAndStarsACostThatLeavesOneOut() throws Exception {
        List<StatsTotals.Agent> a = agents(
            "{source:omp,available:true,requests:900,cost:30.5,tokens:120000000}",
            "{source:claude,available:true,requests:48,cost:1.33,tokens:14000000}",
            "{source:agy,available:true,requests:10,cost:null,tokens:2000000}",
            "{source:other,available:false,requests:500,cost:99,tokens:900000000}");
        assertEquals("958 requests \u00b7 $31.83* \u00b7 136M tokens", UsageToday.line(a));
    }

    @Test
    public void aSingleRequestIsNotPlural() throws Exception {
        assertEquals("1 request \u00b7 $0.025 \u00b7 3.2K tokens", UsageToday.line(agents("{source:omp,available:true,requests:1,cost:0.025,tokens:3200}")));
    }
}
