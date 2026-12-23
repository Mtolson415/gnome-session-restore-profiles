import {compatible,player,conversation,moveOrder,labels,distance} from './layout.js';
import St from 'gi://St';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {destination,match,update} from './model.js';
import {uuid,openStore,path,write,reload} from './store.js';
import {bindings} from './options.js';
import {Agent} from './agent.js';

const PLACE_WINDOW_S=45;
const wm=()=>global.workspace_manager;
const notify=msg=>Main.notify('Session Restore',msg);

export default class SessionRestore extends Extension {
    enable() {
        this.settings=this.getSettings();
        this._tracker=Shell.WindowTracker.get_default();
        this.ids=new WeakMap();
        this.previousOrder=null;
        this.review=new Set();
        this.keys=[];
        this.wmPrefs=new Gio.Settings({schema_id:'org.gnome.desktop.wm.preferences'});
        this.dynamic=new Gio.Settings({schema_id:'org.gnome.mutter'}).get_boolean('dynamic-workspaces');
        this._layout=this._key();
        this.store=openStore(this._layout,this.settings);
        this._button=new PanelMenu.Button(0.5,'Session Restore');
        this._button.add_child(new St.Icon({icon_name:'view-grid-symbolic',style_class:'system-status-icon'}));
        Main.panel.addToStatusArea(this.uuid,this._button);
        this._button.menu.connect('open-state-changed',(_,open)=>{
            if(open){this._reload();this._refresh();}
            else if(this.pending)this._cancel();
        });
        this._modeId=Main.sessionMode.connect('updated',()=>{
            this._button.visible=!Main.sessionMode.isLocked;
            if(Main.sessionMode.isLocked){this._cancel();this._stopPlacing();}
            else if(this._deferred||this.opt('resume'))this._changed(true);
        });
        this._monitorId=Main.layoutManager.connect('monitors-changed',()=>this._changed());
        this._settingsId=this.settings.connect('changed',(_,k)=>{
            if(k==='agents'||k==='shortcuts'||k in bindings)this._integrations();
            if(!this.opt('auto') && this.pending?.automatic)this._cancel();
        });
        this._integrations();
        this._saveId=GLib.timeout_add_seconds(0,60,()=>{
            try {this._save();} catch(e){console.error(e);}
            return GLib.SOURCE_CONTINUE;
        });
        const start=()=>{
            this._layout=this._key();
            this.current=this.active?.name;
            this.appliedKey=this._layout;
            this._refresh();
            if(this.opt('startup')&&!Main.sessionMode.isLocked){
                const state=this.active?.state??this.db.sessions[this._layout];
                if(state?.windows.length)this._apply(state,'full',true);
            }
        };
        if(Main.layoutManager._startingUp)this._startupId=Main.layoutManager.connect('startup-complete',start);
        else start();
    }

    disable() {
        this._cancel();
        this._stopPlacing();
        this.agent?.destroy();
        for(const k of this.keys)Main.wm.removeKeybinding(k);
        for(const id of [this._saveId,this._changeId,this._holdId])if(id)GLib.source_remove(id);
        if(this._startupId)Main.layoutManager.disconnect(this._startupId);
        Main.layoutManager.disconnect(this._monitorId);
        Main.sessionMode.disconnect(this._modeId);
        this.settings.disconnect(this._settingsId);
        this._button.destroy();
        this._startupId=this._changeId=this._holdId=null;
        this.review.clear();
        this._deferred=false;
        for(const [key,{before,next}] of this.original??[]){
            if(this.wmPrefs.get_value(key).equal(next))this.wmPrefs.set_value(key,before);
        }
        this.original=null;
    }

    get db(){return this.store.db;}
    get parent(){return this.db.parents.find(p=>p.key===this._layout);}
    get active(){return this.parent?.layouts.find(l=>l.id===this.parent.last);}
    opt(k){return this.settings.get_boolean(k);}
    list(k){return this.settings.get_string(k).split(/[\s,]+/).filter(Boolean);}
    _reload(){this.store=reload();}
    _persist(){
        try {this.store.etag=write(path,this.db,this.store.etag);}
        catch(e){this._reload();notify('Layouts changed elsewhere. Please try again.');throw e;}
    }
    _integrations(){
        this.agent?.destroy();
        this.agent=this.opt('agents')?new Agent(this):null;
        for(const k of this.keys)Main.wm.removeKeybinding(k);
        this.keys=[];
        if(!this.opt('shortcuts'))return;
        const actions=[()=>this._button.menu.toggle(),()=>this._request(this.active),
            ()=>this._undo(),()=>this.settings.set_boolean('auto',!this.opt('auto'))];
        Object.keys(bindings).forEach((k,i)=>{
            if(!this.settings.get_boolean(k+'-enabled')||!this.settings.get_strv(k).length)return;
            if(Main.wm.addKeybinding(k,this.settings,Meta.KeyBindingFlags.NONE,Shell.ActionMode.NORMAL,actions[i]))
                this.keys.push(k);
            else notify('Shortcut unavailable for '+bindings[k]);
        });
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
    _workspaceMenu(menu){
        const n=wm().n_workspaces;
        const current=wm().get_active_workspace_index();
        const names=this.wmPrefs.get_strv('workspace-names');
        const title=i=>'W'+(i+1)+(names[i]?' · '+names[i]:'');
        const organized=new PopupMenu.PopupSubMenuMenuItem('Arrange workspaces');
        menu.addMenuItem(organized);
        const list=organized.menu;
        if(this.review.size&&this.holding?.index()>=0){
            list.addAction('Finish reviewing windows first',()=>{}).setSensitive(false);
            return;
        }
        const state={count:n,groups:Array.from({length:n},(_,i)=>this.deskGroups?.get(wm().get_workspace_by_index(i)))};
        const move=(to,mode)=>this._order(moveOrder(state,current,to,mode));
        if(this.previousOrder)list.addAction('Undo reordering',()=>this._undoOrder());
        if(current>0)list.addAction('Move '+title(current)+' up',()=>move(current-1));
        if(current<n-1)list.addAction('Move '+title(current)+' down',()=>move(current+1));
        for(let i=0;i<n;i++){
            if(i===current)continue;
            list.addAction('Move current to '+title(i),()=>move(i));
            list.addAction('Swap with '+title(i),()=>move(i,'swap'));
            if(state.groups?.[current])list.addAction('Move group to '+title(i),()=>move(i,'group'));
        }
    }
    _order(order,undo=false){
        if(this._changeId||this._key()!==this._layout||order.length!==wm().n_workspaces||
            new Set(order).size!==order.length||order.some(i=>i<0||i>=order.length))
            return notify('Workspace list changed. Reopen the menu.');
        this._stopPlacing();
        const desks=order.map((_,i)=>wm().get_workspace_by_index(i));
        const names=this.wmPrefs.get_strv('workspace-names');
        this.previousOrder=undo?null:{desks,names};
        const current=wm().get_active_workspace();
        for(const [i,old] of order.entries()){
            if(desks[old].index()!==i)wm().reorder_workspace(desks[old],i);
        }
        if(names.length)this._setWm('workspace-names',order.map(i=>names[i]??''));
        current.activate(global.get_current_time());
        notify(undo?'Workspace order restored':'Reordered. Update an unlocked layout to save.');
    }
    _undoOrder(){
        const old=this.previousOrder;
        if(!old)return;
        this._order(old.desks.map(d=>d.index()),true);
    }

    _refresh(){
        const menu=this._button.menu;
        menu.removeAll();
        const sub=(label)=>{
            const item=new PopupMenu.PopupSubMenuMenuItem(label);
            menu.addMenuItem(item);
            return item.menu;
        };
        const toggle=(label,value,fn)=>{
            const item=new PopupMenu.PopupSwitchMenuItem(label,value);
            item.connect('toggled',(_,on)=>fn(on));
            menu.addMenuItem(item);
        };
        const p=this.parent,l=this.active;
        if(this.pending){
            const b=this.pending;
            this.label=menu.addAction(b.title,()=>{}).label;
            menu.addAction(b.detail,()=>{}).setSensitive(false);
            menu.addAction('Switch now',()=>this._execute());
            menu.addAction('Cancel',()=>this._cancel());
            return;
        }
        const setup=p?.name??(this._screens().length===1?'Mobile':'Workstation');
        menu.addAction(setup+'  ·  '+(l?.name??'Current session'),()=>{}).setSensitive(false);
        if(p?.layouts.length){
            const layouts=sub('Switch layout');
            for(const x of p.layouts)layouts.addAction(x.name+(x.locked?'  🔒':''),()=>this._request(x));
        }
        const field=new PopupMenu.PopupBaseMenuItem({activate:false,can_focus:false});
        const entry=new St.Entry({hint_text:'New layout name',x_expand:true});
        field.add_child(entry);
        menu.addMenuItem(field);
        const save=()=>{
            const name=entry.get_text().trim().slice(0,48);
            if(!name||p?.layouts.some(x=>x.name===name))return notify('Choose a unique layout name.');
            if(this._layout!==this._key()||this._changeId)return notify('Wait for displays to settle.');
            const group=p??{name:setup,key:this._layout,layouts:[]};
            if(!p)this.db.parents.push(group);
            const x={id:uuid(),name,locked:true,history:[],state:this._snapshot()};
            group.layouts.push(x);
            group.last=x.id;
            group.primary??=x.id;
            this.current=name;this.appliedKey=this._layout;
            this._persist();
            menu.close();
            notify('Saved '+setup+' / '+name);
        };
        entry.clutter_text.connect('activate',save);
        menu.addAction('Save new layout',save);
        if(l){
            toggle('Lock layout',l.locked,on=>{l.locked=on;this._persist();edit.setSensitive(!on);});
            const edit=menu.addAction('Update layout',()=>{
                if(this._changeId||this._layout!==this._key())return;
                const s=this._snapshot();
                for(const w of s.windows){
                    const old=l.state.windows.find(a=>a.id===w.id);
                    w.document=old?.document;
                    w.link??=old?.link;
                }
                update(l,s);this._persist();notify('Layout updated');
            });
            edit.setSensitive(!l.locked);
            const modes=sub('Restore layout');
            for(const [key,label] of Object.entries({full:'Full restore',layout:'Move open windows only',launch:'Open missing apps only',preview:'Preview changes'}))
                modes.addAction(label,()=>this._request(l,key));
            for(const app of new Set(l.state.windows.map(w=>w.app)))
                modes.addAction('Only '+app.replace(/\.desktop$/,''),()=>this._request(l,'select',false,app));
        }
        if(p?.layouts.length){
            const session=this.db.sessions[this._layout];
            if(session?.windows.length)menu.addAction('Resume last session',()=>{
                if(this._changeId||this._layout!==this._key())return;
                this.db.undo={key:this._layout,state:this._snapshot(true),last:p.last};
                p.last=null;this.current=null;this.appliedKey=this._layout;this._persist();
                this._apply(session,'full',true);
            });
        }
        if(this.review.size){
            const r=sub('Review windows ('+this.review.size+')');
            for(const w of this.review){
                const name=this._tracker.get_window_app(w)?.get_name()??'Window';
                r.addAction('View '+name,()=>Main.activateWindow(w));
                r.addAction('Request close · '+name,()=>w.delete(global.get_current_time()));
            }
        }
        if(this.db.undo?.key===this._layout)menu.addAction('Undo last switch',()=>this._undo());
        this._workspaceMenu(menu);
        if(l){
            const windows=sub('Window assignments');
            const codes=labels(l.state,JSON.parse(p.key));
            l.state.windows.forEach((w,i)=>{
                const name=player(w)?'Spotify '+player(w):Shell.AppSystem.get_default().lookup_app(w.app)?.get_name()??w.app;
                windows.addAction(name+' · '+codes[i],()=>{
                    const live=this._plan(l.state).pairs.find(([a])=>a.id===w.id);
                    if(live)Main.activateWindow(live[1].win);
                    else notify('Window is not currently open.');
                });
            });
        }
        toggle('Automatic switching',this.opt('auto'),v=>this.settings.set_boolean('auto',v));
        menu.addAction('Preferences',()=>this.openPreferences());
    }

    _cancel(){
        if(this.timer)GLib.source_remove(this.timer);
        this.timer=null;
        this.pending=null;
        this._button.menu.close();
    }
    _changed(force=false){
        this.previousOrder=null;
        this._cancel();
        this._stopPlacing();
        if(this._changeId)GLib.source_remove(this._changeId);
        this._changeId=GLib.timeout_add(0,Math.max(100,this.settings.get_int('delay')*1000),()=>{
            this._changeId=null;
            this._deferred=Main.sessionMode.isLocked;
            if(this._deferred)return GLib.SOURCE_REMOVE;
            this._reload();
            const old=this._layout;
            this._layout=this._key();
            if(((old!==this._layout&&this.appliedKey!==this._layout)||force)&&this.opt('auto')){
                const next=destination(this.parent,this.current);
                if(next)this._request(next,null,true);
                else notify('New display setup. Save a layout from the grid menu.');
            }
            return GLib.SOURCE_REMOVE;
        });
    }
    _plan(state){
        const live=this._live();
        const plan=match(state.windows.filter(w=>!this.list('ignore').includes(w.app)),live);
        plan.extras=plan.extras.filter(w=>!this.list('global-apps').includes(w.app)&&
            !this.parent?.shared?.includes(w.app)&&!this.review.has(w.win));
        plan.apps=[...new Set(plan.left.map(x=>x.app))].filter(id=>
            Shell.AppSystem.get_default().lookup_app(id)?.get_state()===Shell.AppState.STOPPED);
        return plan;
    }
    _request(l,mode=null,automatic=false,app=null,agent=false){
        if(!l||this._changeId||Main.sessionMode.isLocked||this._key()!==this._layout)return;
        this._cancel();
        mode??=this.settings.get_string('mode');
        const state=app?{...l.state,windows:l.state.windows.filter(w=>w.app===app)}:l.state;
        const {pairs,extras,apps}=this._plan(state);
        const n=automatic?Math.max(0,this.settings.get_int('countdown')):0;
        const title=(agent?'Agent request · ':'')+this.parent.name+' / '+l.name;
        const close=['full','preview'].includes(mode)&&!agent?extras.filter(x=>this._canClose(x,state)).length:0;
        const detail=[(mode==='launch'?0:pairs.length)+' move',
            (mode==='layout'||!this.opt('launch')?0:apps.length)+' open',
            close+' close',(['full','preview'].includes(mode)?extras.length-close:0)+' review',state.count+' desks'].join(' · ');
        this.pending={closable:extras.filter(x=>this._canClose(x,state)).map(x=>x.id),id:l.id,key:this._layout,mode:mode==='preview'?'full':mode,app,automatic,title,detail,etag:this.store.etag,agent};
        // PopupMenu closes after activating an item. Reopen on the next loop turn.
        if(!automatic){
            const pending=this.pending;
            GLib.idle_add(0,()=>{
                if(this.pending===pending)this._button.menu.open();
                return GLib.SOURCE_REMOVE;
            });
            return;
        }
        this._button.menu.open();
        if(automatic&&mode!=='preview'&&!agent){
            let left=n;
            if(!left)return this._execute();
            this.label.text=title+' · '+left+'s';
            this.timer=GLib.timeout_add(0,1000,()=>{
                if(!this._button.menu.isOpen){this.timer=null;this._cancel();return GLib.SOURCE_REMOVE;}
                if(--left>0){this.label.text=title+' · '+left+'s';return GLib.SOURCE_CONTINUE;}
                this.timer=null;
                this._execute();
                return GLib.SOURCE_REMOVE;
            });
        }
    }
    _execute(){
        const b=this.pending;
        this._cancel();
        this._reload();
        if(!b||this._key()!==b.key||Main.sessionMode.isLocked||this._changeId||b.etag!==this.store.etag)
            return notify('Setup changed. Select the layout again.');
        const l=this.parent.layouts.find(x=>x.id===b.id);
        if(!l)return;
        this.db.undo={key:b.key,state:this._snapshot(true),last:this.parent.last};
        if(['full','layout'].includes(b.mode)){this.parent.last=l.id;this.current=l.name;this.appliedKey=this._layout;}
        this._persist();
        try {this._apply(b.app?{...l.state,windows:l.state.windows.filter(w=>w.app===b.app)}:l.state,b.mode,false,b.agent,b.closable);}
        catch(e){console.error(e);notify('Restore incomplete. Use Undo last switch.');}
    }
    _undo(){
        this._reload();
        const u=this.db.undo;
        if(!u||u.key!==this._key()||this._changeId||Main.sessionMode.isLocked)return;
        this._cancel();
        if(this.parent)this.parent.last=u.last;
        this.current=this.active?.name;
        this.appliedKey=this._layout;
        this.db.undo=null;
        this._persist();
        this._apply(u.state,'layout',true);
    }
    _live(){
        const screens=this._screens(), result=[];
        for(const actor of global.get_window_actors()){
            const win=actor.meta_window;
            if(win.get_window_type()!==Meta.WindowType.NORMAL||win.is_skip_taskbar())continue;
            const app=this._tracker.get_window_app(win);
            if(!app||app.is_window_backed()||this.list('ignore').includes(app.get_id()))continue;
            if(!this.ids.has(win))this.ids.set(win,uuid());
            const r=win.get_frame_rect();
            const link=app.get_id()==='chatgpt.desktop'?conversation(win.title):undefined;
            result.push({win,link,role:win.get_role(),sequence:win.get_stable_sequence(),id:this.ids.get(win),app:app.get_id(),ws:win.get_workspace()?.index()??0,
                screen:screens[win.get_monitor()],rect:[r.x,r.y,r.width,r.height],
                above:win.is_above(),sticky:win.is_on_all_workspaces(),min:win.minimized,
                full:win.is_fullscreen(),max:win.is_maximized(),
                title:this.opt('titles')&&win.title?GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256,win.title,-1):null});
        }
        return result;
    }
    _snapshot(all=false){
        const windows=this._live().filter(x=>all||!this.review.has(x.win)).map(({win,sequence,...x})=>x);
        const holding=!all&&this.review.size&&this.holding?.index()>=0?this.holding.index():-1;
        const names=this.wmPrefs.get_strv('workspace-names');
        if(holding>=0){
            names.splice(holding,1);
            for(const w of windows)if(w.ws>holding)w.ws--;
        }
        const count=Math.max(1,wm().n_workspaces-(holding>=0?1:0),...windows.map(w=>w.ws+1));
        return {count,names:names.slice(0,count),groups:Array.from({length:count},(_,i)=>this.deskGroups?.get(wm().get_workspace_by_index(i))??''),windows,active:Math.min(count-1,wm().get_active_workspace_index())};
    }
    _save(){
        if(this._changeId||this.pending||Main.sessionMode.isLocked||this._key()!==this._layout)return;
        const s=this._snapshot();
        if(!s.windows.length)return;
        this._reload();
        this.db.sessions[this._layout]=s;
        this._persist();
    }
    _setWm(key,value){
        const before=this.wmPrefs.get_value(key);
        this.original??=new Map();
        const last=this.original.get(key);
        const next=new GLib.Variant(before.get_type_string(),value);
        if(!last||!last.next.equal(before))this.original.set(key,{before,next});
        else last.next=next;
        this.wmPrefs.set_value(key,next);
    }
    _desks(n){
        this.dynamic=new Gio.Settings({schema_id:'org.gnome.mutter'}).get_boolean('dynamic-workspaces');
        if(!this.dynamic)this._setWm('num-workspaces',Math.min(36,n));
        for(let i=wm().n_workspaces;i<n;i++)wm().append_new_workspace(false,global.get_current_time());
        for(let i=0;i<n;i++){
            const desk=wm().get_workspace_by_index(i);
            if(desk)Main.wm.keepWorkspaceAlive(desk,65000);
        }
    }
    _hold(win,n){
        if(!this.review.has(win)){
            this.review.add(win);
            win.connectObject('unmanaged',()=>this.review.delete(win),this._button);
        }
        if(this.opt('review')){
            this.holding=wm().get_workspace_by_index(n);
            if(win.is_on_all_workspaces())win.unstick();
            win.change_workspace_by_index(n,false);
        }else if(win.can_minimize())win.minimize();
    }
    _canClose(x,state){
        return this.opt('close')&&this.list('trusted').includes(x.app)&&x.win.can_close()&&
            !state.windows.some(w=>w.app===x.app);
    }
    _apply(state,mode,startup=false,agent=false,closable=[]){
        state={...state,windows:state.windows.filter(w=>!this.list('ignore').includes(w.app))};
        this._stopPlacing();
        this.previousOrder=null;
        const plan=this._plan(state);
        const full=mode==='full'&&!startup;
        const extras=full?plan.extras:[];
        const returning=new Set(plan.pairs.map(([,x])=>x.win));
        const holding=this.opt('review')&&(extras.length||[...this.review].some(w=>!returning.has(w)));
        const n=state.count;
        if(!['launch','select'].includes(mode)){
            if(this._holdId)GLib.source_remove(this._holdId);
            this._holdId=null;
            this._desks(n+(holding?1:0));
            this.deskGroups=new Map();
            state.groups?.forEach((group,i)=>this.deskGroups.set(wm().get_workspace_by_index(i),group));
            if(this.dynamic&&!state.legacy)this._holdId=GLib.timeout_add_seconds(0,50,()=>{
                for(let i=0;i<n;i++){
                    const desk=wm().get_workspace_by_index(i);
                    if(desk)Main.wm.keepWorkspaceAlive(desk,65000);
                }
                return GLib.SOURCE_CONTINUE;
            });
            if(this.opt('names')&&!state.legacy)this._setWm('workspace-names',state.names);
            for(const win of this.review)if(!returning.has(win))this._hold(win,n);
        }
        for(const [saved,live] of plan.pairs){
            if(mode==='launch')continue;
            this.review.delete(live.win);
            this.ids.set(live.win,saved.id);
            if(!saved.sticky&&live.win.is_on_all_workspaces())live.win.unstick();
            live.win.change_workspace_by_index(saved.ws,false);
            this._place(live.win,saved);
        }
        for(const x of extras){
            this._hold(x.win,n);
            if(!agent&&closable.includes(x.id)&&this._canClose(x,state))x.win.delete(global.get_current_time());
        }
        if(this.dynamic&&!['launch','select'].includes(mode)&&!state.legacy){
            const target=n+(holding?1:0);
            for(let i=wm().n_workspaces-1;i>=target;i--){
                const desk=wm().get_workspace_by_index(i);
                if(!desk||desk.list_windows().some(w=>!w.is_on_all_workspaces()))break;
                Main.wm.keepWorkspaceAlive(desk,1);
            }
        }
        if(extras.length)notify('Check '+extras.length+' extra window(s) in Review windows.');
        if(!['launch','select'].includes(mode)&&!state.legacy)
            wm().get_workspace_by_index(state.active)?.activate(global.get_current_time());
        if(mode==='layout'||!this.opt('launch'))return;
        this._pending=plan.left.filter(w=>!this.list('ignore').includes(w.app));
        if(!this._pending.length)return;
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
            const mini=this._pending.find(w=>player(w)==='mini');
            this._stopPlacing();
            if(mini){
                notify('Open Spotify Mini Player to restore its placement.');
                this._lateMini=global.display.connect('window-created',(_,win)=>{
                    const listener=this._lateMini;
                    const id=win.connect('notify::mapped',()=>{
                        if(!win.mapped)return;
                        win.disconnect(id);
                        if(listener!==this._lateMini||this._layout!==this._key()||Main.sessionMode.isLocked)return;
                        const live=this._live().find(w=>w.win===win);
                        if(live&&player(live)==='mini'){
                            this._stopPlacing();
                            this.ids.set(win,mini.id);
                            win.change_workspace_by_index(mini.ws,false);
                            this._place(win,mini);
                        }
                    });
                });
            }
            return GLib.SOURCE_REMOVE;
        });

        this.chatQueue=[];
        const launched=new Set();
        for(const w of [...this._pending].sort((a,b)=>Number(player(a)==='mini')-Number(player(b)==='mini')||Number(!!b.link)-Number(!!a.link))){
            try{
                const app=Shell.AppSystem.get_default().lookup_app(w.app);
                if(!app){notify('Missing application: '+w.app);continue;}
                if(w.app==='chatgpt.desktop'&&conversation(w.link)&&this.opt('documents')&&!agent){
                    this.chatQueue.push(w);
                    this._nextChat();
                    launched.add(w.app);
                }else if(w.document&&this.opt('documents')&&!plan.pairs.some(([s])=>s.document===w.document)){
                    const file=Gio.File.new_for_path(w.document);
                    if(!file.query_exists(null)){notify('Assigned document unavailable for '+w.app);continue;}
                    app.get_app_info().launch([file],global.create_app_launch_context(0,w.ws));
                }else if(plan.apps.includes(w.app)&&!launched.has(w.app)){
                    app.launch(0,w.ws,Shell.AppLaunchGpu.APP_PREF);
                }else if(!plan.apps.includes(w.app))notify('Review unmatched windows for '+w.app);
                launched.add(w.app);
            }catch(e){notify('Could not open '+w.app);}
        }
    }

    _nextChat(){
        if(this.openingChat||!this.chatQueue?.length)return;
        const w=this.chatQueue.shift();
        this.openingChat=w;
        try{
            const app=Shell.AppSystem.get_default().lookup_app('chatgpt.desktop');
            app.get_app_info().launch_uris([conversation(w.link)],global.create_app_launch_context(0,w.ws));
        }catch{
            this.openingChat=null;
            notify('ChatGPT could not open the saved conversation.');
        }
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
        let [x,y,w,h] = saved.rect;
        if(this.opt("proportional")&&old.width&&old.height){
            x=old.x+Math.round((x-old.x)*m.width/old.width); y=old.y+Math.round((y-old.y)*m.height/old.height);
            w=Math.round(w*m.width/old.width); h=Math.round(h*m.height/old.height);
        }
        const width = Math.min(w,m.width), height = Math.min(h,m.height);
        const left = m.x + Math.max(0,Math.min(x-old.x,m.width-width));
        const top = m.y + Math.max(0,Math.min(y-old.y,m.height-height));
        if (!saved.max && !saved.full)
            win.move_resize_frame(false,left,top,width,height);
        if (saved.max && !win.is_maximized()) win.maximize();
        if (saved.full && !win.is_fullscreen()) win.make_fullscreen();
        if(saved.sticky)win.stick();
        else if(win.is_on_all_workspaces())win.unstick();
        if(saved.above)win.make_above();
        else if(win.is_above())win.unmake_above();
        if(saved.min&&win.can_minimize())win.minimize();
        else if(!saved.min&&win.minimized)win.unminimize();
    }
    _stopPlacing() {
        if(this._lateMini)global.display.disconnect(this._lateMini);
        this._lateMini=null;
        if(this._chatIdle)GLib.source_remove(this._chatIdle);
        this._chatIdle=null;
        this.chatQueue=[];
        this.openingChat=null;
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

    _claim(win){
        if(win.get_window_type()!==Meta.WindowType.NORMAL||win.is_skip_taskbar())return null;
        const app=this._tracker.get_window_app(win)?.get_id();
        if(!win.mapped)return null;
        const r=win.get_frame_rect();
        const live={app,ws:win.get_workspace()?.index()??0,screen:this._screens()[win.get_monitor()],
            rect:[r.x,r.y,r.width,r.height],role:win.get_role(),link:conversation(win.title)};
        const options=this._pending.filter(w=>compatible(w,live));
        const hash=this.opt('titles')&&win.title&&GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256,win.title,-1);
        const hits=options.filter(w=>hash&&w.title===hash&&!player(w));
        const saved=options.find(w=>live.link&&w.link===live.link) ??
            options.find(w=>w===this.openingChat) ??
            (hits.length===1?hits[0]:options.sort((a,b)=>distance(a,live)-distance(b,live)||a.ws-b.ws)[0]);
        if(!saved)return null;
        this._pending.splice(this._pending.indexOf(saved),1);
        this.ids.set(win,saved.id);
        if(saved===this.openingChat){
            this.openingChat=null;
            this._chatIdle=GLib.idle_add(0,()=>{
                this._chatIdle=null;
                this._nextChat();
                return GLib.SOURCE_REMOVE;
            });
        }
        win.change_workspace_by_index(saved.ws,false);
        return saved;
    }
}
