package us.ninosh.empi;

import android.content.Context;
import android.view.Menu;
import android.view.View;
import android.widget.Button;
import android.widget.PopupMenu;

/** The reply mode as one button in the message box's tool row: it names the chosen mode and opens the three to pick from. */
final class ComposeModeButton {
    interface Pick {
        void picked(String mode);
    }

    /** What each mode does, in a few words, for the menu. */
    private static final String[] SHORT = {"full answers", "short replies", "final report only"};

    private final Context ctx;
    private final Button button;
    private final Pick pick;
    private String mode = ComposeMode.CHAT;

    ComposeModeButton(Context ctx, Palette p, Pick pick) {
        this.ctx = ctx;
        this.pick = pick;
        button = UiKit.button(ctx, p, "Chat", UiKit.PRIMARY, v -> menu());
        show(ComposeMode.CHAT);
    }

    View view() {
        return button;
    }

    private void menu() {
        PopupMenu m = new PopupMenu(ctx, button);
        for (int i = 0; i < ComposeMode.ALL.length; i++) {
            String name = ComposeMode.ALL[i];
            m.getMenu().add(Menu.NONE, i, i, ComposeMode.label(name) + ": " + SHORT[i]).setCheckable(true).setChecked(name.equals(mode));
        }
        m.getMenu().setGroupCheckable(Menu.NONE, true, true);
        m.setOnMenuItemClickListener(item -> {
            pick.picked(ComposeMode.ALL[item.getItemId()]);
            return true;
        });
        m.show();
    }

    /** Names `mode` on the button. */
    void show(String mode) {
        this.mode = mode;
        button.setText(ComposeMode.label(mode) + " \u25BE");
        button.setContentDescription("Reply mode: " + ComposeMode.label(mode) + ". " + ComposeMode.hint(mode));
    }
}
