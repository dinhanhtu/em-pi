package us.ninosh.empi;

import android.app.Activity;

import java.util.Map;
import java.util.Set;

/** What the buttons of a run card do: each changes the server, then the list is read again. */
final class ConsoleActions implements ConsoleRunCard.Actions {
    interface Ctx {
        /** Where this project's runs are, or null when none is chosen. */
        String base();

        void say(String problem);

        void refresh();

        void render();

        void edit(String command);

        void run(String command);
    }

    private final Activity host;
    private final Ctx ctx;
    private final Set<String> folded;
    private final Map<String, String> whole;

    ConsoleActions(Activity host, Ctx ctx, Set<String> folded, Map<String, String> whole) {
        this.host = host;
        this.ctx = ctx;
        this.folded = folded;
        this.whole = whole;
    }

    void write(Bg.Work<String> work) {
        Bg.run(host, work, (body, e) -> {
            ctx.say(e == null ? null : ConsoleLogic.words(e));
            ctx.refresh();
        });
    }

    @Override
    public void fold(String id) {
        if (!folded.remove(id)) folded.add(id);
        ctx.render();
    }

    @Override
    public void more(String id) {
        String at = ctx.base();
        Bg.run(host, () -> ConsoleLogic.one(NativeApi.get(host, at + "/" + id)), (r, e) -> {
            ctx.say(e == null ? null : ConsoleLogic.words(e));
            if (r != null) whole.put(id, r.output);
            ctx.render();
        });
    }

    @Override
    public void rerun(String command) {
        ctx.run(command);
    }

    @Override
    public void edit(String command) {
        ctx.edit(command);
    }

    @Override
    public void pin(String id, boolean pinned) {
        String at = ctx.base();
        write(() -> NativeApi.post(host, at + "/" + id + "/pin", ConsoleLogic.pinBody(pinned)));
    }

    @Override
    public void remove(String id) {
        String at = ctx.base();
        write(() -> NativeApi.delete(host, at + "/" + id));
    }

    @Override
    public void stop(String id) {
        String at = ctx.base();
        write(() -> NativeApi.post(host, at + "/" + id + "/stop", "{}"));
    }
}
