package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.Arrays;
import java.util.List;

import org.junit.Test;

public class PaneWalkTest {
    private static final List<String> ORDER = Arrays.asList("a", "b", "c");

    @Test
    public void stepsAlongTheOrder() {
        assertEquals("c", PaneWalk.neighbour(ORDER, "b", 1));
        assertEquals("a", PaneWalk.neighbour(ORDER, "b", -1));
    }

    @Test
    public void stopsAtEitherEndInsteadOfWrapping() {
        assertNull(PaneWalk.neighbour(ORDER, "c", 1));
        assertNull(PaneWalk.neighbour(ORDER, "a", -1));
    }

    @Test
    public void aPaneOutsideTheOrderHasNoNeighbours() {
        assertNull(PaneWalk.neighbour(ORDER, "z", 1));
        assertNull(PaneWalk.neighbour(ORDER, "z", -1));
    }
}
