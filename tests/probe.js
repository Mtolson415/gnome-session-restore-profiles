import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
const wait=ms=>new Promise(resolve=>GLib.timeout_add(0,ms,()=>{resolve();return 0;}));
async function shot(name){
 await wait(800);
 const stream=Gio.File.new_for_path(GLib.get_user_state_dir()+'/'+name+'.png').create(0,null);
 await new Shell.Screenshot().screenshot(false,stream);
 stream.close(null);
}
export default class Probe extends Extension {
 enable(){Main.layoutManager.connect('startup-complete',()=>this.run().catch(logError));}
 disable(){}
 async run(){
 Main.overview.hide();
 await wait(4500);
 const e=Main.panel.statusArea["session-restore@local"];
 const ext=Main.extensionManager.lookup("session-restore@local").stateObj;
 const save=name=>{
   e.menu.open();
   const field=e.menu._getMenuItems().find(i=>i.get_children().some(c=>c instanceof St.Entry));
   const entry=field.get_children().find(c=>c instanceof St.Entry);
   entry.set_text(name);
   entry.clutter_text.emit('activate');
 };
 ext.settings.set_int('delay',1); ext.settings.set_int('countdown',1);
 ext._desks(4);
 await wait(400);
 const change=async n=>{
    const proc=Gio.Subprocess.new(['python3',GLib.get_current_dir()+'/switch.py',String(n)],0);
    await proc.wait_check_async(null);
    await wait(3600);
    console.log('TEST screens',ext._screens().length,JSON.stringify(ext._snapshot()));
 };
 const win=global.get_window_actors().map(a=>a.meta_window).find(w=>w.get_gtk_application_id()==='org.gnome.TextEditor');
 const calc=global.get_window_actors().map(a=>a.meta_window).find(w=>w.get_gtk_application_id()==='org.gnome.Calculator');
 calc.change_workspace_by_index(3,false); calc.make_above();
 win.move_to_monitor(2);
 await wait(600);
 ext._order([3,0,1,2]);
 await wait(350);
 console.log('ORDER',calc.get_workspace().index(),win.get_workspace().index());
 ext._undoOrder();
 await wait(350);
 console.log('ORDER BACK',calc.get_workspace().index(),win.get_workspace().index());
 save('Development');
 e.menu.open();
 const organize=e.menu._getMenuItems().find(i=>i.label?.text==='Arrange workspaces');
 organize.menu.open();await shot('order');e.menu.close();
 await change(1);
 ext._desks(6);
 calc.change_workspace_by_index(0,false);calc.unmake_above();
 win.move_resize_frame(false,60,200,720,500);
 await wait(600);
 save('Development');
 ext.settings.set_boolean('agents',true);
 const cli=Gio.Subprocess.new([GLib.getenv('TEST_ROOT')+'/tools/session-profiles','list'],0);
 await cli.wait_check_async(null);
 console.log('TEST API',ext.agent.Call('{"action":"list"}'));
 await wait(4500);
 await change(3);
 console.log("DESK",calc.get_workspace().index(),calc.is_above());
 console.log("DOCK",ext.active?.name,win.get_monitor()); e.menu.open(); await shot("docked"); e.menu.close();
 await change(1);
 console.log("SINGLE",calc.get_workspace().index(),calc.is_above());
 console.log("MOBILE",ext.active?.name,win.get_frame_rect().x); e.menu.open(); await shot("mobile"); e.menu.close();
 ext._request(ext.active,'preview');
 await wait(300);
 console.log('PREVIEW',e.menu.isOpen);

 await shot('confirm');ext._cancel();
 ext._request(ext.active,'full',true);
 ext._cancel();
 await wait(1200);
 console.log('CANCEL',!ext.pending&&!ext.timer);
 ext._undo();
 await wait(500);
 console.log('UNDO',ext.db.undo===null);

 const original=ext.parent.layouts[0];
 ext._apply({...original.state,windows:original.state.windows.filter(x=>x.app.includes('Calculator'))},'full');
 console.log('REVIEW',ext.review.size);
 ext._apply(original.state,'layout');
 console.log('RETURN',ext.review.size);
 Gio.Subprocess.new(['gjs','-m',GLib.getenv('TEST_ROOT')+'/tests/pref-test.js'],0);
 await wait(2400);await shot('prefs');console.log('DONE');
 }
}
