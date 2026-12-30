package us.ninosh.empi;

import android.app.Activity;
import android.widget.Toast;

import java.util.Map;
import java.util.Set;

/** What the buttons of a run card do: each changes the server, then the list is read again. */
final class ConsoleActions implements ConsoleRunCard.Actions {
    interface Ctx {
        /** Where this project's runs are, or null when none is chosen. */
        String base();

        /** The pane this Console belongs to, or null for a project's. */
        String paneId();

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
    public void label(String id, String label) {
        String at = ctx.base();
        write(() -> NativeApi.post(host, at + "/" + id + "/label", ConsoleLogic.labelBody(label)));
    }

    @Override
    public void remove(String id) {
        String at = ctx.base();
        write(() -> NativeApi.delete(host, at + "/" + id));
    }

    @Override
    public boolean canAsk() {
        return ctx.paneId() != null;
    }

    @Override
    public void ask(ConsoleLogic.Run r, String output) {
        String id = ctx.paneId();
        if (id == null) return;
        String at = ConsoleLogic.paneReply(id);
        Bg.run(host, () -> NativeApi.post(host, at, ConsoleLogic.replyBody(ConsoleLogic.agentAsk(r.command, r.exit, ConsoleLogic.plain(output)))), (body, e) -> {
            ctx.say(e == null ? null : ConsoleLogic.words(e));
            if (e == null) Toast.makeText(host, "Sent to the agent to fix.", Toast.LENGTH_SHORT).show();
        });
    }

    @Override
    public void share(String id) {
        String at = ctx.base();
        ConsoleShare.confirm(host, () -> write(() -> NativeApi.post(host, at + "/" + id + "/share", "{}")));
    }

    @Override
    public void revoke(String id) {
        String at = ctx.base();
        write(() -> NativeApi.delete(host, at + "/" + id + "/share"));
    }

    @Override
    public void link(String token, boolean send) {
        Bg.run(host, () -> ConsoleShare.url(ConsoleShare.address(NativeApi.get(host, "/api/public-url")), token), (url, e) -> {
            ctx.say(e == null ? null : ConsoleLogic.words(e));
            if (url == null) return;
            if (send) ConsoleShare.send(host, url);
            else ConsoleShare.copy(host, url);
        });
    }

    @Override
    public void stop(String id) {
        String at = ctx.base();
        write(() -> NativeApi.post(host, at + "/" + id + "/stop", "{}"));
    }
}
