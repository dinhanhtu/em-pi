package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What the recent-pictures strip reads and decides without touching the screen. */
final class ComposePictures {
    /** One entry of `GET /api/uploads`: `path` is where the agent reads it, `url` where this phone downloads it. */
    static final class Picture {
        final String name;
        final String path;
        final String url;

        Picture(String name, String path, String url) {
            this.name = name;
            this.path = path;
            this.url = url;
        }
    }

    private ComposePictures() {}

    /** The pictures of a `GET /api/uploads` answer; an entry without a path or a url cannot be attached or shown, so it is left out. */
    static List<Picture> parse(String json) throws JSONException {
        JSONArray a = new JSONObject(json).getJSONArray("pictures");
        List<Picture> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject j = a.optJSONObject(i);
            if (j == null) continue;
            String path = j.optString("path", "");
            String url = j.optString("url", "");
            if (path.isEmpty() || url.isEmpty()) continue;
            out.add(new Picture(j.optString("name", path.substring(path.lastIndexOf('/') + 1)), path, url));
        }
        return out;
    }

    /** The power of two to shrink by while the shorter side stays at least `target` pixels: a thumbnail is cropped square, never enlarged. */
    static int sample(int width, int height, int target) {
        int side = Math.min(width, height);
        int s = 1;
        while (target > 0 && side / (s * 2) >= target) s *= 2;
        return s;
    }
}
