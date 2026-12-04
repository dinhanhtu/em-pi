package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import java.util.Arrays;
import java.util.Collections;
import org.junit.Test;

public class SharedJsonTest {
    @Test
    public void listsPicturesByNumberAndEscapesText() {
        assertEquals("{\"text\":\"say \\\"hi\\\"\\n\\\\o/\",\"files\":[{\"url\":\"/__shared/0\",\"type\":\"image/png\"},{\"url\":\"/__shared/1\",\"type\":\"image/jpeg\"}]}",
                SharedJson.build("say \"hi\"\n\\o/", Arrays.asList("image/png", "image/jpeg")));
    }

    @Test
    public void textOnlyShareHasNoFiles() {
        assertEquals("{\"text\":\"\",\"files\":[]}", SharedJson.build(null, Collections.emptyList()));
    }

    @Test
    public void onlyPlainNumbersUnderThePathAreServed() {
        assertEquals(2, SharedJson.index("/__shared/2"));
        assertEquals(-1, SharedJson.index("/__shared/"));
        assertEquals(-1, SharedJson.index("/__shared/2/../x"));
        assertEquals(-1, SharedJson.index("/__shared/-1"));
        assertEquals(-1, SharedJson.index("/api/panes"));
        assertEquals(-1, SharedJson.index(null));
    }
}
