package us.ninosh.empi;

import android.app.Activity;
import android.view.View;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

/** The Sessions screen's filter choices, kept across launches (the web's own keys), and the two chip rows that change them. */
final class SessionsFilters {
    private static final String AGENT = "sessions-agent";
    private static final String ONLY_OPEN = "sessions-only-open";
    private static final String ONLY_ROUTINE = "sessions-only-routine";
    private static final String ROUTINE = "sessions-routine";

    String agent;
    boolean onlyOpen;
    boolean onlyRoutine;
    String routine;

    private final Activity host;
    private final Palette p;
    private final PaneListChips.Row agents;
    private final PaneListChips.Row routines;
    private final Runnable changed;

    SessionsFilters(Activity host, Palette p, PaneListChips.Row agents, PaneListChips.Row routines, Runnable changed) {
        this.host = host;
        this.p = p;
        this.agents = agents;
        this.routines = routines;
        this.changed = changed;
        agent = PaneListPrefs.text(host, AGENT, "all");
        if (!Arrays.asList(SessionsLogic.AGENTS).contains(agent)) agent = "all";
        onlyOpen = PaneListPrefs.flag(host, ONLY_OPEN, false);
        onlyRoutine = PaneListPrefs.flag(host, ONLY_ROUTINE, false);
        routine = PaneListPrefs.text(host, ROUTINE, "");
    }

    private void save() {
        PaneListPrefs.setText(host, AGENT, agent);
        PaneListPrefs.setFlag(host, ONLY_OPEN, onlyOpen);
        PaneListPrefs.setFlag(host, ONLY_ROUTINE, onlyRoutine);
        PaneListPrefs.setText(host, ROUTINE, routine);
        changed.run();
    }

    void clear() {
        agent = "all";
        onlyOpen = false;
        onlyRoutine = false;
        routine = "";
        save();
    }

    /** Only that routine's sessions, from any agent, open or not: what a tap on its row in Stats shows. */
    void pickRoutine(String name) {
        agent = "all";
        onlyOpen = false;
        onlyRoutine = true;
        routine = name;
        save();
    }

    boolean any() {
        return !agent.equals("all") || onlyOpen || onlyRoutine;
    }

    void update(List<SessionsLogic.Session> all, int openCount, int routineCount, Set<String> names, boolean searching) {
        boolean clearable = any() || searching;
        StringBuilder sig = new StringBuilder(agent + "|" + onlyOpen + "|" + onlyRoutine + "|" + clearable + "|" + openCount + "|" + routineCount);
        for (String a : SessionsLogic.AGENTS) sig.append('|').append(SessionsLogic.count(all, a));
        agents.view.setVisibility(all.isEmpty() ? View.GONE : View.VISIBLE);
        if (agents.stale(sig.toString())) {
            for (String a : SessionsLogic.AGENTS) {
                int n = SessionsLogic.count(all, a);
                if (n == 0 && !a.equals("all") && !a.equals(agent)) continue;
                agents.add(PaneListChips.chip(host, p, ("all".equals(a) ? "All" : a) + " \u00b7 " + n, agent.equals(a), v -> {
                    agent = a;
                    save();
                }));
            }
            if (openCount > 0 || onlyOpen) agents.add(PaneListChips.chip(host, p, "Open now \u00b7 " + openCount, onlyOpen, v -> {
                onlyOpen = !onlyOpen;
                save();
            }));
            if (routineCount > 0 || onlyRoutine) agents.add(PaneListChips.chip(host, p, "Routines \u00b7 " + routineCount, onlyRoutine, v -> {
                onlyRoutine = !onlyRoutine;
                routine = "";
                save();
            }));
            if (clearable) agents.add(PaneListChips.chip(host, p, "Clear filters", false, v -> clear()));
        }
        boolean named = onlyRoutine && names.size() > 1;
        routines.view.setVisibility(named ? View.VISIBLE : View.GONE);
        if (!named) {
            routines.stale("none");
        } else if (routines.stale(routine + "|" + names)) {
            for (String n : names) routines.add(PaneListChips.chip(host, p, n, n.equals(routine), v -> {
                routine = n.equals(routine) ? "" : n;
                save();
            }));
        }
    }
}
