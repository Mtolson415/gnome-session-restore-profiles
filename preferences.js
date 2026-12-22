import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {reload,read,path,write,uuid} from './store.js';
import {options,bindings} from './options.js';
import {update,validate} from './model.js';

function preview(state){
    const area=new Gtk.DrawingArea({height_request:120,hexpand:true});
    area.set_draw_func((_,c,width,height)=>{
        const monitors=[...new Map(state.windows.map(w=>[w.screen?.id,w.screen])).values()].filter(Boolean);
        const rows=Math.min(6,state.count);
        monitors.forEach((m,i)=>{
            const dx=width/monitors.length,dy=height/rows;
            const scale=Math.min((dx-8)/m.width,(dy-4)/m.height);
            for(let row=0;row<rows;row++){
                const x=dx*i+(dx-m.width*scale)/2,y=row*dy+2;
                c.setSourceRGBA(0.4,0.5,0.6,0.3);
                c.rectangle(x,y,m.width*scale,m.height*scale);c.fill();
                for(const w of state.windows.filter(a=>a.screen?.id===m.id&&(a.ws===row||a.sticky))){
                    const [left,top,rw,rh]=w.rect;
                    c.setSourceRGBA(0.12,0.49,0.89,0.8);
                    c.rectangle(x+(left-m.x)*scale,y+(top-m.y)*scale,rw*scale,rh*scale);c.fill();
                }
            }
        });
    });
    return area;
}

export function fill(window,settings){
    window.set_default_size(720,740);
    const toast=title=>window.add_toast(new Adw.Toast({title}));
    const page=(title,icon_name)=>{
        const p=new Adw.PreferencesPage({title,icon_name});window.add(p);return p;
    };
    const group=(p,title,description='')=>{
        const g=new Adw.PreferencesGroup({title,description});p.add(g);return g;
    };
    const action=(g,title,fn,subtitle='')=>{
        const r=new Adw.ActionRow({title,subtitle,activatable:true,use_markup:false});
        r.add_suffix(new Gtk.Image({icon_name:'go-next-symbolic'}));
        r.connect('activated',()=>{try{fn();}catch(e){toast(e.message);}});
        g.add(r);return r;
    };
    const entry=(g,title,text,fn)=>{
        const r=new Adw.EntryRow({title,text,show_apply_button:true});
        r.connect('apply',()=>{try{fn(r.text.trim());}catch(e){toast(e.message);}});
        g.add(r);
    };
    const confirm=(label,fn)=>{
        const d=new Adw.AlertDialog({heading:label,body:'This cannot be undone.'});
        d.add_response('cancel','Cancel');d.add_response('yes','Delete');
        d.set_response_appearance('yes',Adw.ResponseAppearance.DESTRUCTIVE);
        d.connect('response',(_,v)=>{if(v==='yes')fn();});
        d.present(window);
    };
    const layouts=page('Layouts','view-grid-symbolic');
    const setup=page('Switching','view-refresh-symbolic');
    const rules=page('Apps','application-x-executable-symbolic');
    const advanced=page('Controls','preferences-system-symbolic');
    const groups=[];
    function render(){
        for(const g of groups)layouts.remove(g);
        groups.length=0;
        const {db}=reload();
        const edit=fn=>{
            try{
                const fresh=reload();
                if(JSON.stringify(fresh.db.parents)!==JSON.stringify(db.parents))throw Error('Layouts changed. Try again.');
                fn();
                fresh.db.parents=db.parents;
                write(path,fresh.db,fresh.etag);
                toast('Saved');
            }catch(e){toast(e.message);}
            render();
        };
        if(!db.parents.length)groups.push(group(layouts,'Save your first layout','Arrange the windows, open the grid menu in the top bar and enter a layout name.'));
        for(const p of db.parents){
            const g=group(layouts,p.name,JSON.parse(p.key).length+' connected · '+p.layouts.length+(p.layouts.length===1?' layout':' layouts'));
            groups.push(g);
            entry(g,'Display setup name',p.name,v=>edit(()=>{if(v)p.name=v.slice(0,48);}));
            entry(g,'Shared apps in this setup',p.shared?.join(', ')??'',v=>edit(()=>p.shared=v.split(/[,\s]+/).filter(Boolean)));
            for(const l of p.layouts){
                const row=new Adw.ExpanderRow({title:l.name,use_markup:false,subtitle:
                    l.state.count+' workspaces · '+l.state.windows.length+' windows'+(p.primary===l.id?' · Default':'')+(l.locked?' · Locked':'')});
                g.add(row);
                const box={add:r=>row.add_row(r)};
                row.add_row(preview(l.state));
                entry(box,'Layout name',l.name,v=>edit(()=>{
                    if(!v||p.layouts.some(x=>x!==l&&x.name===v))throw Error('Choose a unique name.');
                    l.name=v.slice(0,48);
                }));
                action(box,'Use as default',()=>edit(()=>p.primary=l.id));
                for(const target of db.parents)action(box,'Duplicate in '+target.name,()=>edit(()=>{
                    let name=l.name;
                    while(target.layouts.some(x=>x.name===name))name+=' copy';
                    target.layouts.push({...l,name,id:uuid(),history:[],state:JSON.parse(JSON.stringify(l.state))});
                }));
                l.history.forEach((h,i)=>action(box,'Restore revision '+(i+1),()=>edit(()=>update(l,h)),h.windows.length+' windows · unlock first'));
                for(const w of l.state.windows){
                    entry(box,w.app+' · desk '+(w.ws+1)+' · document path',w.document??'',v=>edit(()=>{
                        if(v&&(!GLib.path_is_absolute(v)||!GLib.file_test(v,GLib.FileTest.IS_REGULAR)))throw Error('Choose an existing local file.');
                        const next=JSON.parse(JSON.stringify(l.state));
                        next.windows.find(a=>a.id===w.id).document=v;
                        update(l,next);
                    }));
                }
                action(box,'Export without paths or display IDs',()=>{
                    const dialog=new Gtk.FileDialog({initial_name:'layout.json'});
                    dialog.save(window,null,(d,res)=>{
                        try{
                            const file=d.save_finish(res).get_path();
                            const data=JSON.parse(JSON.stringify(l.state));
                            for(const w of data.windows){
                                delete w.document;delete w.title;delete w.id;
                                if(w.screen)w.screen.id='external';
                            }
                            write(file,data);toast('Exported');
                        }catch(e){if(!e.matches?.(Gtk.DialogError,Gtk.DialogError.DISMISSED))toast(e.message);}
                    });
                });
                action(box,'Delete layout',()=>confirm('Delete '+l.name+'?',()=>edit(()=>{
                    p.layouts=p.layouts.filter(a=>a!==l);
                    if(p.last===l.id)p.last=null;
                    if(p.primary===l.id)p.primary=p.layouts[0]?.id;
                })));
            }
            action(g,'Import layout',()=>{
                new Gtk.FileDialog().open(window,null,(d,res)=>{
                    try{
                        const file=d.open_finish(res);
                        if(file.query_info('standard::size',0,null).get_size()>2000000)throw Error('File too large');
                        const s=validate(read(file.get_path()));
                        const screens=JSON.parse(p.key);
                        const state={count:s.count,names:s.names,active:s.active,windows:s.windows.map(w=>({
                            id:uuid(),app:w.app,ws:w.ws,rect:w.rect,screen:screens.find(x=>x.primary),
                            above:!!w.above,sticky:!!w.sticky,full:!!w.full,max:!!w.max,min:!!w.min}))};
                        edit(()=>p.layouts.push({id:uuid(),locked:true,name:'Imported '+uuid().slice(0,6),history:[],state}));
                    }catch(e){toast(e.message);}
                });
            },'Imports are inactive until selected. Review apps before loading.');
            action(g,'Delete display setup',()=>confirm('Delete '+p.name+' and all its layouts?',()=>edit(()=>db.parents=db.parents.filter(a=>a!==p))));
        }
    }
    render();
    const switching=group(setup,'Display changes','A new connection restarts the delay. Cancel stops a pending switch.');
    const behavior=group(rules,'Window handling','Only trust apps you know can close safely. Unknown save status cannot be verified.');
    const controls=group(advanced,'Local controls','Agent access allows same-session clients to list layouts, preview counts and request a switch. You must approve the switch.');
    for(const [k,[title]] of Object.entries(options)){
        const row=new Adw.SwitchRow({title});
        settings.bind(k,row,'active',0);
        (['agents','shortcuts'].includes(k)?controls:['review','close','launch','documents','titles'].includes(k)?behavior:switching).add(row);
    }
    for(const [k,title] of [['delay','Wait for displays (seconds)'],['countdown','Countdown (seconds)']]){
        const row=Adw.SpinRow.new_with_range(0,120,1);
        row.title=title;row.value=settings.get_int(k);
        row.connect('notify::value',()=>settings.set_int(k,row.value));
        switching.add(row);
    }
    const modes=['full','layout','launch','preview'];
    const combo=new Adw.ComboRow({title:'Default restore mode',model:Gtk.StringList.new(['Full','Layout only','Launch only','Preview first']),selected:modes.indexOf(settings.get_string('mode'))});
    combo.connect('notify::selected',()=>settings.set_string('mode',modes[combo.selected]));
    switching.add(combo);
    const policies=group(rules,'Application lists','Use comma-separated desktop IDs, such as org.gnome.Calculator.desktop. Exclusions take priority.');
    for(const [k,title] of [['ignore','Exclude entirely'],['global-apps','Keep across all layouts'],['trusted','Trusted for normal close requests']])
        entry(policies,title,settings.get_string(k),v=>settings.set_string(k,v));
    const keys=group(advanced,'Optional shortcuts','Enter a GTK accelerator such as &lt;Control&gt;&lt;Alt&gt;p. Clear a field to disable it. Local shortcuts inside other apps cannot always be detected.');
    for(const [key,title] of Object.entries(bindings)){
        const active=new Adw.SwitchRow({title});
        settings.bind(key+'-enabled',active,'active',0);
        keys.add(active);
        entry(keys,'Key combination',settings.get_strv(key)[0]??'',value=>{
            if(!value){settings.reset(key);return;}
            const [ok,k,m]=Gtk.accelerator_parse(value);
            if(!ok||!m||!Gtk.accelerator_valid(k,m))throw Error('Use a key with a modifier.');
            const name=Gtk.accelerator_name(k,m);
            for(const schema of ['org.gnome.desktop.wm.keybindings','org.gnome.shell.keybindings','org.gnome.mutter.keybindings','org.gnome.settings-daemon.plugins.media-keys',null]){
                if(schema&&!Gio.SettingsSchemaSource.get_default().lookup(schema,true))continue;
                const source=schema?new Gio.Settings({schema_id:schema}):settings;
                for(const id of source.settings_schema.list_keys()){
                    const v=source.get_value(id);
                    if((!schema&&id===key)||v.get_type_string()!=='as')continue;
                    for(const accelerator of v.deepUnpack()){
                        const [valid,code,mask]=Gtk.accelerator_parse(accelerator);
                        if(valid&&code===k&&mask===m)throw Error('Already used by '+id);
                    }
                }
            }
            settings.set_strv(key,[name]);toast('Shortcut saved');
        });
    }
    action(controls,'Reset preferences',()=>{
        for(const k of settings.settings_schema.list_keys())settings.reset(k);
        toast('Defaults restored. Reopen preferences to refresh fields.');
    });
}
