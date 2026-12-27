package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ComposeLimitsTest {
    @Test
    public void aBigPhotoIsScaledToTheLongestSideKeepingItsShape() {
        assertArrayEquals(new int[] {2048, 1536}, ComposeLimits.fit(4000, 3000, 2048));
        assertArrayEquals(new int[] {1536, 2048}, ComposeLimits.fit(3000, 4000, 2048));
    }

    @Test
    public void aSmallPictureIsNeverEnlargedAndAThinOneKeepsAPixel() {
        assertArrayEquals(new int[] {100, 50}, ComposeLimits.fit(100, 50, 2048));
        assertArrayEquals(new int[] {1, 2048}, ComposeLimits.fit(1, 10000, 2048));
    }

    @Test
    public void imagesAreRecognisedByTypeOrByName() {
        assertTrue(ComposeLimits.isImage("x", "image/heic"));
        assertTrue(ComposeLimits.isImage("shot.PNG", null));
        assertFalse(ComposeLimits.isImage("notes.txt", "text/plain"));
        assertTrue(ComposeLimits.isPlainImage("image/png"));
        assertFalse(ComposeLimits.isPlainImage("image/heic"));
    }

    @Test
    public void theServersSizeWordingIsUsedForEmptyAndOversizeFiles() {
        assertEquals("Image must be 1 byte to 15 MB.", ComposeLimits.tooBig(true, 0));
        assertEquals("Image must be 1 byte to 15 MB.", ComposeLimits.tooBig(true, ComposeLimits.MAX_IMAGE_BYTES + 1));
        assertNull(ComposeLimits.tooBig(true, ComposeLimits.MAX_IMAGE_BYTES));
        assertEquals("File must be 1 byte to 50 MB.", ComposeLimits.tooBig(false, ComposeLimits.MAX_FILE_BYTES + 1));
        assertNull(ComposeLimits.tooBig(false, 1));
    }

    @Test
    public void onlyDocumentsAndImagesAreTaken() {
        assertNull(ComposeLimits.refuse("report.PDF", null));
        assertNull(ComposeLimits.refuse("photo", "image/heic"));
        assertEquals("Attach a document (docx, xlsx, pptx, pdf, txt, csv) or an image.", ComposeLimits.refuse("setup.exe", "application/x-msdownload"));
        assertEquals("Attach a document (docx, xlsx, pptx, pdf, txt, csv) or an image.", ComposeLimits.refuse("noextension", null));
    }

    @Test
    public void aFailureNamesWhatWasPicked() {
        assertEquals("Could not attach picture (unknown type, 0 bytes): boom", ComposeLimits.attachFailure("boom", "", null, -5));
        assertEquals("Could not attach a.pdf (application/pdf, 12 bytes): unknown error", ComposeLimits.attachFailure(null, "a.pdf", "application/pdf", 12));
    }
}
