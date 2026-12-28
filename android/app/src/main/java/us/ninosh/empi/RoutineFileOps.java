package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;

import org.json.JSONObject;

/** The requests behind the routine editor: a routine file is read, checked, saved and deleted through the dashboard. */
final class RoutineFileOps {
    private RoutineFileOps() {}

    static String body(String file, String yaml) {
        return "{\"file\":" + JSONObject.quote(file) + ",\"yaml\":" + JSONObject.quote(yaml) + "}";
    }

    static void load(Activity host, String file, Bg.Done<String> done) {
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/routine-file?file=" + Uri.encode(file))).optString("yaml"), done);
    }

    /** em's one-line verdict on the text. */
    static void check(Activity host, String file, String yaml, Bg.Done<String> done) {
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/routine-file/check", body(file, yaml))).optString("summary"), done);
    }

    static void save(Activity host, String file, String yaml, Bg.Done<String> done) {
        Bg.run(host, () -> NativeApi.put(host, "/api/routine-file", body(file, yaml)), done);
    }

    static void delete(Activity host, String file, Bg.Done<String> done) {
        Bg.run(host, () -> NativeApi.delete(host, "/api/routine-file?file=" + Uri.encode(file)), done);
    }

    /** A new routine file from text em accepts, in the personal folder or a project's: the file's path. */
    static void create(Activity host, String name, String yaml, String project, Bg.Done<String> done) {
        String b = "{\"name\":" + JSONObject.quote(name) + ",\"yaml\":" + JSONObject.quote(yaml) + (project == null ? "" : ",\"project\":" + JSONObject.quote(project)) + "}";
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/routines/new", b)).optString("file"), done);
    }
}
