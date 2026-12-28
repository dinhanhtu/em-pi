package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONObject;

import java.io.IOException;

/** The two calls the Projects screen makes on the workstation; both run off the main thread. */
final class ProjectOpen {
    private static final int TRIES = 5;
    private static final long WAIT_MS = 1200;

    /** `paneId` is set when it worked; otherwise `note` says why not. `sent` is false when a note could not be typed yet. */
    static final class Result {
        final String paneId;
        final boolean sent;
        final String note;

        Result(String paneId, boolean sent, String note) {
            this.paneId = paneId;
            this.sent = sent;
            this.note = note;
        }
    }

    private ProjectOpen() {}

    /** Opens a project in a new window, starting `agent` there when it is not null; `checking` runs (on this thread) when the reply never came and the wait for the window begins. */
    static Result open(Activity host, StewardAtProjects.Project project, String agent, Runnable checking) {
        try {
            JSONObject body = new JSONObject().put("name", project.name);
            if (agent != null) body.put("agent", agent);
            String id = new JSONObject(NativeApi.post(host, "/api/projects/open", body.toString())).getString("paneId");
            return new Result(id, true, null);
        } catch (IOException e) {
            if (!ProjectsLogic.mayStillRun(e)) return new Result(null, false, ProjectsLogic.openFailNote(String.valueOf(e.getMessage())));
            checking.run();
            return new Result(null, false, ProjectsLogic.openBlipNote(opened(host, project)));
        } catch (Exception e) {
            return new Result(null, false, "The server's answer was not understood.");
        }
    }

    /** Hands `text` to the project's agent; a note that could not be typed yet waits in that pane's box as a draft. */
    static Result note(Activity host, String name, String text) {
        try {
            JSONObject r = new JSONObject(NativeApi.post(host, "/api/projects/note", new JSONObject().put("name", name).put("text", text).toString()));
            return new Result(r.getString("paneId"), r.optBoolean("sent"), null);
        } catch (IOException e) {
            return new Result(null, false, String.valueOf(e.getMessage()));
        } catch (Exception e) {
            return new Result(null, false, "The server's answer was not understood.");
        }
    }

    /** After a reply that never came: watch the project's open count, since the window may land any second. */
    private static Boolean opened(Activity host, StewardAtProjects.Project project) {
        boolean reached = false;
        for (int i = 0; i < TRIES; i++) {
            try {
                Thread.sleep(WAIT_MS);
            } catch (InterruptedException stop) {
                Thread.currentThread().interrupt();
                break;
            }
            try {
                if (ProjectsLogic.opened(new ProjectsLogic.Listing(NativeApi.get(host, "/api/projects")).projects, project.name, project.open)) return true;
                reached = true;
            } catch (Exception miss) {
                // a miss is a blip or a real error; keep waiting
            }
        }
        return reached ? Boolean.FALSE : null;
    }
}
