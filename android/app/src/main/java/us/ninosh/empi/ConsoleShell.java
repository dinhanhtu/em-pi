package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONObject;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.util.HashMap;
import java.util.Map;

/**
 * The Console's terminal (web ConsoleTerminal.tsx): a real shell in the project's folder, shown on the native pane page
 * with its screen and keys. One shell per project is kept while the app lives, so leaving and coming back finds the same one.
 */
final class ConsoleShell {
    interface Done {
        /** `paneId` is set when the shell is there; otherwise `problem` says why not. */
        void shell(String paneId, String problem);
    }

    private static final Map<String, String> SHELLS = new HashMap<>();

    private ConsoleShell() {}

    /** The pane's own project, which the server names when the folder is under the projects root, else the folder's name. */
    static String projectOf(ConsoleLogic.Listing listing) {
        if (listing == null) return null;
        if (!listing.project.isEmpty()) return listing.project;
        return listing.cwd.isEmpty() ? null : AutopilotState.projectOf(listing.cwd);
    }

    static String openBody(String project) throws org.json.JSONException {
        return new JSONObject().put("name", project).toString();
    }

    /** One line of the shell's screen: enough to learn whether the pane still exists. */
    static String probe(String paneId) {
        return pane(paneId) + "/screen?lines=1";
    }

    /** Where a line is typed to the shell's prompt, Enter included. */
    static String typing(String paneId) {
        return pane(paneId) + "/termkey";
    }

    private static String pane(String paneId) {
        try {
            return "/api/panes/" + URLEncoder.encode(paneId, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Finds the project's shell, or opens a new one when it was never opened or was closed meanwhile. Runs off the main thread. */
    static void open(Activity host, String project, Done done) {
        Bg.run(host, () -> {
            String known;
            synchronized (SHELLS) {
                known = SHELLS.get(project);
            }
            if (known != null) {
                try {
                    NativeApi.get(host, probe(known));
                    return known;
                } catch (java.io.IOException gone) {
                    // closed meanwhile, or not reachable: asking for a new one says which
                }
            }
            String id = new JSONObject(NativeApi.post(host, "/api/projects/open", openBody(project))).getString("paneId");
            synchronized (SHELLS) {
                SHELLS.put(project, id);
            }
            return id;
        }, (id, e) -> done.shell(id, e == null ? null : ConsoleLogic.words(e)));
    }
}
