package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.util.Arrays;

public class PaneKeysLogicTest {
    @Test
    public void ctrlOnALetterIsALowercaseChordEvenWithAltArmed() {
        assertEquals("C-c", PaneKeysLogic.withMods("C", true, false));
        assertEquals("C-c", PaneKeysLogic.withMods("c", true, true));
    }

    @Test
    public void aModifierThatDoesNotFitTheKeyIsDropped() {
        assertEquals("Tab", PaneKeysLogic.withMods("Tab", true, false));
        assertEquals("1", PaneKeysLogic.withMods("1", true, false));
        assertEquals("C-u", PaneKeysLogic.withMods("C-u", false, true));
        assertEquals("F5", PaneKeysLogic.withMods("F5", false, true));
        assertEquals("x", PaneKeysLogic.withMods("x", false, false));
    }

    @Test
    public void altMakesALetterDigitBracketOrNamedKeyAMetaChord() {
        assertEquals("M-b", PaneKeysLogic.withMods("b", false, true));
        assertEquals("M-3", PaneKeysLogic.withMods("3", false, true));
        assertEquals("M-[", PaneKeysLogic.withMods("[", false, true));
        assertEquals("M-Enter", PaneKeysLogic.withMods("Enter", false, true));
        assertEquals("M-Left", PaneKeysLogic.withMods("Left", false, true));
    }

    @Test
    public void onlyALoneAppendedCharacterIsATypedLetter() {
        assertEquals("c", PaneKeysLogic.typedChar("", "c"));
        assertEquals("d", PaneKeysLogic.typedChar("abc", "abcd"));
        assertEquals("", PaneKeysLogic.typedChar("abc", "abcde"));
        assertEquals("", PaneKeysLogic.typedChar("abc", "ab"));
        assertEquals("", PaneKeysLogic.typedChar("abc", "abXc"));
        assertEquals("", PaneKeysLogic.typedChar("abc", "xbcd"));
        assertEquals("", PaneKeysLogic.typedChar("", ""));
    }

    @Test
    public void aDragIsWorthWholeStepsAndKeepsTheRestOfTheTravel() {
        PaneKeysLogic.Steps s = PaneKeysLogic.padSteps(60, -30, 24);
        assertEquals(Arrays.asList("Up", "Right", "Right"), s.keys);
        assertEquals(12f, s.rx, 0.001f);
        assertEquals(-6f, s.ry, 0.001f);
        assertTrue(PaneKeysLogic.padSteps(23, -23, 24).keys.isEmpty());
    }

    @Test
    public void aFlickIsCappedSoItCannotFloodThePane() {
        PaneKeysLogic.Steps s = PaneKeysLogic.padSteps(-1000, 0, 24);
        assertEquals(6, s.keys.size());
        assertEquals("Left", s.keys.get(0));
        assertEquals(-1000 + 6 * 24, s.rx, 0.001f);
    }

    @Test
    public void onlyMovementAndEraseKeysRepeatWhenHeld() {
        assertTrue(PaneKeysLogic.repeatsOnHold("Left"));
        assertTrue(PaneKeysLogic.repeatsOnHold("C-w"));
        assertFalse(PaneKeysLogic.repeatsOnHold("Enter"));
        assertFalse(PaneKeysLogic.repeatsOnHold("C-c"));
        assertFalse(PaneKeysLogic.repeatsOnHold("M-Left"));
    }

    @Test
    public void openLeavesTheModelOutWhenBlankAndEscapesWhatIsTyped() throws Exception {
        assertEquals("omp", new JSONObject(PaneKeysLogic.openBody("omp", "  ")).getString("agent"));
        assertFalse(new JSONObject(PaneKeysLogic.openBody("omp", "  ")).has("model"));
        assertFalse(new JSONObject(PaneKeysLogic.openBody("claude", null)).has("model"));
        assertEquals("qwen\"3", new JSONObject(PaneKeysLogic.openBody("omp", " qwen\"3 ")).getString("model"));
    }

    @Test
    public void typedSymbolsAndCommandsSurviveJson() throws Exception {
        assertEquals("\\", new JSONObject(PaneKeysLogic.textBody("\\")).getString("text"));
        assertEquals("echo \"$HOME\" | wc", new JSONObject(PaneKeysLogic.lineBody("echo \"$HOME\" | wc")).getString("line"));
        assertEquals("C-d", new JSONObject(PaneKeysLogic.keyBody("C-d")).getString("key"));
    }

    @Test
    public void theServersNewestMatchIsTheGhostAndNoMatchIsNone() throws Exception {
        assertEquals("fix(mobile): a", PaneKeysHistory.first("{\"ok\":true,\"subjects\":[\"fix(mobile): a\",\"fix(mobile): b\"]}", "subjects"));
        assertEquals(null, PaneKeysHistory.first("{\"ok\":true,\"subjects\":[]}", "subjects"));
        assertEquals("ls -la", PaneKeysHistory.first("{\"commands\":[\"ls -la\"]}", "commands"));
    }

    @Test
    public void ctrlLettersReadAsControl() {
        assertEquals("Control D", PaneKeysLogic.ctrlName("C-d"));
    }
}
