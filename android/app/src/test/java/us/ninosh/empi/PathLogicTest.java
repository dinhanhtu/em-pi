package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.List;

import org.junit.Test;

public class PathLogicTest {
    @Test
    public void codeSpanNamesAFileOrFolder() {
        PathLogic.CodePath apk = PathLogic.ofCode("android/app/build/outputs/apk/release/app-release.apk");
        assertEquals("android/app/build/outputs/apk/release/app-release.apk", apk.path);
        assertFalse(apk.dir);
        PathLogic.CodePath folder = PathLogic.ofCode("android/app/build/outputs/apk/release/");
        assertEquals("android/app/build/outputs/apk/release", folder.path);
        assertTrue(folder.dir);
        assertEquals("src/a.ts", PathLogic.ofCode("./src/a.ts:12:3").path);
    }

    @Test
    public void wordsFlagsAndAbsolutePathsStayText() {
        assertNull(PathLogic.ofCode("npm"));
        assertNull(PathLogic.ofCode("--force"));
        assertNull(PathLogic.ofCode("/etc/hosts.conf"));
        assertNull(PathLogic.ofCode("../secret/a.ts"));
        assertNull(PathLogic.ofCode("and/or"));
    }

    @Test
    public void proseFindsPathsButNotUrlsOrSentenceStops() {
        List<PathLogic.Part> parts = PathLogic.inText("Edited mobile/web/src/a.tsx. See https://x.dev/a/b.ts and e.g. foo.");
        assertEquals(1, parts.size());
        assertEquals("mobile/web/src/a.tsx", parts.get(0).path.path);
        assertEquals(7, parts.get(0).start);
        assertEquals(27, parts.get(0).end);
    }
}
