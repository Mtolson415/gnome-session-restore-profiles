import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import {fill} from '../preferences.js';
const app=new Adw.Application({application_id:'org.example.LayoutTest'});
app.connect('activate',()=>{
 const w=new Adw.PreferencesWindow({application:app,title:'Session Restore Profiles'});
 const s=new Gio.Settings({schema_id:'org.gnome.shell.extensions.session-restore-profiles'});
 fill(w,s);w.present();console.log('PREF READY');
});
app.run([]);
