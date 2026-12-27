package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONException;
import org.junit.Test;

import java.util.List;

public class ComposePicturesTest {
    @Test
    public void entriesWithoutAPathOrUrlAreLeftOutAndAMissingNameIsTakenFromThePath() throws JSONException {
        List<ComposePictures.Picture> got = ComposePictures.parse(
            "{\"ok\":true,\"pictures\":[{\"name\":\"a.jpg\",\"path\":\"/u/a.jpg\",\"url\":\"/api/uploads/a.jpg\"},"
                + "{\"name\":\"b.jpg\",\"url\":\"/api/uploads/b.jpg\"},{\"path\":\"/u/c.jpg\",\"url\":\"/api/uploads/c.jpg\"},7]}");
        assertEquals(2, got.size());
        assertEquals("/u/a.jpg", got.get(0).path);
        assertEquals("c.jpg", got.get(1).name);
    }

    @Test(expected = JSONException.class)
    public void anAnswerWithoutAPicturesListIsAnError() throws JSONException {
        ComposePictures.parse("{\"ok\":false}");
    }

    @Test
    public void aThumbnailIsShrunkOnlyWhileItsShorterSideStaysAtLeastTheTarget() {
        assertEquals(1, ComposePictures.sample(100, 100, 192));
        assertEquals(1, ComposePictures.sample(300, 300, 192));
        assertEquals(2, ComposePictures.sample(400, 3000, 192));
        assertEquals(8, ComposePictures.sample(4000, 1536, 192));
        assertEquals(1, ComposePictures.sample(0, 0, 192));
    }
}
