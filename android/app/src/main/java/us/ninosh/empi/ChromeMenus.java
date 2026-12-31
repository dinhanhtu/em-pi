package us.ninosh.empi;

import android.app.Activity;
import android.view.Menu;
import android.view.View;
import android.widget.PopupMenu;
import android.widget.Toast;

/** The two menus behind the top icon bar: snooze (web `/api/snooze`, on the bell's long press and in Recent alerts) and the "more" dots for what has no button of its own. */
final class ChromeMenus {
    private ChromeMenus() {}

    /** The minutes the server accepts, and what each is called; 0 ends a snooze. */
    private static final int[] MINUTES = {60, 240, 0};
    private static final String[] NAME = {"Snooze notifications for 1 hour", "Snooze notifications for 4 hours", "End the snooze"};

    static void snooze(Activity host, View anchor) {
        PopupMenu m = new PopupMenu(host, anchor);
        for (int i = 0; i < MINUTES.length; i++) m.getMenu().add(Menu.NONE, i, i, NAME[i]);
        m.setOnMenuItemClickListener(item -> {
            int minutes = MINUTES[item.getItemId()];
            Bg.run(host, () -> NativeApi.post(host, "/api/snooze", "{\"minutes\":" + minutes + "}"), (r, e) ->
                Toast.makeText(host, e != null ? "Could not reach the server." : minutes == 0 ? "Snooze ended." : "Notifications held for " + (minutes / 60) + (minutes == 60 ? " hour." : " hours."), Toast.LENGTH_SHORT).show());
            return true;
        });
        m.show();
    }

    /** Gemini notes (with their waiting count), This PC, Devices and pairing, the full Dashboard, and the switch to the old app. */
    static void more(Activity host, View anchor, int gemini, boolean classic, Runnable openGemini, Runnable openPc, Runnable openDevices, Runnable openDashboard, Runnable switchApp) {
        PopupMenu m = new PopupMenu(host, anchor);
        Runnable[] action = {openGemini, openPc, openDevices, openDashboard, switchApp};
        m.getMenu().add(Menu.NONE, 0, 0, gemini > 0 ? "Gemini notes (" + gemini + ")" : "Gemini notes");
        m.getMenu().add(Menu.NONE, 1, 1, "This PC");
        m.getMenu().add(Menu.NONE, 2, 2, "Devices and pairing");
        m.getMenu().add(Menu.NONE, 3, 3, "Dashboard");
        m.getMenu().add(Menu.NONE, 4, 4, classic ? "Switch to the new app" : "Switch to the old app");
        m.setOnMenuItemClickListener(item -> {
            action[item.getItemId()].run();
            return true;
        });
        m.show();
    }
}
