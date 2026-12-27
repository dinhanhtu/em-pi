package us.ninosh.empi;

import android.net.Uri;

import java.util.function.Consumer;

/** What the steward desk needs from the app around it: showing a pane, the file picker and the microphone prompt. */
interface StewardHost {
    /** Shows that pane (a project the steward just opened, or a need in the list). */
    void openPane(String paneId);

    /** Whether the app can open the system file picker; without it the Attach button is left out. */
    boolean canPickFile();

    /** Opens the picker; `got` receives the chosen file once, or is never called when the person backs out. */
    void pickFile(Consumer<Uri> got);

    /** Shows Android's RECORD_AUDIO prompt. */
    void askMicrophone();
}
