package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;

import org.json.JSONObject;

import java.io.IOException;
import java.util.List;

/** The calls the Tasks screen makes; each runs off the main thread. */
final class TaskCalls {
    private TaskCalls() {}

    private static String enc(String s) {
        return Uri.encode(s);
    }

    static String list(Activity host, String status, String project) throws IOException {
        return NativeApi.get(host, "/api/em/tasks?status=" + enc(status) + "&project=" + enc(project));
    }

    static JSONObject detail(Activity host, String project, String id) throws Exception {
        return new JSONObject(NativeApi.get(host, "/api/em/tasks/detail?project=" + enc(project) + "&id=" + enc(id))).getJSONObject("task");
    }

    static void setStatus(Activity host, String project, String id, String status) throws Exception {
        NativeApi.post(host, "/api/em/tasks/status", new JSONObject().put("project", project).put("id", id).put("status", status).toString());
    }

    static void note(Activity host, String project, String id, String note) throws Exception {
        NativeApi.post(host, "/api/em/tasks/note", new JSONObject().put("project", project).put("id", id).put("note", note).toString());
    }

    static void send(Activity host, String paneId, String text) throws Exception {
        NativeApi.post(host, "/api/panes/" + enc(paneId) + "/send", new JSONObject().put("text", text).toString());
    }

    static List<PaneInfo> panes(Activity host) throws Exception {
        return PaneInfo.parse(NativeApi.get(host, "/api/panes"));
    }
}
