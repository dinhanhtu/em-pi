package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * The list's controls under the steward desk: the scope and filter chips, the project chips with their Next button, the
 * swipe hint and the find box (PaneList.tsx lines 322-373). The rows are made again only when what they show changes, so
 * a tap in progress and the typed search survive the 3 s refresh.
 */
final class PaneListBar {
    interface Host {
        /** A flag or the query changed: draw the list again. */
        void changed();

        /** The "+ Project" chip: the dashboard's projects page. */
        void openProjects();

        /** The "Tasks" chip: the tasks on every project's board. */
        void openTasks();

        /** The "Alerts" chip: the notifications of the last week. */
        void openAlerts();

        /** The "Gemini" chip: the notes Chat Gemini finds through the connector. */
        void openGeminiNotes();

        /** The "Devices" chip: the paired devices and the connection. */
        void openDevices();

        /** The "Sessions" chip: past agent sessions, newest first. */
        void openSessions();

        /** The "Monitor" chip: the whole day on one page. */
        void openMonitor();

        /** The "This PC" chip: volume, brightness, lock and the screen of the PC. */
        void openPc();

        /** The "Console" chip: a command in a project folder of this PC. */
        void openConsole();

        /** The "Pinned" chip: every pinned message of every session. */
        void openPins();
    }

    final LinearLayout view;
    /** Where the bulk model panel goes: between the filter chips and the project chips, as on the web. */
    final LinearLayout bulkSlot;
    private final Activity host;
    private final Palette p;
    private final PaneListFilter f;
    private final Host cb;
    private final PaneListChips.Row filters;
    private final PaneListChips.Row projects;
    private final LinearLayout hint;
    private final LinearLayout findRow;
    private final SearchBox find;
    private PaneListFilter.Result last = new PaneListFilter.Result();
    private final TextView findCount;
    private boolean scopeOpen;
    private boolean moreOpen;
    private boolean findOpen;
    private String lastProject = "";
    private int geminiWaiting;

    /** How many notes wait for Gemini; the chip shows it. Returns whether that changed what the chip says. */
    boolean geminiWaiting(int n) {
        if (n == geminiWaiting) return false;
        geminiWaiting = n;
        return true;
    }

    int geminiWaiting() {
        return geminiWaiting;
    }

    PaneListBar(Activity host, Palette p, PaneListFilter f, Host cb) {
        this.host = host;
        this.p = p;
        this.f = f;
        this.cb = cb;
        view = UiKit.column(host);
        filters = new PaneListChips.Row(host);
        projects = new PaneListChips.Row(host);
        bulkSlot = UiKit.column(host);
        hint = UiKit.row(host);
        findRow = UiKit.column(host);
        find = new SearchBox(host, p, "Find a pane: name, project, words from it", "search-recent.panes", "", this::names, text -> {
            if (text.equals(f.query)) return;
            f.query = text;
            cb.changed();
        });
        findCount = UiKit.text(host, "", 13, p.muted, false);
        findRow.addView(find.view());
        findRow.addView(findCount);
        findRow.setVisibility(View.GONE);
        view.addView(filters.view, UiKit.wide(host, 0));
        view.addView(bulkSlot, UiKit.wide(host, 0));
        view.addView(projects.view, UiKit.wide(host, 8));
        view.addView(hint, UiKit.wide(host, 8));
        view.addView(findRow, UiKit.wide(host, 8));
    }

    void update(PaneListFilter.Result r, boolean showAll, boolean byProject, boolean collapse, boolean hintSeen, View modelChip) {
        boolean canFind = r.listed.size() >= PaneListFilter.SEARCH_FROM || !f.query.isEmpty();
        boolean byShown = (r.projects.size() >= 2 || byProject) && r.project == null;
        String sig = scopeOpen + "|" + moreOpen + "|" + showAll + "|" + r.waiting + f.needsOnly + "|" + r.suggestions + f.suggestedOnly + "|" + r.onAlibaba + f.alibabaOnly + "|"
                + byShown + byProject + "|" + canFind + (findOpen || r.filtering) + "|" + collapse + "|" + r.filtered + "|" + (modelChip != null) + "|" + geminiWaiting;
        if (filters.stale(sig)) fillFilters(r, showAll, byProject, collapse, canFind, byShown, modelChip);
        boolean projectRow = r.projects.size() >= 2 || r.project != null;
        projects.view.setVisibility(projectRow ? View.VISIBLE : View.GONE);
        if (projectRow) fillProjects(r);
        hint(r.projects.size() >= 2 && !hintSeen);
        findRow.setVisibility(canFind && (findOpen || r.filtering) ? View.VISIBLE : View.GONE);
        findCount.setText(r.filtering ? r.visible.size() + " of " + r.listed.size() : "");
        findCount.setVisibility(r.filtering ? View.VISIBLE : View.GONE);
        last = r;
        find.count(r.visible.size());
        if (!find.text().equals(f.query)) find.setText(f.query);
    }

    /** What the find box can complete to: the pane names, then the project names (web PaneList names). */
    private List<String> names() {
        List<String> out = new ArrayList<>();
        for (PaneInfo pane : last.listed) out.add(pane.title());
        for (PaneListGroups.Group g : last.projects) out.add(g.title);
        return out;
    }

    private TextView chip(String label, boolean pressed, View.OnClickListener l) {
        return PaneListChips.chip(host, p, label, pressed, l);
    }

    /** A chip that leads with a small picture; the picture is left out of what a screen reader says. */
    private TextView chip(String icon, String label, boolean pressed, View.OnClickListener l) {
        TextView t = PaneListChips.chip(host, p, UiKit.withIcon(p, icon, label, pressed), pressed, l);
        t.setContentDescription(label);
        return t;
    }

    private void fillFilters(PaneListFilter.Result r, boolean showAll, boolean byProject, boolean collapse, boolean canFind, boolean byShown, View modelChip) {
        if (scopeOpen) {
            filters.add(chip("Agents", !showAll, v -> setScope(false)));
            filters.add(chip("All panes", showAll, v -> setScope(true)));
        } else {
            filters.add(chip((showAll ? "All panes" : "Agents") + " \u25be", true, v -> {
                scopeOpen = true;
                cb.changed();
            }));
        }
        if (r.waiting > 0 || f.needsOnly) filters.add(chip("Needs you \u00b7 " + r.waiting, f.needsOnly, v -> toggle(() -> f.needsOnly = !f.needsOnly)));
        if (r.suggestions > 0 || f.suggestedOnly) filters.add(chip("Suggested \u21b5 " + r.suggestions, f.suggestedOnly, v -> toggle(() -> f.suggestedOnly = !f.suggestedOnly)));
        if (r.onAlibaba > 0 || f.alibabaOnly) filters.add(chip("Alibaba \u00b7 " + r.onAlibaba, f.alibabaOnly, v -> toggle(() -> f.alibabaOnly = !f.alibabaOnly)));
        if (byShown) filters.add(chip("By project", byProject, v -> {
            PaneListPrefs.setFlag(host, PaneListPrefs.BY_PROJECT, !byProject);
            cb.changed();
        }));
        if (canFind) filters.add(chip("Find", findOpen || r.filtering, v -> {
            if (findOpen || f.query.trim().length() > 0) {
                f.query = "";
                findOpen = false;
                find.setText("");
            } else {
                findOpen = true;
            }
            cb.changed();
            if (findOpen) find.focus();
        }));
        filters.add(chip("Collapse", collapse, v -> {
            PaneListPrefs.setFlag(host, PaneListPrefs.COLLAPSE, !collapse);
            cb.changed();
        }));
        if (r.filtered) filters.add(chip("Clear filters", false, v -> {
            f.clear();
            cb.changed();
        }));
        if (modelChip != null) filters.add(modelChip);
        // the places this list opens fold behind one chip; a waiting Gemini note shows on it, so closed it hides nothing
        filters.add(chip("More" + (geminiWaiting > 0 ? " \u00b7 " + geminiWaiting : "") + (moreOpen ? " \u25b4" : " \u25be"), moreOpen || geminiWaiting > 0, v -> {
            moreOpen = !moreOpen;
            cb.changed();
        }));
        if (!moreOpen) return;
        filters.add(chip("\u2691", "Pinned", false, v -> cb.openPins()));
        filters.add(chip("\u2713", "Tasks", false, v -> cb.openTasks()));
        filters.add(chip("\u25C9", "Alerts", false, v -> cb.openAlerts()));
        filters.add(chip("\u2726", GeminiNotesLogic.chipLabel(geminiWaiting), geminiWaiting > 0, v -> cb.openGeminiNotes()));
        filters.add(chip("\u224B", "Monitor", false, v -> cb.openMonitor()));
        filters.add(chip("\u25AD", "This PC", false, v -> cb.openPc()));
        filters.add(chip("\u276F", "Console", false, v -> cb.openConsole()));
        filters.add(chip("\u25F7", "Sessions", false, v -> cb.openSessions()));
        filters.add(chip("\u25AF", "Devices", false, v -> cb.openDevices()));
        filters.add(chip("+ Project", false, v -> cb.openProjects()));
    }

    private void setScope(boolean all) {
        PaneListPrefs.setFlag(host, PaneListPrefs.SHOW_ALL, all);
        scopeOpen = false;
        cb.changed();
    }

    private void toggle(Runnable flip) {
        flip.run();
        cb.changed();
    }

    private void fillProjects(PaneListFilter.Result r) {
        PaneListGroups.Group next = PaneListGroups.nextSuggested(r.chips, r.project);
        StringBuilder sig = new StringBuilder("All" + r.listed.size() + "|" + r.project + "|" + (next == null ? "" : next.key + next.title));
        for (PaneListGroups.Group g : r.chips) sig.append('|').append(g.key).append(g.title).append(g.panes.size()).append(g.state()).append(g.suggested);
        if (!projects.stale(sig.toString())) return;
        projects.add(chip("All projects \u00b7 " + r.listed.size(), r.project == null, v -> pick(null)));
        if (next != null) projects.add(chip("Next \u21b5", false, v -> pick(next.key)));
        for (PaneListGroups.Group g : r.chips) projects.add(projectChip(g, g.key.equals(r.project)));
        String now = r.project == null ? "" : r.project;
        if (!now.equals(lastProject)) projects.showPressed();
        lastProject = now;
    }

    private TextView projectChip(PaneListGroups.Group g, boolean pressed) {
        SpannableStringBuilder s = new SpannableStringBuilder("\u25cf ");
        // the dot keeps its state colour on a filled chip: it is the one thing a pressed chip must not lose
        s.setSpan(new ForegroundColorSpan(p.state(g.state())), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        s.append(g.title + " \u00b7 " + g.panes.size());
        if (g.suggested > 0) s.append(" \u21b5");
        TextView c = chip("", pressed, v -> pick(pressed ? null : g.key));
        c.setText(s);
        c.setContentDescription(g.title + ", " + g.panes.size() + " panes" + (g.suggested > 0 ? ", " + g.suggestedLabel() : ""));
        return c;
    }

    /** Moves the project filter (a chip, Next or a swipe); null is All projects. */
    void pick(String key) {
        f.projectFilter = key;
        cb.changed();
    }

    /** Keys of the chips in order, for the swipe to step along. */
    static List<String> keys(PaneListFilter.Result r) {
        List<String> out = new ArrayList<>();
        for (PaneListGroups.Group g : r.chips) out.add(g.key);
        return out;
    }

    private void hint(boolean show) {
        hint.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show || hint.getChildCount() > 0) return;
        hint.addView(UiKit.text(host, "Swipe left or right to change project.", 13, p.muted, false), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        hint.addView(UiKit.button(host, p, "Got it", UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, PaneListPrefs.SWIPE_HINT, true);
            cb.changed();
        }));
    }

    /** A swipe proves the gesture was found, so the hint goes. */
    void swiped() {
        PaneListPrefs.setFlag(host, PaneListPrefs.SWIPE_HINT, true);
    }
}
