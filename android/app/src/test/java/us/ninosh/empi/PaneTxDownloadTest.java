package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PaneTxDownloadTest {
    @Test
    public void aTitleBecomesALowercaseDashedName() {
        assertEquals("fix-the-login-bug.md", PaneTxDownload.fileName("  Fix the login bug!! "));
    }

    @Test
    public void aTitleWithNothingUsableIsCalledSession() {
        assertEquals("session.md", PaneTxDownload.fileName(""));
        assertEquals("session.md", PaneTxDownload.fileName("\u2014 \u00e9\u00e8"));
    }

    @Test
    public void aLongTitleIsCutAtSixtyCharacters() {
        assertEquals(60 + ".md".length(), PaneTxDownload.fileName("a".repeat(90)).length());
    }
}
