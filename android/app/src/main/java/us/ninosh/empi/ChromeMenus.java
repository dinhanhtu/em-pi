package us.ninosh.empi;

import android.app.Activity;
import android.view.Menu;
import android.view.View;
import android.widget.PopupMenu;
import android.widget.Toast;

/** The two menus behind the top icon bar: the snooze moon (web `/api/snooze`) and the "more" dots for what has no button of its own. */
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

    /** Inbox (with its waiting count), the full Dashboard, and the switch to the old app. */
    static void more(Activity host, View anchor, int inbox, boolean classic, Runnable openInbox, Runnable openDashboard, Runnable switchApp) {
        PopupMenu m = new PopupMenu(host, anchor);
        m.getMenu().add(Menu.NONE, 0, 0, inbox > 0 ? "Inbox (" + inbox + ")" : "Inbox");
        m.getMenu().add(Menu.NONE, 1, 1, "Dashboard");
        m.getMenu().add(Menu.NONE, 2, 2, classic ? "Switch to the new app" : "Switch to the old app");
        m.setOnMenuItemClickListener(item -> {
            (item.getItemId() == 0 ? openInbox : item.getItemId() == 1 ? openDashboard : switchApp).run();
            return true;
        });
        m.show();
    }
}
