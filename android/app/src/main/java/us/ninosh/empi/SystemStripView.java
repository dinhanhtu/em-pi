package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.function.Consumer;

/**
 * Host battery, CPU, RAM and disk read from GET /api/system at most once a minute.
 * In expandable mode (StatsScreen) it opens to verbose bars; in compact mode (under BottomDock)
 * it shows a single severity-sorted frosted line ("Bat 100%  CPU 6%  RAM 42%  120G") that opens the same bars above it on tap.
 */
final class SystemStripView {
    private static final long PERIOD_MS = 60_000;

    final LinearLayout view;
    private final Activity host;
    private Palette p;
    private final Consumer<String> backend;
    private final boolean compact;
    /** The bottom strip's tap opens the bars, so This PC needs its own way in: a button under them. Null where the card sits on Stats, which has none. */
    private final Runnable openPc;
    private SystemStripInfo info;
    private long readAt;
    private boolean reading;
    private boolean running;
    private boolean open;
    private final Runnable tick = () -> {
        if (running) poll(System.currentTimeMillis());
    };

    /** Expandable card mode (StatsScreen). */
    SystemStripView(Activity host, Palette p, Consumer<String> backend) {
        this(host, p, backend, false, null);
    }

    /** Compact frosted bottom strip mode (NativeHomeActivity under BottomDock). */
    static SystemStripView compact(Activity host, Palette p, Consumer<String> backend, Runnable openPc) {
        return new SystemStripView(host, p, backend, true, openPc);
    }

    private SystemStripView(Activity host, Palette p, Consumer<String> backend, boolean compact, Runnable openPc) {
        this.host = host;
        this.p = p;
        this.backend = backend;
        this.compact = compact;
        this.openPc = openPc;
        open = !compact && PaneListPrefs.flag(host, PaneListPrefs.SYSTEM_OPEN, false);
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
    }

    void start() {
        if (running) return;
        running = true;
        poll(System.currentTimeMillis());
    }

    void stop() {
        running = false;
        view.removeCallbacks(tick);
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    /** Reads again when the last read is a minute old. Errors keep what was shown: a blip is not worth a banner. */
    void poll(long now) {
        if (reading || now - readAt < PERIOD_MS) {
            if (running && !reading) view.postDelayed(tick, Math.max(1000L, PERIOD_MS - (now - readAt)));
            return;
        }
        reading = true;
        Bg.run(host, () -> SystemStripInfo.parse(NativeApi.get(host, "/api/system")), (read, e) -> {
            reading = false;
            if (read != null) {
                readAt = System.currentTimeMillis();
                info = read;
                if (backend != null) backend.accept(read.paneBackend);
                draw();
            }
            if (running) view.postDelayed(tick, PERIOD_MS);
        });
    }

    private void draw() {
        view.removeAllViews();
        if (info == null || info.empty()) {
            view.setVisibility(View.GONE);
            return;
        }
        view.setVisibility(View.VISIBLE);
        if (compact) {
            drawCompact();
            return;
        }
        Card card = new Card(host).pill(p);
        TextView line = UiKit.text(host, summary(), 14, p.text, false);
        line.setSingleLine(true);
        line.setEllipsize(android.text.TextUtils.TruncateAt.END);
        line.setPadding(0, UiKit.dp(host, 8), 0, UiKit.dp(host, 8));
        View.OnClickListener toggle = v -> {
            open = !open;
            PaneListPrefs.setFlag(host, PaneListPrefs.SYSTEM_OPEN, open);
            draw();
        };
        line.setOnClickListener(toggle);
        line.setContentDescription("Host battery, CPU, memory and disk. " + (open ? "Hide the host details" : "Show battery, CPU, RAM and disk"));
        ImageView chevron = NavGlyph.button(host, R.drawable.ic_nav_chevron, p.muted, toggle);
        chevron.setRotation(open ? 90 : 0);
        chevron.setContentDescription(open ? "Hide the host details" : "Show battery, CPU, RAM and disk");
        LinearLayout head = UiKit.row(host);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.addView(line, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(chevron);
        card.body.addView(head);
        if (open) rows(card.body);
        view.addView(card, UiKit.wide(host, 8));
    }

    /** The battery, CPU, RAM and disk bars: the open part of the Stats card and of the bottom strip. */
    private void rows(LinearLayout into) {
        if (info.battery != null) {
            long min = info.battery.optLong("minutesLeft", 0);
            row(into, "Battery", info.battery.optDouble("percent"), part("battery").tone, SystemStripInfo.num(info.battery.optDouble("percent")) + "% \u00b7 "
                    + (min > 0 ? SystemStripInfo.minutesLabel(min) + " left" : info.battery.optString("status").toLowerCase(java.util.Locale.ROOT)));
        }
        if (info.cpu != null) {
            String load = info.cpu.isNull("load1") ? "" : String.format(java.util.Locale.ROOT, " \u00b7 load %.1f", info.cpu.optDouble("load1"));
            row(into, "CPU", info.cpu.optDouble("percent"), part("cpu").tone, SystemStripInfo.num(info.cpu.optDouble("percent")) + "% of " + info.cpu.optInt("cores") + " cores" + load);
        }
        if (info.memory != null) {
            double swap = info.memory.optDouble("swapUsedBytes");
            row(into, "RAM", info.ramUsedPct(), part("ram").tone, SystemStripInfo.bytesLabel(info.memory.optDouble("usedBytes")) + " of " + SystemStripInfo.bytesLabel(info.memory.optDouble("totalBytes"))
                    + (swap >= 256.0 * 1024 * 1024 ? " \u00b7 swap " + SystemStripInfo.bytesLabel(swap) : ""));
        }
        if (info.disk != null) row(into, "Disk", info.diskFreePct(), part("disk").tone, SystemStripInfo.bytesLabel(info.disk.optDouble("freeBytes")) + " free");
    }

    private void drawCompact() {
        SpannableStringBuilder s = new SpannableStringBuilder();
        List<SystemStripInfo.Part> parts = info.compactParts();
        // the bars open upwards from the strip, so the arrow points up while they are closed
        s.append(open ? "\u25be  " : "\u25b4  ");
        for (int i = 0; i < parts.size(); i++) {
            if (i > 0) s.append("  ");
            int from = s.length();
            s.append(parts.get(i).text);
            if (parts.get(i).tone != 0) {
                s.setSpan(new ForegroundColorSpan(color(parts.get(i).tone)), from, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
        }
        TextView bar = UiKit.text(host, s, 12, p.dockText, false);
        bar.setSingleLine(true);
        bar.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.setGravity(Gravity.CENTER);
        bar.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 4), UiKit.dp(host, 12), UiKit.dp(host, 4));
        bar.setBackground(UiKit.shape(host, p.sheet, p.dockHair, 0.3f, 14));
        bar.setContentDescription("PC status: " + s + ". " + (open ? "Hide the host details" : "Show battery, CPU, RAM and disk"));
        bar.setOnClickListener(v -> {
            open = !open;
            draw();
        });
        if (open) {
            LinearLayout panel = UiKit.column(host);
            panel.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 8), UiKit.dp(host, 12), UiKit.dp(host, 8));
            panel.setBackground(UiKit.shape(host, p.sheet, p.dockHair, 0.3f, 14));
            rows(panel);
            if (openPc != null) panel.addView(UiKit.button(host, p, "Open This PC", UiKit.PLAIN, v -> {
                open = false;
                draw();
                openPc.run();
            }), UiKit.wide(host, 8));
            view.addView(panel, UiKit.lp(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 0, UiKit.dp(host, 6), 0, 0));
        }
        view.addView(bar, UiKit.lp(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 0, UiKit.dp(host, 6), 0, 0));
    }

    private SystemStripInfo.Part part(String key) {
        for (SystemStripInfo.Part part : info.parts()) if (part.key.equals(key)) return part;
        return null;
    }

    private int color(int tone) {
        return tone == 0 ? p.ok : tone == 1 ? p.warn : p.bad;
    }

    private CharSequence summary() {
        SpannableStringBuilder s = new SpannableStringBuilder("This computer");
        List<SystemStripInfo.Part> parts = info.parts();
        for (int i = 0; i < parts.size(); i++) {
            s.append(" \u00b7 ");
            int from = s.length();
            s.append(parts.get(i).text);
            if (parts.get(i).tone != 0) s.setSpan(new ForegroundColorSpan(color(parts.get(i).tone)), from, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return s;
    }

    private void row(LinearLayout into, String name, double pct, int tone, String note) {
        LinearLayout r = UiKit.row(host);
        r.setGravity(Gravity.CENTER_VERTICAL);
        TextView n = UiKit.text(host, name, 13, p.muted, true);
        r.addView(n, new LinearLayout.LayoutParams(UiKit.dp(host, 56), LinearLayout.LayoutParams.WRAP_CONTENT));
        int shown = (int) Math.max(2, Math.min(100, Math.round(pct)));
        LinearLayout track = UiKit.row(host);
        track.setBackground(UiKit.shape(host, p.wash(p.muted, 0.15f), p.wash(p.muted, 0.15f), 0, 4));
        View fill = new View(host);
        fill.setBackground(UiKit.shape(host, color(tone), color(tone), 0, 4));
        track.addView(fill, new LinearLayout.LayoutParams(0, UiKit.dp(host, 8), shown));
        track.addView(new View(host), new LinearLayout.LayoutParams(0, UiKit.dp(host, 8), 100 - shown));
        r.addView(track, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView t = UiKit.text(host, note, 13, p.text, false);
        t.setPadding(UiKit.dp(host, 8), 0, 0, 0);
        r.addView(t, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        into.addView(r);
    }
}
