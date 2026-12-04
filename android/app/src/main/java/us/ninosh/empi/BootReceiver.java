package us.ninosh.empi;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts the event service again after a reboot or an app update. */
public final class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) EventService.start(ctx);
    }
}
