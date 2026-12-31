package us.ninosh.empi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.window.OnBackInvokedDispatcher;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;

/**
 * What the launcher opens: the native Panes and Inbox screens. Every other page is the dashboard in {@link MainActivity},
 * which this activity starts on top of itself. Until the app is paired there is nothing to show, so the pairing screen of
 * MainActivity comes instead.
 */
public final class NativeHomeActivity extends Activity {
    private static final int REQ_NOTIFY = 2;
    private static final int REQ_MIC = 3;

    private Palette p;
    private int appliedLook;
    private FrameLayout stage;
    private AuroraView aurora;
    private LinearLayout root;
    private StewardBubble steward;
    private LensBubble lens;
    private LinearLayout topChrome;
    private LinearLayout bar;
    /** The four fixed tabs and the compact PC status line under them. */
    private LinearLayout dock;
    private QuotaStrip quota;
    private SystemStripView systemBar;
    private FrameLayout content;
    private PanesScreen panes;
    private InboxScreen inbox;
    private StatsScreen stats;
    private PinsFlow pins;
    private ProjectsScreen projects;
    private TasksScreen tasks;
    private AlertsScreen alerts;
    private GeminiNotesScreen geminiNotes;
    private DevicesScreen devices;
    private SessionsScreen sessions;
    private SessionScreen session;
    private boolean barBeforeSession;
    private boolean dockBeforeSession;
    private MonitorScreen monitor;
    private PcScreen pc;
    private ConsoleScreen console;
    /** The Console of the pane named by `paneConsoleId`, over that pane. */
    private ConsoleScreen paneConsole;
    private String paneConsoleId;
    private GitScreen git;
    private ExplorerScreen explorer;
    private PollingScreen current;
    private PaneScreen pane;
    private String paneId;
    private List<String> paneOrder;
    private boolean resumed;
    private String barKey = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Session.server(this) == null) {
            startActivity(new Intent(this, MainActivity.class));
            finish();
            return;
        }
        Usage.start(this);
        appliedLook = Look.selected(this);
        p = Look.palette(this);
        stage = new FrameLayout(this);
        root = UiKit.column(this);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                steward.view().setPadding(bars.left, bars.top, bars.right, bars.bottom);
                steward.keyboard(insets.isVisible(WindowInsets.Type.ime()));
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                steward.view().setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        topChrome = UiKit.column(this);
        bar = UiKit.row(this);
        int pad = UiKit.dp(this, 8);
        bar.setPadding(pad, pad, pad, pad / 2);
        topChrome.addView(bar);
        quota = new QuotaStrip(this, p);
        topChrome.addView(quota.view());
        root.addView(topChrome);
        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        dock = UiKit.column(this);
        dock.setPadding(pad, pad / 2, pad, pad);
        systemBar = SystemStripView.compact(this, p, backend -> {
            if (panes != null) panes.setBackend(backend);
        }, this::openPc);
        dock.addView(systemBar.view);
        root.addView(dock);

        steward = new StewardBubble(this, p, new StewardHost() {
            @Override
            public void openPane(String paneId) {
                NativeHomeActivity.this.openPane(paneId);
            }

            @Override
            public boolean canPickFile() {
                return true;
            }

            @Override
            public void pickFile(Consumer<Uri> got) {
                ComposePicker.start(NativeHomeActivity.this, uris -> {
                    if (!uris.isEmpty()) got.accept(uris.get(0));
                });
            }

            @Override
            public void askMicrophone() {
                requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            }
        }, this::stewardConsole);
        dock.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> steward.dock(dock.getVisibility() == View.VISIBLE ? b - t : 0));
        lens = new LensBubble(this, p, steward.view(), topChrome);
        panes = new PanesScreen(this, p, this::openPane, this::tabs, new PanesScreen.Hooks() {
            @Override
            public void openProjects() {
                NativeHomeActivity.this.openProjects();
            }

            @Override
            public void openTasks() {
                NativeHomeActivity.this.openTasks();
            }

            @Override
            public void openAlerts() {
                NativeHomeActivity.this.openAlerts();
            }

            @Override
            public void openGeminiNotes() {
                NativeHomeActivity.this.openGeminiNotes();
            }

            @Override
            public void openDevices() {
                NativeHomeActivity.this.openDevices();
            }

            @Override
            public void openSessions() {
                NativeHomeActivity.this.openSessions();
            }

            @Override
            public void openMonitor() {
                NativeHomeActivity.this.openMonitor();
            }

            @Override
            public void openPc() {
                NativeHomeActivity.this.openPc();
            }

            @Override
            public void openConsole() {
                NativeHomeActivity.this.openConsole();
            }

            @Override
            public void openPins() {
                NativeHomeActivity.this.openPins();
            }
        });
        inbox = new InboxScreen(this, p, view -> openDashboard(DashboardLink.EXTRA_VIEW, view), this::tabs, this::openPane);
        content.addView(panes.view());
        content.addView(inbox.view());
        stats = new StatsScreen(this, p, name -> {
            sessions.showRoutine(name);
            openSessions();
        }, this::openPane);
        content.addView(stats.view());
        pins = new PinsFlow(this, p, this::closePins);
        pins.view().setVisibility(View.GONE);
        content.addView(pins.view());
        projects = new ProjectsScreen(this, p, new ProjectsScreen.Hooks() {
            @Override
            public void back() {
                closeProjects();
            }

            @Override
            public void openPane(String id) {
                closeProjects();
                NativeHomeActivity.this.openPane(id);
            }

            @Override
            public void openSession(String id) {
                NativeHomeActivity.this.openSession(id);
            }

            @Override
            public void console(String id) {
                closeProjects();
                openDashboard(DashboardLink.EXTRA_VIEW, "console/" + id);
            }
        });
        projects.view().setVisibility(View.GONE);
        content.addView(projects.view());
        tasks = new TasksScreen(this, p, new TasksScreen.Hooks() {
            @Override
            public void back() {
                closeTasks();
            }

            @Override
            public void openPane(String id) {
                closeTasks();
                NativeHomeActivity.this.openPane(id);
            }

            @Override
            public void openStats() {
                closeTasks();
                select(stats);
            }
        });
        tasks.view().setVisibility(View.GONE);
        content.addView(tasks.view());
        alerts = new AlertsScreen(this, p, new AlertsScreen.Hooks() {
            @Override
            public void back() {
                closeAlerts();
            }

            @Override
            public void openPane(String id) {
                closeAlerts();
                NativeHomeActivity.this.openPane(id);
            }

            @Override
            public void openView(String view) {
                closeAlerts();
                if ("stats".equals(view)) select(stats);
                else if ("inbox".equals(view)) select(inbox);
                else if ("monitor".equals(view)) openMonitor();
                else if ("pc".equals(view)) openPc();
                else if ("console".equals(view)) openConsole();
                else openDashboard(DashboardLink.EXTRA_VIEW, view);
            }
        });
        alerts.view().setVisibility(View.GONE);
        content.addView(alerts.view());
        geminiNotes = new GeminiNotesScreen(this, p, new GeminiNotesScreen.Hooks() {
            @Override
            public void back() {
                closeGeminiNotes();
            }

            @Override
            public void openPane(String id) {
                closeGeminiNotes();
                NativeHomeActivity.this.openPane(id);
            }
        });
        geminiNotes.view().setVisibility(View.GONE);
        content.addView(geminiNotes.view());
        devices = new DevicesScreen(this, p, new DevicesScreen.Hooks() {
            @Override
            public void back() {
                closeDevices();
            }

            @Override
            public void setNotifications(boolean on) {
                Session.prefs(NativeHomeActivity.this).edit().putBoolean(Session.KEY_NOTIFY, on).apply();
                if (on) startNotifications();
                else EventService.stop(NativeHomeActivity.this);
            }
        });
        devices.view().setVisibility(View.GONE);
        content.addView(devices.view());
        sessions = new SessionsScreen(this, p, new SessionsScreen.Hooks() {
            @Override
            public void back() {
                closeSessions();
            }

            @Override
            public void openPane(String id) {
                closeSessions();
                NativeHomeActivity.this.openPane(id);
            }

            @Override
            public void openSession(String id) {
                NativeHomeActivity.this.openSession(id);
            }

            @Override
            public void openSessionAt(String id, String hit, long at, String words) {
                NativeHomeActivity.this.openSession(id, hit, at, words);
            }
        });
        sessions.view().setVisibility(View.GONE);
        content.addView(sessions.view());
        session = new SessionScreen(this, p, this::closeSession, id -> {
            closeOverlays();
            openPane(id);
        });
        session.view().setVisibility(View.GONE);
        content.addView(session.view());
        monitor = new MonitorScreen(this, p, new MonitorScreen.Hooks() {
            @Override
            public void back() {
                closeMonitor();
            }

            @Override
            public void openPane(String id) {
                closeMonitor();
                NativeHomeActivity.this.openPane(id);
            }

            @Override
            public void openStats() {
                closeMonitor();
                select(stats);
            }
        });
        monitor.view().setVisibility(View.GONE);
        content.addView(monitor.view());
        pc = new PcScreen(this, p, new PcScreen.Hooks() {
            @Override
            public void back() {
                closePc();
            }
        });
        pc.view().setVisibility(View.GONE);
        content.addView(pc.view());
        console = new ConsoleScreen(this, p, new ConsoleScreen.Hooks() {
            @Override
            public void back() {
                closeConsole();
            }

            @Override
            public void openPane(String id) {
                closeConsole();
                NativeHomeActivity.this.openPane(id);
            }
        }, false);
        console.view().setVisibility(View.GONE);
        content.addView(console.view());
        paneConsole = new ConsoleScreen(this, p, new ConsoleScreen.Hooks() {
            @Override
            public void back() {
                closePaneConsole();
            }

            @Override
            public void openPane(String id) {
                closePaneConsole();
                NativeHomeActivity.this.openPane(id);
            }
        }, true);
        paneConsole.view().setVisibility(View.GONE);
        content.addView(paneConsole.view());
        git = new GitScreen(this, p, new GitScreen.Hooks() {
            @Override
            public void back() {
                closeGit();
            }
        });
        git.view().setVisibility(View.GONE);
        content.addView(git.view());
        explorer = new ExplorerScreen(this, p, this::closeExplorer);
        explorer.view().setVisibility(View.GONE);
        content.addView(explorer.view());
        stage.addView(root, new FrameLayout.LayoutParams(-1, -1));
        stage.addView(steward.view(), new FrameLayout.LayoutParams(-1, -1)); // above the chrome and every page, so it is there whichever is open
        dress();
        setContentView(stage);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        barColors();
        select(panes);

        startNotifications();
        ClassicApp.resetOnUpdate(this);
        // A recreated activity keeps its intent; the tap that started it must not reopen its pane.
        if (state == null && !classicLaunch(getIntent())) follow(getIntent());
    }

    /** The web dashboard is the app's front while that switch is on; a plain return to this screen is not a launch. */
    private boolean classicLaunch(Intent from) {
        if (!ClassicApp.on(this)) return false;
        ClassicApp.open(this, from);
        return true;
    }

    /** A tap on a notification while the app is open (the intent is singleTop). */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (ClassicApp.isLauncherTap(intent)) {
            // The icon brings this screen forward even with Classic on; Classic only takes over a cold launch or an explicit open.
            closeOverlays();
            return;
        }
        if (!classicLaunch(intent)) follow(intent);
    }

    /** Opens what a notification names: its pane's page, the Inbox, or a dashboard page; a plain tap only brings the app forward. */
    private void follow(Intent from) {
        NoticeTap tap = NoticeTap.of(from.getStringExtra(Notices.EXTRA_PANE), from.getStringExtra(DashboardLink.EXTRA_VIEW));
        switch (tap.kind) {
            case PANE:
                closeOverlays();
                if (pane != null && tap.value.equals(paneId)) return;
                List<String> walk = panes.walkOrder();
                showPane(tap.value, walk.contains(tap.value) ? walk : Collections.singletonList(tap.value));
                break;
            case INBOX:
                closeOverlays();
                if (pane != null) closePane();
                select(inbox);
                break;
            case DASHBOARD:
                if (tap.value.equals("stats")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    select(stats);
                    break;
                }
                if (tap.value.equals("projects")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openProjects();
                    break;
                }
                if (tap.value.equals("tasks")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openTasks();
                    break;
                }
                if (tap.value.equals("alerts")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openAlerts();
                    break;
                }
                if (tap.value.equals("devices")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openDevices();
                    break;
                }
                if (tap.value.equals("monitor")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openMonitor();
                    break;
                }
                if (tap.value.equals("pc")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openPc();
                    break;
                }
                if (tap.value.equals("console")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openConsole();
                    break;
                }
                if (tap.value.equals("sessions")) {
                    closeOverlays();
                    if (pane != null) closePane();
                    openSessions();
                    break;
                }
                openDashboard(DashboardLink.EXTRA_VIEW, tap.value);
                break;
            default:
                break;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // back from the pairing screen without pairing: nothing to show, and finishing here ends the loop with it
        if (Session.server(this) == null) {
            finish();
            return;
        }
        resumed = true;
        Usage.resume();
        // the look may have been changed by the dashboard page meanwhile
        if (Look.selected(this) != appliedLook) applyLook();
        quota.start();
        systemBar.start();
        steward.start();
        WeatherTheme.refresh(this, this::tabs);
        if (sessionOpen()) session.show();
        else showTop();
    }

    /** Starts the polling of whatever screen is in front. */
    private void showTop() {
        if (paneConsoleOpen()) paneConsole.show();
        else if (gitOpen()) git.show();
        else if (explorerOpen()) explorer.show();
        else if (pane != null) pane.show();
        else if (pinsOpen()) pins.show();
        else if (projectsOpen()) projects.show();
        else if (tasksOpen()) tasks.show();
        else if (alertsOpen()) alerts.show();
        else if (geminiNotesOpen()) geminiNotes.show();
        else if (devicesOpen()) devices.show();
        else if (sessionsOpen()) sessions.show();
        else if (monitorOpen()) monitor.show();
        else if (pcOpen()) pc.show();
        else if (consoleOpen()) console.show();
        else current.show();
    }

    // Before API 33 the system calls this; from 33 the registered callback handles back.
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation") // API 33+ goes through the registered callback instead
    public void onBackPressed() {
        back();
    }

    private void back() {
        if (sessionOpen()) {
            if (!session.back()) closeSession();
        } else if (paneConsoleOpen()) {
            closePaneConsole();
        } else if (gitOpen()) {
            closeGit();
        } else if (explorerOpen()) {
            closeExplorer();
        } else if (pinsOpen()) {
            if (!pins.back()) closePins();
        } else if (projectsOpen()) {
            closeProjects();
        } else if (tasksOpen()) {
            closeTasks();
        } else if (alertsOpen()) {
            closeAlerts();
        } else if (geminiNotesOpen()) {
            closeGeminiNotes();
        } else if (devicesOpen()) {
            closeDevices();
        } else if (sessionsOpen()) {
            closeSessions();
        } else if (monitorOpen()) {
            closeMonitor();
        } else if (pcOpen()) {
            closePc();
        } else if (consoleOpen()) {
            closeConsole();
        } else if (pane == null) {
            finish();
        } else if (!pane.back()) {
            closePane();
        }
    }

    @Override
    protected void onPause() {
        resumed = false;
        Usage.pause();
        quota.stop();
        systemBar.stop();
        hideAll();
        steward.stop();
        panes.leave();
        super.onPause();
    }

    /** Stops the polling of every screen. */
    private void hideAll() {
        if (current != null) current.hide();
        if (session != null) session.hide();
        if (pane != null) pane.hide();
        if (pins != null) pins.hide();
        if (projects != null) projects.hide();
        if (tasks != null) tasks.hide();
        if (alerts != null) alerts.hide();
        if (geminiNotes != null) geminiNotes.hide();
        if (devices != null) devices.hide();
        if (sessions != null) sessions.hide();
        if (monitor != null) monitor.hide();
        if (pc != null) pc.hide();
        if (console != null) console.hide();
        if (paneConsole != null) paneConsole.hide();
        if (git != null) git.hide();
        if (explorer != null) explorer.hide();
    }

    @Override
    protected void onDestroy() {
        if (pane != null) pane.release();
        if (pins != null) pins.release();
        if (session != null) session.release();
        if (panes != null) panes.shutdown();
        if (steward != null) steward.shutdown();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (ComposePicker.deliver(requestCode, resultCode, data)) return;
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (root != null) applyLook();
    }

    /** Told to the touch watchers and the usage log before the screen handles it. */
    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        TouchWatch.dispatch(e);
        UsageTouch.touch(this, e);
        return super.dispatchTouchEvent(e);
    }

    private void select(PollingScreen next) {
        if (current != null && resumed) current.hide();
        current = next;
        Usage.screen(screenName());
        panes.view().setVisibility(next == panes ? View.VISIBLE : View.GONE);
        inbox.view().setVisibility(next == inbox ? View.VISIBLE : View.GONE);
        stats.view().setVisibility(next == stats ? View.VISIBLE : View.GONE);
        if (resumed) next.show();
        tabs();
    }

    private String screenName() {
        return current == panes ? "panes" : current == inbox ? "inbox" : "stats";
    }

    /** The backdrop: the aurora behind clear screens in the glass look, else the page colour. */
    private void dress() {
        if (aurora != null) stage.removeView(aurora);
        aurora = null;
        if (p.glass) {
            aurora = new AuroraView(this, p.theme != null ? p.theme.alpha : AuroraView.ALPHA);
            barKey = "";
            stage.addView(aurora, 0, new FrameLayout.LayoutParams(-1, -1));
        }
        root.setBackgroundColor(p.page);
        stage.setBackgroundColor(p.bg);
    }

    /** The colours of the chrome and of both screens, from the current look and night mode. */
    private void applyLook() {
        appliedLook = Look.selected(this);
        p = Look.palette(this);
        dress();
        barKey = "";
        barColors();
        panes.relook(p);
        steward.relook(p);
        lens.relook(p);
        inbox.relook(p);
        stats.relook(p);
        pins.relook(p);
        projects.relook(p);
        tasks.relook(p);
        alerts.relook(p);
        geminiNotes.relook(p);
        devices.relook(p);
        sessions.relook(p);
        session.relook(p);
        monitor.relook(p);
        pc.relook(p);
        console.relook(p);
        paneConsole.relook(p);
        git.relook(p);
        explorer.relook(p);
        quota.relook(p);
        systemBar.relook(p);
        tabs();
        if (pane != null) showPane(paneId, paneOrder);
        // the rebuilt pane page was added last, so it would sit over an open Git page
        if (pane != null && (gitOpen() || explorerOpen() || paneConsoleOpen())) {
            pane.hide();
            pane.view().setVisibility(View.GONE);
        }
    }

    @SuppressWarnings("deprecation")
    private void barColors() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            c.setSystemBarsAppearance(p.dark ? 0 : light, light);
        } else {
            getWindow().setStatusBarColor(p.bg);
            getWindow().setNavigationBarColor(p.bg);
            View d = getWindow().getDecorView();
            int flags = d.getSystemUiVisibility();
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
            d.setSystemUiVisibility(p.dark ? flags & ~light : flags | light);
        }
    }

    /** The top icon bar and the bottom dock; made again only when a count or the selection changed, so a poll does not flicker them. */
    private void tabs() {
        int tab = dockTab();
        boolean classic = ClassicApp.on(this);
        int waiting = panes.badge();
        int gemini = panes.geminiWaiting();
        int unread = inbox.badge();
        int held = panes.heldAlerts();
        int slot = WeatherTheme.slot(this);
        String key = waiting + "|" + gemini + "|" + unread + "|" + held + "|" + tab + "|" + classic + "|" + slot;
        if (key.equals(barKey)) return;
        barKey = key;
        int look = Math.max(BottomDock.PANES, tab);
        if (aurora != null) aurora.setTheme(p.theme != null ? p.theme.aurora(look, slot) : WadaVol2.look(look, slot));
        WeatherTheme.refresh(this, this::tabs);
        bar.removeAllViews();
        bar.addView(new TopIconBar(this, p, new TopIconBar.Actions() {
            @Override
            public void pins() {
                openPins();
            }

            @Override
            public void inbox() {
                select(inbox);
            }

            @Override
            public void monitor() {
                openMonitor();
            }

            @Override
            public void alerts() {
                openAlerts();
            }

            @Override
            public void snooze(View anchor) {
                ChromeMenus.snooze(NativeHomeActivity.this, anchor);
            }

            @Override
            public void look() {
                Look.pick(NativeHomeActivity.this, NativeHomeActivity.this::applyLook);
            }

            @Override
            public void more(View anchor) {
                ChromeMenus.more(NativeHomeActivity.this, anchor, gemini, classic, NativeHomeActivity.this::openGeminiNotes, NativeHomeActivity.this::openPc, NativeHomeActivity.this::openDevices, () -> openDashboard(null, null), () -> {
                    ClassicApp.set(NativeHomeActivity.this, !classic);
                    barKey = "";
                    tabs();
                    if (!classic) ClassicApp.open(NativeHomeActivity.this, new Intent());
                });
            }
        }, unread, gemini, held).view, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        if (dock.getChildCount() > 1) dock.removeViewAt(0);
        dock.addView(new BottomDock(this, p, tab, waiting, p.glass && p.theme == null ? WadaVol2.accent(look, slot) : p.accentText, this::dockPicked).view, 0);
    }

    /** Which dock tab is open, or -1 on the Inbox. */
    private int dockTab() {
        if (sessionsOpen()) return BottomDock.SESSIONS;
        if (tasksOpen()) return BottomDock.TASKS;
        return current == panes ? BottomDock.PANES : current == stats ? BottomDock.STATS : -1;
    }

    private void dockPicked(int tab) {
        if (tab == dockTab()) return;
        closeOverlays();
        if (tab == BottomDock.SESSIONS) openSessions();
        else if (tab == BottomDock.TASKS) openTasks();
        else if (current != (tab == BottomDock.PANES ? panes : stats)) select(tab == BottomDock.PANES ? panes : stats);
        else tabs();
    }

    /** Shows or hides the top bar, quota strip and dock together, for a screen that takes the whole window. */
    private void chrome(int visibility) {
        topChrome.setVisibility(visibility);
        dock.setVisibility(visibility);
        // a dock that is gone gets no layout pass to say so; coming back, its next layout reports the height
        if (visibility != View.VISIBLE) steward.dock(0);
    }

    private void openPane(String id) {
        showPane(id, panes.walkOrder());
    }

    private boolean pinsOpen() {
        return pins != null && pins.view().getVisibility() == View.VISIBLE;
    }

    /** Every pinned message over the tabs, like a pane page; the way back is its own Back button. */
    private void openPins() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        pins.view().setVisibility(View.VISIBLE);
        Usage.screen("pins");
        if (resumed) pins.show();
    }

    private boolean projectsOpen() {
        return projects != null && projects.view().getVisibility() == View.VISIBLE;
    }

    private void closeOverlays() {
        if (sessionOpen()) closeSession();
        if (paneConsoleOpen()) closePaneConsole();
        if (gitOpen()) closeGit();
        if (explorerOpen()) closeExplorer();
        if (pinsOpen()) closePins();
        if (projectsOpen()) closeProjects();
        if (tasksOpen()) closeTasks();
        if (alertsOpen()) closeAlerts();
        if (geminiNotesOpen()) closeGeminiNotes();
        if (devicesOpen()) closeDevices();
        if (sessionsOpen()) closeSessions();
        if (monitorOpen()) closeMonitor();
        if (pcOpen()) closePc();
        if (consoleOpen()) closeConsole();
    }

    private boolean monitorOpen() {
        return monitor != null && monitor.view().getVisibility() == View.VISIBLE;
    }

    /** The whole day on one page, over the tabs; its Back button is the way out. */
    private void openMonitor() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        monitor.view().setVisibility(View.VISIBLE);
        Usage.screen("monitor");
        if (resumed) monitor.show();
    }

    private void closeMonitor() {
        monitor.hide();
        monitor.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean gitOpen() {
        return git != null && git.view().getVisibility() == View.VISIBLE;
    }

    /** One pane's Git page over that pane, which keeps its place beneath; its Back button returns to the pane. */
    private void openGit(String id) {
        if (pane == null || !PaneIds.valid(id)) return;
        pane.hide();
        pane.view().setVisibility(View.GONE);
        git.open(id);
        git.view().setVisibility(View.VISIBLE);
        Usage.screen("git");
        if (resumed) git.show();
    }

    private void closeGit() {
        git.hide();
        git.view().setVisibility(View.GONE);
        if (pane == null) return;
        pane.view().setVisibility(View.VISIBLE);
        Usage.screen("pane");
        if (resumed) pane.show();
    }

    private boolean paneConsoleOpen() {
        return paneConsole != null && paneConsole.view().getVisibility() == View.VISIBLE;
    }

    /** One pane's Console over that pane, which keeps its place beneath; its Back button returns to the pane. */
    private void openPaneConsole(String id) {
        if (pane == null || !PaneIds.valid(id)) return;
        paneConsoleId = id;
        pane.hide();
        pane.view().setVisibility(View.GONE);
        paneConsole.open(id);
        paneConsole.view().setVisibility(View.VISIBLE);
        Usage.screen("pane-console");
        if (resumed) paneConsole.show();
    }

    private void closePaneConsole() {
        paneConsole.hide();
        paneConsole.view().setVisibility(View.GONE);
        if (pane == null) return;
        pane.view().setVisibility(View.VISIBLE);
        Usage.screen("pane");
        if (resumed) pane.show();
    }

    private boolean explorerOpen() {
        return explorer != null && explorer.view().getVisibility() == View.VISIBLE;
    }

    /** One pane's project files over that pane, which keeps its place beneath; its Back button returns to the pane. */
    private void openExplorer(String id) {
        if (pane == null || !PaneIds.valid(id)) return;
        pane.hide();
        pane.view().setVisibility(View.GONE);
        explorer.open(id);
        explorer.view().setVisibility(View.VISIBLE);
        Usage.screen("explorer");
        if (resumed) explorer.show();
    }

    private void closeExplorer() {
        explorer.hide();
        explorer.view().setVisibility(View.GONE);
        if (pane == null) return;
        pane.view().setVisibility(View.VISIBLE);
        Usage.screen("pane");
        if (resumed) pane.show();
    }

    private boolean consoleOpen() {
        return console != null && console.view().getVisibility() == View.VISIBLE;
    }

    /**
     * The steward sheet's Console: the open pane's own, else the global one. Only the pane and the tabs have a native way back
     * from it; over any other page the dashboard's console page opens instead.
     */
    private void stewardConsole() {
        if (paneConsoleOpen() || consoleOpen()) return;
        boolean overPane = pane != null && !gitOpen() && !explorerOpen();
        if (overPane) openPaneConsole(paneId);
        else if (pane == null && dock.getVisibility() == View.VISIBLE) openConsole();
        else openDashboard(DashboardLink.EXTRA_VIEW, pane != null ? "console/" + paneId : "console");
    }

    /** A command in a project folder of this PC, over the tabs; its Back button is the way out. */
    private void openConsole() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        console.view().setVisibility(View.VISIBLE);
        Usage.screen("console");
        if (resumed) console.show();
    }

    private void closeConsole() {
        console.hide();
        console.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean pcOpen() {
        return pc != null && pc.view().getVisibility() == View.VISIBLE;
    }

    /** This PC (volume, brightness, lock, its screen), over the tabs; its Back button is the way out. */
    private void openPc() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        pc.view().setVisibility(View.VISIBLE);
        Usage.screen("pc");
        if (resumed) pc.show();
    }

    private void closePc() {
        pc.hide();
        pc.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean sessionOpen() {
        return session != null && session.view().getVisibility() == View.VISIBLE;
    }

    /** One past session read in full over whatever is open, the tab bar out of the way; Back returns to what was under it. */
    private void openSession(String id) {
        openSession(id, null, 0, null);
    }

    private void openSession(String id, String hit, long at, String words) {
        if (!sessionOpen()) {
            barBeforeSession = topChrome.getVisibility() == View.VISIBLE;
            dockBeforeSession = dock.getVisibility() == View.VISIBLE;
            chrome(View.GONE);
        }
        hideAll();
        session.view().setVisibility(View.VISIBLE);
        session.view().bringToFront();
        session.open(id, hit, at, words);
        Usage.screen("session");
        if (resumed) session.show();
    }

    private void closeSession() {
        session.close();
        session.view().setVisibility(View.GONE);
        if (barBeforeSession) topChrome.setVisibility(View.VISIBLE);
        if (dockBeforeSession) dock.setVisibility(View.VISIBLE);
        Usage.screen(sessionsOpen() ? "sessions" : pane != null ? "pane" : screenName());
        if (resumed) showTop();
    }

    private boolean sessionsOpen() {
        return sessions != null && sessions.view().getVisibility() == View.VISIBLE;
    }

    /** Past agent sessions, newest first, over the tabs; its Back button is the way out. */
    private void openSessions() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        topChrome.setVisibility(View.GONE);
        sessions.view().setVisibility(View.VISIBLE);
        tabs();
        Usage.screen("sessions");
        if (resumed) sessions.show();
    }

    private void closeSessions() {
        sessions.hide();
        sessions.view().setVisibility(View.GONE);
        topChrome.setVisibility(View.VISIBLE);
        tabs();
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean devicesOpen() {
        return devices != null && devices.view().getVisibility() == View.VISIBLE;
    }

    /** The paired devices and how this phone reaches the server, over the tabs; its Back button is the way out. */
    private void openDevices() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        devices.view().setVisibility(View.VISIBLE);
        Usage.screen("devices");
        if (resumed) devices.show();
    }

    /** Starts the background connection that shows notifications, asking for the permission first on Android 13+. */
    private void startNotifications() {
        if (!Session.wanted(this)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        }
        EventService.start(this);
    }

    private void closeDevices() {
        devices.hide();
        devices.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean alertsOpen() {
        return alerts != null && alerts.view().getVisibility() == View.VISIBLE;
    }

    /** The notifications of the last week, over the tabs; its Back button is the way out. */
    private void openAlerts() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        alerts.view().setVisibility(View.VISIBLE);
        Usage.screen("alerts");
        if (resumed) alerts.show();
    }

    private void closeAlerts() {
        alerts.hide();
        alerts.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        tabs(); // visiting the list cleared the moon's count
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean geminiNotesOpen() {
        return geminiNotes != null && geminiNotes.view().getVisibility() == View.VISIBLE;
    }

    /** The notes Chat Gemini finds through the connector, over the tabs; read-only, Back is the way out. */
    private void openGeminiNotes() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        geminiNotes.view().setVisibility(View.VISIBLE);
        Usage.screen("gemini");
        if (resumed) geminiNotes.show();
    }

    private void closeGeminiNotes() {
        geminiNotes.hide();
        geminiNotes.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private boolean tasksOpen() {
        return tasks != null && tasks.view().getVisibility() == View.VISIBLE;
    }

    /** The tasks on each project's board, over the tabs; its Back button is the way out. */
    private void openTasks() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        topChrome.setVisibility(View.GONE);
        tasks.view().setVisibility(View.VISIBLE);
        tabs();
        Usage.screen("tasks");
        if (resumed) tasks.show();
    }

    private void closeTasks() {
        tasks.hide();
        tasks.view().setVisibility(View.GONE);
        topChrome.setVisibility(View.VISIBLE);
        tabs();
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    /** The folders that can be opened as a project, over the tabs; its Back button is the way out. */
    private void openProjects() {
        if (resumed) current.hide();
        current.view().setVisibility(View.GONE);
        chrome(View.GONE);
        projects.view().setVisibility(View.VISIBLE);
        Usage.screen("projects");
        if (resumed) projects.show();
    }

    private void closeProjects() {
        projects.hide();
        projects.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    private void closePins() {
        pins.hide();
        pins.release();
        pins.view().setVisibility(View.GONE);
        chrome(View.VISIBLE);
        current.view().setVisibility(View.VISIBLE);
        Usage.screen(screenName());
        if (resumed) current.show();
    }

    /** One pane's own page over the tabs. A walk to a neighbour makes a new page, so nothing of the old pane's sections carries over. */
    private void showPane(String id, List<String> order) {
        boolean first = pane == null;
        steward.dismiss();
        if (!first) {
            pane.release();
            content.removeView(pane.view());
        } else {
            if (current != null) current.hide();
            panes.leave();
        }
        paneId = id;
        paneOrder = order;
        pane = new PaneScreen(this, p, id, order, new PaneScreen.Hooks() {
            @Override
            public void back() {
                closePane();
            }

            @Override
            public void open(String next, List<String> walk) {
                showPane(next, walk);
            }

            @Override
            public void dashboard(String view) {
                if (view.startsWith("console/")) {
                    openPaneConsole(view.substring("console/".length()));
                    return;
                }
                if (view.startsWith("git/")) {
                    openGit(view.substring("git/".length()));
                    return;
                }
                if (view.startsWith("explorer/")) {
                    openExplorer(view.substring("explorer/".length()));
                    return;
                }
                if (!"stats".equals(view)) {
                    openDashboard(DashboardLink.EXTRA_VIEW, view);
                    return;
                }
                closePane();
                select(stats);
            }
        });
        panes.view().setVisibility(View.GONE);
        inbox.view().setVisibility(View.GONE);
        stats.view().setVisibility(View.GONE);
        chrome(View.GONE);
        content.addView(pane.view());
        Usage.screen("pane");
        if (resumed) pane.show();
    }

    private void closePane() {
        if (pane == null) return;
        pane.release();
        content.removeView(pane.view());
        pane = null;
        chrome(View.VISIBLE);
        select(current);
    }

    /** The dashboard (a page of it when `extra` names one) over this screen; Home stays below it. */
    private void openDashboard(String extra, String value) {
        if (DashboardLink.EXTRA_VIEW.equals(extra) && value != null && value.startsWith("session/") && DashboardLink.validView(value)) {
            openSession(value.substring("session/".length()));
            return;
        }
        Intent open = new Intent(this, MainActivity.class);
        if (extra != null) open.putExtra(extra, value).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        startActivity(open);
    }
}
