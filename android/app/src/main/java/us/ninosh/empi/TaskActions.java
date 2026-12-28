package us.ninosh.empi;

import android.app.Activity;

import java.util.function.Consumer;

/** What the buttons of one open task do: each runs a call, says how it went, and has the screen read again. */
final class TaskActions implements TaskPanel.Actions {
    private final Activity host;
    private final TaskPanel.State state;
    private final TasksLogic.Task task;
    private final String project;
    private final Runnable render;
    /** Read the list again. */
    private final Runnable refresh;
    /** Read the open task's detail again. */
    private final Runnable readOpen;
    private final Consumer<String> openPane;

    TaskActions(Activity host, TaskPanel.State state, TasksLogic.Task task, String project, Runnable render, Runnable refresh, Runnable readOpen, Consumer<String> openPane) {
        this.host = host;
        this.state = state;
        this.task = task;
        this.project = project;
        this.render = render;
        this.refresh = refresh;
        this.readOpen = readOpen;
        this.openPane = openPane;
    }

    private void act(String said, String sentTo, Bg.Work<Object> work) {
        state.message = null;
        state.sentTo = null;
        Bg.run(host, work, (r, e) -> {
            state.failed = e != null;
            state.message = e == null ? said : "Failed: " + e.getMessage();
            state.sentTo = e == null ? sentTo : null;
            render.run();
            refresh.run();
        });
    }

    @Override
    public void status(String status) {
        act("Set to " + status + ".", null, () -> {
            TaskCalls.setStatus(host, project, task.id, status);
            return null;
        });
    }

    @Override
    public void send(PaneInfo target) {
        act("Sent to " + target.title() + ".", target.id, () -> {
            TaskCalls.send(host, target.id, TasksLogic.prompt(task, project));
            return null;
        });
    }

    @Override
    public void openPane(String id) {
        openPane.accept(id);
    }

    @Override
    public void addNote() {
        String text = state.noteText;
        state.noteBusy = true;
        state.noteError = null;
        render.run();
        Bg.run(host, () -> {
            TaskCalls.note(host, project, task.id, text);
            return null;
        }, (r, e) -> {
            state.noteBusy = false;
            if (e == null) state.noteText = "";
            else state.noteError = String.valueOf(e.getMessage());
            render.run();
            readOpen.run();
        });
    }
}
