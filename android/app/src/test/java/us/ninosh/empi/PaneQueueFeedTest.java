package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONException;
import org.junit.Test;

import java.util.List;

public class PaneQueueFeedTest {
    @Test
    public void parseReadsTheFieldsAndSkipsDamagedItems() throws JSONException {
        List<PaneQueueFeed.Item> items = PaneQueueFeed.parse("{\"ok\":true,\"items\":[{\"id\":\"a1\",\"paneId\":\"%3\",\"text\":\"later\",\"pictures\":2,\"notBefore\":50,\"createdAt\":10},{\"id\":\"b2\",\"text\":\"no pane\"},null,{\"id\":\"c3\",\"paneId\":\"%4\",\"text\":\"bare\"}]}");
        assertEquals(2, items.size());
        assertEquals(2, items.get(0).pictures);
        assertEquals(50, items.get(0).notBefore);
        assertEquals(0, items.get(1).pictures);
    }

    @Test(expected = JSONException.class)
    public void aReplyWithoutAnItemsListIsAnError() throws JSONException {
        PaneQueueFeed.parse("{\"ok\":false,\"error\":\"unauthorized\"}");
    }
}
