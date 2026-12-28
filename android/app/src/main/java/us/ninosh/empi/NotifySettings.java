package us.ninosh.empi;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.content.res.ColorStateList;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;

import java.util.TimeZone;
import java.util.function.Consumer;

/**
 * The "Notifications" section of Devices (web NotifyPrefs.tsx and AndroidNotify.tsx): this app's switch, which kinds this
 * phone shows and its quiet hours. The choices are kept in the app's own preferences and read by NotifyFilter for each event.
 */
final class NotifySettings {
    private final Activity host;
    private final Consumer<Boolean> appSwitch;
    private Palette p;
    private final LinearLayout root;
    private final DigestPanel digest;
    private boolean open;

    NotifySettings(Activity host, Palette p, Consumer<Boolean> appSwitch) {
        this.host = host;
        this.p = p;
        this.appSwitch = appSwitch;
        root = UiKit.column(host);
        digest = new DigestPanel(host, p);
        build();
    }

    View view() {
        return root;
    }

    void relook(Palette next) {
        p = next;
        digest.relook(next);
        build();
    }

    private void build() {
        root.removeAllViews();
        Button toggle = UiKit.button(host, p, open ? "Notifications \u25b4" : "Notifications \u25be", UiKit.PLAIN, v -> {
            open = !open;
            if (open) digest.load();
            build();
        });
        toggle.setContentDescription("Notification settings");
        root.addView(toggle, UiKit.wide(host, 0));
        if (!open) return;
        root.addView(check("Notifications in this app. Choose which kinds below.", Session.notificationsOn(host), appSwitch), UiKit.wide(host, 8));
        String prefs = Session.notifyPrefs(host);
        root.addView(UiKit.text(host, "On this phone", 13, p.muted, true), UiKit.wide(host, 12));
        for (String[] kind : NotifyPrefsLogic.KINDS) {
            root.addView(check(NotifyPrefsLogic.line(kind), NotifyPrefsLogic.on(prefs, kind[0]), on -> store(NotifyPrefsLogic.with(Session.notifyPrefs(host), kind[0], on))), UiKit.wide(host, 2));
        }
        String[] quiet = NotifyPrefsLogic.quiet(prefs);
        root.addView(check("Quiet hours \u00b7 hold every notification back", quiet != null, on -> {
            store(NotifyPrefsLogic.withQuiet(Session.notifyPrefs(host), on ? new String[] {"22:00", "07:00", TimeZone.getDefault().getID()} : null));
            build();
        }), UiKit.wide(host, 2));
        if (quiet != null) root.addView(quietTimes(quiet), UiKit.wide(host, 2));
        root.addView(digest.view(), UiKit.wide(host, 12));
    }

    private View quietTimes(String[] quiet) {
        LinearLayout times = UiKit.row(host);
        times.addView(timeButton("From " + quiet[0], quiet[0], t -> change(0, t)));
        times.addView(timeButton("To " + quiet[1], quiet[1], t -> change(1, t)), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        return times;
    }

    private Button timeButton(String label, String at, Consumer<String> chosen) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, v -> new TimePickerDialog(host,
            (picker, h, m) -> chosen.accept(NotifyPrefsLogic.time(h, m)), NotifyPrefsLogic.hour(at), NotifyPrefsLogic.minute(at), true).show());
        b.setContentDescription(label);
        return b;
    }

    private void change(int end, String time) {
        String json = Session.notifyPrefs(host);
        String[] quiet = NotifyPrefsLogic.quiet(json);
        if (quiet == null) return;
        quiet[end] = time;
        store(NotifyPrefsLogic.withQuiet(json, quiet));
        build();
    }

    private void store(String json) {
        Session.prefs(host).edit().putString(Session.KEY_NOTIFY_PREFS, json).apply();
    }

    /** A checkbox in the palette, with its words beside it; `changed` hears each tap. */
    static CheckBox check(Activity host, Palette p, String words, boolean on, Consumer<Boolean> changed) {
        CheckBox box = new CheckBox(host);
        box.setText(words);
        box.setTextSize(14);
        box.setTextColor(p.text);
        box.setButtonTintList(ColorStateList.valueOf(p.accent));
        box.setMinHeight(UiKit.dp(host, 44));
        box.setChecked(on);
        box.setOnCheckedChangeListener((b, now) -> changed.accept(now));
        return box;
    }

    private CheckBox check(String words, boolean on, Consumer<Boolean> changed) {
        return check(host, p, words, on, changed);
    }
}
