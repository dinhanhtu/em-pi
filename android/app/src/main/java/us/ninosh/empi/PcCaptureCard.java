package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;

import java.io.File;
import java.io.FileOutputStream;
import java.util.function.Consumer;

/** Five seconds of the PC's microphone played on the phone, and one camera frame (web panel "Capture" card). Nothing is captured until a tap. */
final class PcCaptureCard {
    private static final int SECONDS = 5;

    private final Activity host;
    private final Consumer<String> say;
    private final ClipPlayer player;
    private final PcPicture frame;
    private final Button listen;
    private final Button camera;
    private boolean busy;

    PcCaptureCard(Activity host, Palette p, Card card, Consumer<String> say) {
        this.host = host;
        this.say = say;
        player = new ClipPlayer(host);
        frame = new PcPicture(host, "Camera frame");
        card.body.addView(UiKit.text(host, "Capture", 16, p.text, true));
        listen = UiKit.button(host, p, "Listen " + SECONDS + " s", UiKit.PRIMARY, v -> listen());
        camera = UiKit.button(host, p, "Camera", UiKit.PLAIN, v -> snap());
        card.body.addView(UiKit.bar(host, listen, camera), UiKit.wide(host, 8));
        card.body.addView(frame.view, UiKit.wide(host, 8));
    }

    /** Whether the PC has a camera: the button is only there when it does. */
    void hasCamera(boolean yes) {
        camera.setVisibility(yes ? android.view.View.VISIBLE : android.view.View.GONE);
    }

    private void listen() {
        if (busy) return;
        busy = true;
        listen.setText("Listening\u2026");
        Bg.run(host, () -> {
            byte[] wav = NativeApi.postBytes(host, "/pcnode/api/mic", PcLogic.micBody(SECONDS));
            File clip = new File(host.getCacheDir(), "pc-mic.wav");
            try (FileOutputStream out = new FileOutputStream(clip)) {
                out.write(wav);
            }
            return clip;
        }, (clip, e) -> {
            if (e != null) {
                ended(PcLogic.words(e));
                return;
            }
            listen.setText("Playing\u2026");
            Bg.run(host, () -> player.play(clip, 1f, () -> true), (done, err) -> ended(err == null ? null : PcLogic.words(err)));
        });
    }

    private void ended(String problem) {
        busy = false;
        listen.setText("Listen " + SECONDS + " s");
        if (problem != null) say.accept(problem);
    }

    private void snap() {
        camera.setEnabled(false);
        Bg.run(host, () -> PcPicture.decode(NativeApi.postBytes(host, "/pcnode/api/camera", "{}")), (bmp, e) -> {
            camera.setEnabled(true);
            if (e != null) say.accept(PcLogic.words(e));
            else if (bmp == null) say.accept("The camera's answer was not a picture.");
            else frame.show(bmp);
        });
    }
}
