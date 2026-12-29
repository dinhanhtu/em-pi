package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.List;

/** What the "+" of the message box opens (web composer-tools): the camera and the recent pictures. Either one closes it again. */
final class ComposeTray {
    private final Button plus;
    private final LinearLayout tray;
    private final ComposeRecent recent;
    private boolean open;

    ComposeTray(Activity host, Palette p, ComposeAttach attach) {
        plus = UiKit.button(host, p, "+", UiKit.PLAIN, v -> show(!open));
        plus.setMinWidth(UiKit.dp(host, 44));
        recent = new ComposeRecent(host, p, (picture, thumb) -> {
            show(false);
            attach.add(picture.path, thumb);
        });
        Button camera = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> {
            show(false);
            attach.shoot();
        });
        camera.setText(UiKit.picture(host, R.drawable.ic_camera, p.text));
        camera.setMinWidth(UiKit.dp(host, 44));
        camera.setContentDescription("Take a photo");
        tray = UiKit.row(host);
        tray.addView(camera);
        LinearLayout.LayoutParams strip = UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0);
        strip.weight = 1f;
        tray.addView(recent.view(), strip);
        show(false);
    }

    /** The "+" button, for the tools row. */
    View plus() {
        return plus;
    }

    /** The tray itself, shut until the "+" is tapped. */
    View view() {
        return tray;
    }

    /** The paths already in the message, so the strip shows those pictures taken. */
    void taken(List<String> paths) {
        recent.taken(paths);
    }

    private void show(boolean on) {
        boolean was = open;
        open = on;
        tray.setVisibility(on ? View.VISIBLE : View.GONE);
        plus.setText(on ? "\u00d7" : "+");
        plus.setContentDescription(on ? "Hide camera and recent pictures" : "Show camera and recent pictures");
        if (on && !was) recent.open();
        else if (!on && was) recent.close();
    }
}
