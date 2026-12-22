import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const xml='<node><interface name="org.gnome.Shell.SessionProfiles"><method name="Call"><arg type="s" direction="in"/><arg type="s" direction="out"/></method></interface></node>';
export class Agent {
    constructor(extension){
        this.ext=extension;
        this.bus=Gio.DBusExportedObject.wrapJSObject(xml,this);
        this.bus.export(Gio.DBus.session,'/org/gnome/Shell/SessionProfiles');
    }
    destroy(){this.bus.unexport();if(this.ext.pending?.agent)this.ext._cancel();}
    Call(input){
        try{
            const e=this.ext;
            if(Main.sessionMode.isLocked||e._changeId||e._layout!==e._key()||input.length>512)
                throw Error('Unavailable');
            const {action,id}=JSON.parse(input);
            e._reload();
            const layouts=e.parent?.layouts??[];
            if(action==='list')return JSON.stringify(layouts.map(x=>({id:x.id,name:x.name,active:x===e.active})));
            const l=layouts.find(x=>x.id===id);
            if(!l)throw Error('Unknown layout');
            if(action==='preview'){
                const p=e._plan(l.state);
                return JSON.stringify({move:p.pairs.length,launch:p.apps.length,review:p.extras.length,desks:l.state.count});
            }
            if(action==='request'&&!e.pending){
                e._request(l,'full',false,null,true);
                return JSON.stringify({confirmationRequired:true});
            }
        }catch{ return '{"error":"Unavailable or invalid request"}'; }
        return '{"error":"Unsupported or busy"}';
    }
}
