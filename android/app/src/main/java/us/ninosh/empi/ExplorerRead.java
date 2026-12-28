package us.ninosh.empi;

import android.app.Activity;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import us.ninosh.empi.ExplorerData.Dir;

/** One folder read together with what git reports changed. */
final class ExplorerRead {
    final Dir dir;
    final List<String> changed;

    private ExplorerRead(Dir dir, List<String> changed) {
        this.dir = dir;
        this.changed = changed;
    }

    /** `done` gets the read, or why not; the change marks are optional, so their failure only leaves them empty. */
    static void run(Activity host, String base, String path, Bg.Done<ExplorerRead> done) {
        Bg.run(host, () -> {
            Dir d = new Dir(NativeApi.get(host, ExplorerLogic.dirPath(base, path)));
            List<String> marks;
            try {
                marks = ExplorerData.changed(NativeApi.get(host, base + "/changed"));
            } catch (IOException none) {
                marks = new ArrayList<>();
            }
            return new ExplorerRead(d, marks);
        }, done);
    }
}
