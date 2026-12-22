import St from 'gi://St';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const STATE_FILE = GLib.build_filenamev([GLib.get_user_state_dir(), 'session-restore.json']);
const PROFILES = GLib.build_filenamev([GLib.get_user_state_dir(), 'session-restore-profiles.json']);
const SAVE_INTERVAL_S = 60;
const PLACE_WINDOW_S = 120;

// Snapshots run on a timer because gnome-shell gets no reliable hook before apps
// are killed at logout; a snapshot taken mid-teardown can drop a few apps once.
export default class SessionRestore extends Extension {
    enable() {
        this._tracker = Shell.WindowTracker.get_default();
        this._layout = this._key();
        if (GLib.file_test(PROFILES, GLib.FileTest.EXISTS)) {
            this._db = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(PROFILES)[1]));
        } else {
            this._db = {auto:true, items:[], selected:{}, sessions:{}};
            if (GLib.file_test(STATE_FILE, GLib.FileTest.EXISTS))
                this._db.sessions[this._layout] = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(STATE_FILE)[1]));
        }
        this._button = new PanelMenu.Button(0.5, 'Session Restore');
        this._button.add_child(new St.Icon({icon_name:'view-grid-symbolic', style_class:'system-status-icon'}));
        Main.panel.addToStatusArea(this.uuid, this._button);
        this._refresh();
        this._deferred = false;
        this._modeId = Main.sessionMode.connect('updated', () => {
            this._button.visible = !Main.sessionMode.isLocked;
            if (this._deferred && !Main.sessionMode.isLocked) {
                this._deferred = false;
                this._changed();
            }
        });
        this._monitorId = Main.layoutManager.connect('monitors-changed', () => this._changed());
        this._saveId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, SAVE_INTERVAL_S, () => {
            this._save();
            return GLib.SOURCE_CONTINUE;
        });
        if (Main.layoutManager._startingUp)
            this._startupId = Main.layoutManager.connect('startup-complete', () => {
                Main.layoutManager.disconnect(this._startupId);
                this._startupId = null;
                this._layout = this._key();
                this._refresh();
                this._restore();
            });
        else
            this._restore();
    }

    disable() {
        if (this._startupId) Main.layoutManager.disconnect(this._startupId);
        if (this._modeId) Main.sessionMode.disconnect(this._modeId);
        if (this._monitorId) Main.layoutManager.disconnect(this._monitorId);
        this._stopPlacing();
        if (this._saveId) GLib.source_remove(this._saveId);
        if (this._changeId) GLib.source_remove(this._changeId);
        this._button?.destroy();
        this._startupId = this._saveId = this._changeId = this._monitorId = null;
        this._tracker = this._button = null;
    }

    _screens() {
        const ids = new Map();
        for (const m of global.backend.get_monitor_manager().get_logical_monitors())
            ids.set(m.get_number(), m.get_monitors().map(d =>
                [d.get_connector(), d.get_product(), d.get_serial()].join(':')).sort().join('+'));
        return Main.layoutManager.monitors.map(m => ({
            id: ids.get(m.index) || String(m.index), x:m.x, y:m.y,
            width:m.width, height:m.height, scale:global.display.get_monitor_scale(m.index),
            primary:m.index === global.display.get_primary_monitor(),
        }));
    }

    _key() {
        return JSON.stringify(this._screens().sort((a,b) => a.id.localeCompare(b.id)));
    }

    _persist() {
        Gio.File.new_for_path(PROFILES).replace_contents(new TextEncoder().encode(JSON.stringify(this._db)),
            null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    }

    _write() {
        this._persist();
        this._refresh();
    }

    _refresh() {
        const menu = this._button.menu;
        menu.removeAll();
        const db = this._db;
        const current = db.items.find(p => p.name === db.selected[this._layout]);
        const label = current?.name ?? 'Last session';
        menu.addAction(label + ' · ' + this._screens().length + (this._screens().length === 1 ? ' display' : ' displays'), () => {}).setSensitive(false);
        const toggle = (label, value, change) => {
            const item = new PopupMenu.PopupSwitchMenuItem(label, value);
            item.connect('toggled', (_,on) => {
                change(on);
                this._persist();
            });
            menu.addMenuItem(item);
        };
        toggle('Automatic switching', db.auto, on => db.auto = on);
        if (current)
            toggle('Lock profile', current.locked, on => current.locked = on);
        const field = new PopupMenu.PopupBaseMenuItem({activate:false, can_focus:false});
        const entry = new St.Entry({hint_text:'New profile name', x_expand:true});
        field.add_child(entry);
        menu.addMenuItem(field);
        const save = () => {
            const name = entry.get_text().trim().slice(0,40);
            if (!name || db.items.some(p => p.name === name)) {
                Main.notify('Session Restore', 'Enter a new, unique profile name.');
                return;
            }
            if (this._changeId || this._layout !== this._key()) return;
            db.items.push({name, locked:true, windows:this._snapshot()});
            db.selected[this._layout] = name;
            menu.close();
            this._write();
        };
        entry.clutter_text.connect('activate', save);
        menu.addAction('Save as new profile', save);
        if (current)
            menu.addAction('Update current profile', () => {
                if (!current.locked && !this._changeId && this._key() === this._layout) {
                    current.windows = this._snapshot();
                    this._write();
                }
            }).setSensitive(!current.locked);
        const load = new PopupMenu.PopupSubMenuMenuItem('Load profile');
        menu.addMenuItem(load);
        for (const p of db.items)
            load.menu.addAction(p.name, () => this._load(p));
        load.menu.addAction('Last session on these displays', () => this._load(null));
    }

    _load(profile) {
        if (this._changeId || this._key() !== this._layout) return;
        this._db.selected[this._layout] = profile?.name ?? null;
        this._write();
        this._restore();
    }

    _changed() {
        this._stopPlacing();
        if (this._changeId) GLib.source_remove(this._changeId);
        this._changeId = GLib.timeout_add(0, 1800, () => {
            this._changeId = null;
            this._layout = this._key();
            this._refresh();
            this._deferred = Main.sessionMode.isLocked;
            if (this._db.auto && !this._deferred)
                this._restore();
            return GLib.SOURCE_REMOVE;
        });
    }

    _place(win, saved) {
        const screens = this._screens();
        let i = screens.findIndex(m => m.id === saved.screen?.id);
        if (i < 0) i = saved.screen ? global.display.get_primary_monitor()
            : screens.findIndex(m => saved.rect[0] >= m.x && saved.rect[0] < m.x+m.width &&
                saved.rect[1] >= m.y && saved.rect[1] < m.y+m.height);
        if (!screens[i]) i = global.display.get_primary_monitor();
        if (!screens[i]) return;
        if (win.is_fullscreen() && !saved.full) win.unmake_fullscreen();
        if (win.is_maximized() && !saved.max) win.unmaximize();
        if (win.get_monitor() !== i) win.move_to_monitor(i);
        const m = screens[i], old = saved.screen ?? m;
        const [x,y,w,h] = saved.rect;
        const width = Math.min(w,m.width), height = Math.min(h,m.height);
        const left = m.x + Math.max(0,Math.min(x-old.x,m.width-width));
        const top = m.y + Math.max(0,Math.min(y-old.y,m.height-height));
        if (!saved.max && !saved.full)
            win.move_resize_frame(false,left,top,width,height);
        if (saved.max && !win.is_maximized()) win.maximize();
        if (saved.full && !win.is_fullscreen()) win.make_fullscreen();
    }

    _save() {
        if (this._changeId || Main.sessionMode.isLocked || this._layout !== this._key()) return;
        const windows = this._snapshot();
        if (!windows.length) return;
        this._db.sessions[this._layout] = windows;
        this._persist();
    }

    _restore() {
        this._stopPlacing();
        const profile = this._db.items.find(p => p.name === this._db.selected[this._layout]);
        this._pending = [...(profile?.windows ?? this._db.sessions[this._layout] ?? [])];
        if (!this._pending.length) return;

        // Dynamic workspaces collapse empty ones before their windows show up
        const workspaceManager = global.workspace_manager;
        const lastWs = Math.max(-1, ...this._pending.map(s => s.ws));
        while (workspaceManager.n_workspaces <= lastWs)
            workspaceManager.append_new_workspace(false, global.get_current_time());
        for (let i = 0; i <= lastWs; i++)
            Main.wm.keepWorkspaceAlive(workspaceManager.get_workspace_by_index(i), PLACE_WINDOW_S * 1000);

        this._watched = new Map();
        this._createdId = global.display.connect('window-created', (_display, win) => this._watch(win));
        // A window that an app activates on a workspace the user is not on asks for attention
        // instead, and the shell would announce every restored app with an "is ready" banner.
        this._attentionId = global.display.connect('window-demands-attention', (_display, win) => {
            if (this._watched.get(win)?.saved)
                win.unset_demands_attention();
        });
        this._placeTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, PLACE_WINDOW_S, () => {
            this._placeTimeoutId = null;
            this._stopPlacing();
            return GLib.SOURCE_REMOVE;
        });

        for (const actor of global.get_window_actors()) {
            const win = actor.meta_window;
            if (win.get_window_type() !== Meta.WindowType.NORMAL || win.is_skip_taskbar()) continue;
            const saved = this._claim(win);
            if (saved) this._place(win, saved);
        }
        const appSystem = Shell.AppSystem.get_default();
        for (const appId of new Set(this._pending.map(s => s.app))) {
            const app = appSystem.lookup_app(appId);
            if (app?.get_state() === Shell.AppState.STOPPED)
                app.launch(0, -1, Shell.AppLaunchGpu.APP_PREF);
        }

    }

    _stopPlacing() {
        if (this._createdId)
            global.display.disconnect(this._createdId);
        if (this._attentionId)
            global.display.disconnect(this._attentionId);
        if (this._placeTimeoutId)
            GLib.source_remove(this._placeTimeoutId);
        if (this._switchBackId)
            GLib.source_remove(this._switchBackId);
        for (const win of [...this._watched?.keys() ?? []])
            this._unwatch(win);
        this._createdId = this._attentionId = this._placeTimeoutId = this._switchBackId = null;
        this._pending = this._watched = null;
    }

    _watch(win) {
        const entry = {saved: null};
        let mapped = false;
        let shown = false;
        let replaced = false;
        let applying = false;
        const applyGeometry = () => {
            applying = true;
            this._place(win, entry.saved);
            applying = false;
        };
        // The workspace is set as soon as the window's app is known. A Wayland window gets its
        // app id between its creation and its first buffer, so this is before it is drawn and
        // it never shows up on the workspace the user is looking at.
        const identify = () => {
            entry.saved ??= this._claim(win);
            if (mapped || !win.mapped)
                return;
            mapped = true;
            if (!entry.saved)
                this._unwatch(win);
            else
                applyGeometry();
        };
        // Mutter places some windows after they are mapped, X11 ones on a hidden workspace as
        // late as their first buffer, which moves them away from the saved position. Once the
        // window has been shown, a move is the user's and is left alone.
        const moved = () => {
            if (!mapped || shown || replaced || applying)
                return;
            replaced = true;
            applyGeometry();
        };
        const firstShown = () => {
            if (!mapped || shown)
                return;
            shown = true;
            applyGeometry();
        };
        entry.ids = [
            win.connect('notify::wm-class', identify),
            win.connect('notify::gtk-application-id', identify),
            win.connect('notify::mapped', identify),
            win.connect('position-changed', moved),
            win.connect('shown', firstShown),
            win.connect('notify::user-time', () => entry.saved && this._guardWorkspace(win)),
            win.connect('unmanaged', () => this._unwatch(win)),
        ];
        this._watched.set(win, entry);
        identify();
    }

    _unwatch(win) {
        for (const id of this._watched.get(win)?.ids ?? [])
            win.disconnect(id);
        this._watched.delete(win);
    }

    // When an app activates its own window with a fresh timestamp, as X11 apps do, Mutter
    // switches to the window's workspace. Activation sets the window's user time first, so
    // when that happens outside of an input event the switch that follows is undone.
    _guardWorkspace(win) {
        if (global.get_current_time() !== 0 || this._switchBackId)
            return;
        const workspace = global.workspace_manager.get_active_workspace();
        this._switchBackId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._switchBackId = null;
            const active = global.workspace_manager.get_active_workspace();
            if (active !== workspace && active === win.get_workspace() && workspace.index() >= 0)
                workspace.activate(global.get_current_time());
            return GLib.SOURCE_REMOVE;
        });
    }

    _claim(win) {
        const appId = this._tracker.get_window_app(win)?.get_id();
        const i = this._pending.findIndex(s => s.app === appId);
        if (i < 0)
            return null;
        // Windows of the same app are matched in save order, not by identity
        const [saved] = this._pending.splice(i, 1);
        win.change_workspace_by_index(saved.ws, false);
        return saved;
    }

    _snapshot() {
        const screens = this._screens();
        return global.get_window_actors()
            .map(actor => actor.meta_window)
            .filter(win => win.get_window_type() === Meta.WindowType.NORMAL && !win.is_skip_taskbar())
            .map(win => ({win, app: this._tracker.get_window_app(win)}))
            .filter(({app}) => app && !app.is_window_backed())
            .map(({win, app}) => {
                const r = win.get_frame_rect();
                return {
                    app: app.get_id(),
                    ws: win.get_workspace()?.index() ?? 0,
                    screen: screens[win.get_monitor()],
                    full: win.is_fullscreen(),
                    max: win.is_maximized(),
                    rect: [r.x, r.y, r.width, r.height],
                };
            });

    }
}
