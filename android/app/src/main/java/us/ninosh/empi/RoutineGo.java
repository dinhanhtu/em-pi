package us.ninosh.empi;

import java.util.function.Consumer;

/** Where a routine card can send the person: into a pane of the native app, or to a session's page on the dashboard. */
final class RoutineGo {
    final Consumer<String> openPane;
    final Consumer<String> openSession;

    RoutineGo(Consumer<String> openPane, Consumer<String> openSession) {
        this.openPane = openPane;
        this.openSession = openSession;
    }
}
