package us.ninosh.empi;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The pane page's decisions that need no view (afterSendHash, otherWaitingNotice, gitChipText in web/src/logic.ts and git.ts). */
final class PaneScreenLogic {
    /** {@link #afterSend} answers this when the page should leave for the pane list. */
    static final String LIST = "";

    static final String CLOSED = "This pane has closed: its agent or terminal ended, or tmux restarted.";
    static final String BAD_ADDRESS = "This link's pane address is not one this dashboard uses, so no pane can answer it. Pick the pane from the list.";
    static final int MIN_BUMP = -2;
    static final int MAX_BUMP = 12;

    private PaneScreenLogic() {}

    /** Where a sent message or answered prompt leaves to: null stays, {@link #LIST} the list, else the next pane of the walk (the list at its end). */
    static String afterSend(boolean back, boolean next, String nextId) {
        if (!back) return null;
        return next && nextId != null ? nextId : LIST;
    }

    /** What the page says in place of the pane when the server answered that it is gone, or null while it may still answer. */
    static String closedText(String error) {
        if ("Pane no longer exists.".equals(error)) return CLOSED;
        if ("Bad pane id.".equals(error)) return BAD_ADDRESS;
        return null;
    }

    /** One banner for the other agent panes waiting on you: label, and the pane to open (null for the list). */
    static final class Waiting {
        final String label;
        final String paneId;

        Waiting(String label, String paneId) {
            this.label = label;
            this.paneId = paneId;
        }
    }

    static Waiting otherWaiting(List<PaneInfo> panes, String currentId) {
        List<PaneInfo> waiting = new ArrayList<>();
        for (PaneInfo pane : PaneOrder.sort(panes)) {
            if (!pane.id.equals(currentId) && pane.agent != null && "attention".equals(pane.status)) waiting.add(pane);
        }
        if (waiting.isEmpty()) return null;
        if (waiting.size() == 1) return new Waiting(title(waiting.get(0).name, waiting.get(0).cwd) + " needs you", waiting.get(0).id);
        return new Waiting(waiting.size() + " other panes need you", null);
    }

    /** What to call a pane: the name it was given, else its project folder. */
    static String title(String name, String cwd) {
        if (name != null && !name.isEmpty()) return name;
        if (cwd == null) return "";
        String[] parts = cwd.split("/");
        for (int i = parts.length - 1; i >= 0; i--) if (!parts[i].isEmpty()) return parts[i];
        return cwd;
    }

    /** The label of the toolbar's Git chip: the branch it tracks with ahead/behind, else its remote, else local. */
    static String gitChip(JSONObject git) {
        if (git == null) return "Git";
        String upstream = git.isNull("upstream") ? null : git.optString("upstream", null);
        if (upstream != null && !upstream.isEmpty()) {
            int ahead = git.optInt("ahead", 0);
            int behind = git.optInt("behind", 0);
            StringBuilder sync = new StringBuilder();
            if (ahead > 0) sync.append("\u2191").append(ahead);
            if (behind > 0) sync.append(sync.length() > 0 ? " " : "").append("\u2193").append(behind);
            return "Git \u00b7 " + upstream + (sync.length() > 0 ? " " + sync : "");
        }
        JSONObject remote = git.optJSONObject("remote");
        if (remote != null) return "Git \u00b7 " + remote.optString("name", "remote");
        return "Git \u00b7 local";
    }

    /** The text size bump kept within the range the buttons allow. */
    static int clampBump(int bump) {
        return Math.max(MIN_BUMP, Math.min(MAX_BUMP, bump));
    }
}
