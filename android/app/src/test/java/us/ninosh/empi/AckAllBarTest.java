package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class AckAllBarTest {
    @Test
    public void everyQuestionIsAnsweredWhenNoneIsRefused() {
        List<String> sent = new ArrayList<>();
        assertNull(AckAllBar.each(Arrays.asList("a", "b", "c"), sent::add));
        assertEquals(Arrays.asList("a", "b", "c"), sent);
    }

    @Test
    public void theFirstRefusalStopsTheRestAndIsReturned() {
        List<String> sent = new ArrayList<>();
        String failed = AckAllBar.each(Arrays.asList("a", "b", "c"), id -> {
            if (id.equals("b")) throw new IOException("gone");
            sent.add(id);
        });
        assertEquals("gone", failed);
        assertEquals(Arrays.asList("a"), sent);
    }
}
