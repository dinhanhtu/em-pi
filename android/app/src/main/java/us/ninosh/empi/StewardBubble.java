package us.ninosh.empi;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.drawable.ColorDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * The steward (web/src/ui/StewardBubble.tsx) as a round button over every screen, with the waiting or working count on
 * it; a tap opens the steward's desk in a bottom sheet with a shortcut to the Console. The bubble reads the panes itself,
 * so the desk keeps reporting on whichever screen is open. It can be dragged out of the way of a composer; the
 * place is remembered for the tab screens and for the others (which have no dock) separately.
 */
final class StewardBubble {
    private static final long PERIOD_MS = 3000;
    private static final int SIZE_DP = 52;
    private static final int MARGIN_DP = 14;
    /** Over a pane's composer: no dock to rest on, so it rests higher. */
    private static final int DEEP_DP = 150;

    private static final class Snapshot {
        final List<PaneInfo> panes;
        final List<GateInfo> openGates;

        Snapshot(List<PaneInfo> panes, List<GateInfo> openGates) {
            this.panes = panes;
            this.openGates = openGates;
        }
    }

    private final Activity host;
    private final StewardHost steward;
    private final Runnable openConsole;
    private final FrameLayout overlay;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = this::read;
    private FrameLayout bubble;
    private TextView badge;
    private StewardDesk desk;
    private Palette p;
    private Dialog sheet;
    private boolean running;
    private boolean inFlight;
    private int dockPx;
    /** Whether the bubble rests in the bottom-right corner over a pane, where a pane's Latest button would collide with it. */
    private static boolean cornerRight;

    StewardBubble(Activity host, Palette p, StewardHost steward, Runnable openConsole) {
        this.host = host;
        this.steward = steward;
        this.openConsole = openConsole;
        overlay = new FrameLayout(host);
        relook(p);
    }

    /** Covers the screen (inside the system bars) and takes no touch of its own, so the screens below keep theirs. */
    FrameLayout view() {
        return overlay;
    }

    /** The colours changed: the bubble and the desk are made again and the next read fills the desk. */
    void relook(Palette look) {
        dismiss();
        p = look;
        if (desk != null) desk.shutdown();
        desk = new StewardDesk(host, p, steward, this::read);
        if (bubble != null) overlay.removeView(bubble);
        bubble = new FrameLayout(host);
        bubble.setBackground(UiKit.ripple(host, p, UiKit.accentFill(host, p, 26), true, 26));
        bubble.setElevation(UiKit.dp(host, 6));
        bubble.addView(NavGlyph.icon(host, R.drawable.ic_nav_steward, p.accentFg, 26), new FrameLayout.LayoutParams(UiKit.dp(host, 26), UiKit.dp(host, 26), Gravity.CENTER));
        badge = NavGlyph.badge(host, Gravity.TOP | Gravity.END);
        bubble.addView(badge);
        bubble.setOnClickListener(v -> open());
        bubble.setOnTouchListener(new BubbleDrag(host, this::dragged));
        overlay.addView(bubble);
        place();
        if (running) read();
    }

    /** The dock's height while the tab screens are in front, 0 while a pane or another page covers it. */
    void dock(int heightPx) {
        dockPx = heightPx;
        place();
    }

    /** Out of sight while the keyboard is up, so it never covers what is being typed. */
    void keyboard(boolean up) {
        bubble.setVisibility(up ? View.GONE : View.VISIBLE);
    }

    void start() {
        running = true;
        read();
    }

    /** The app left the front: nothing is read aloud or recorded, a report still being written is dropped. */
    void stop() {
        running = false;
        handler.removeCallbacks(tick);
        desk.stop();
        dismiss();
    }

    void shutdown() {
        stop();
        desk.shutdown();
    }

    void dismiss() {
        if (sheet != null) sheet.dismiss();
    }

    private void read() {
        handler.removeCallbacks(tick);
        if (!running || inFlight) return;
        inFlight = true;
        Bg.run(host, () -> {
            List<PaneInfo> panes = PaneInfo.parse(NativeApi.get(host, "/api/panes"));
            List<GateInfo> openGates = new ArrayList<>();
            try {
                for (GateInfo g : GateInfo.parse(NativeApi.get(host, "/api/gates"))) {
                    if (g.open()) openGates.add(g);
                }
            } catch (Exception ignored) {
                // Keep panes updating even if /api/gates fails momentarily.
            }
            return new Snapshot(panes, openGates);
        }, (snap, error) -> {
            inFlight = false;
            if (snap != null) show(snap.panes, snap.openGates);
            if (running) handler.postDelayed(tick, PERIOD_MS);
        });
    }

    private void show(List<PaneInfo> panes, List<GateInfo> openGates) {
        long now = System.currentTimeMillis();
        desk.update(panes, openGates, now);
        StewardLogic.Desk glance = desk.glance();
        int need = glance.waiting.size() + openGates.size();
        NavGlyph.count(badge, need > 0 ? need : glance.working);
        int fill = need > 0 ? 0xFFFFC94D : p.surface;
        badge.setBackground(UiKit.shape(host, fill, need > 0 ? fill : p.border, 1, 999));
        badge.setTextColor(need > 0 ? 0xFF1B1300 : p.text);
        String summary = StewardLogic.deskSummary(glance);
        if (!openGates.isEmpty()) summary = openGates.size() + (openGates.size() == 1 ? " pending approval" : " pending approvals") + " \u00b7 " + summary;
        bubble.setContentDescription("Steward: " + summary);
    }

    private String placeKey() {
        return "steward-bubble-" + (dockPx > 0 ? "tab" : "deep");
    }

    /** "r:120": the side it rests on and its bottom edge's height above the overlay's, in dp. */
    private void place() {
        if (bubble == null) return;
        int size = UiKit.dp(host, SIZE_DP);
        String saved = PaneListPrefs.text(host, placeKey(), "");
        // over a pane the right side holds its Latest chip and Send buttons, so it rests on the left there
        boolean left = saved.isEmpty() ? dockPx == 0 : saved.startsWith("l:");
        int bottom = dockPx > 0 ? dockPx + UiKit.dp(host, MARGIN_DP) : UiKit.dp(host, DEEP_DP);
        if (saved.matches("[lr]:\\d+")) bottom = UiKit.dp(host, Integer.parseInt(saved.substring(2)));
        setSpot(left, bottom, size);
    }

    /** How far in from the right edge a pane's floating Latest/Top button must sit to stay clear of the bubble, in px. */
    static int clearRight(Activity host, int baseDp) {
        return UiKit.dp(host, cornerRight ? baseDp + SIZE_DP + 8 : baseDp);
    }

    private void setSpot(boolean left, int bottomPx, int size) {
        int margin = UiKit.dp(host, MARGIN_DP);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(size, size, Gravity.BOTTOM | (left ? Gravity.START : Gravity.END));
        lp.setMargins(left ? margin : 0, 0, left ? 0 : margin, bottomPx);
        bubble.setLayoutParams(lp);
        cornerRight = !left && dockPx == 0;
    }

    private void dragged(float rawX, float rawY, boolean dropped) {
        int[] at = new int[2];
        overlay.getLocationOnScreen(at);
        int size = UiKit.dp(host, SIZE_DP);
        // keeps it inside the screen and below the top bar
        int bottom = Math.max(UiKit.dp(host, 8), Math.min(overlay.getHeight() - Math.round(rawY - at[1]) - size / 2, overlay.getHeight() - size - UiKit.dp(host, 72)));
        boolean left = rawX - at[0] < overlay.getWidth() / 2f;
        setSpot(left, bottom, size);
        if (dropped) PaneListPrefs.setText(host, placeKey(), (left ? "l:" : "r:") + Math.round(bottom / host.getResources().getDisplayMetrics().density));
    }

    private void open() {
        if (sheet != null) return;
        Dialog d = new Dialog(host, android.R.style.Theme_Material_NoActionBar);
        LinearLayout panel = UiKit.column(host);
        panel.setBackground(UiKit.shape(host, p.bg, p.border, 1, 18));
        int pad = UiKit.dp(host, 12);
        LinearLayout head = UiKit.row(host);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(pad, pad, pad, pad / 2);
        head.addView(UiKit.text(host, "Steward", 18, p.text, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(UiKit.button(host, p, "Console", UiKit.PLAIN, v -> {
            d.dismiss();
            openConsole.run();
        }));
        head.addView(UiKit.button(host, p, "\u00d7", UiKit.PLAIN, v -> d.dismiss()), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        panel.addView(head);
        ScrollView scroll = new ScrollView(host);
        ViewGroup old = (ViewGroup) desk.view.getParent();
        if (old != null) old.removeView(desk.view);
        desk.view.setVisibility(View.VISIBLE);
        LinearLayout body = UiKit.column(host);
        body.setPadding(pad, 0, pad, pad);
        body.addView(desk.view);
        scroll.addView(body, new ViewGroup.LayoutParams(-1, -2));
        panel.addView(scroll, new LinearLayout.LayoutParams(-1, -2));
        FrameLayout root = new FrameLayout(host);
        root.addView(panel, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        d.setContentView(root);
        d.setOnDismissListener(x -> {
            body.removeView(desk.view);
            sheet = null;
        });
        Window w = d.getWindow();
        if (w != null) {
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.setBackgroundDrawable(new ColorDrawable(0));
            w.setDimAmount(0.45f);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
            SheetInsets.fit(w, root);
        }
        sheet = d;
        d.show();
    }
}
