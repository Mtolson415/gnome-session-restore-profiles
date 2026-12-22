import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {migrate} from './model.js';
export const uuid=()=>GLib.uuid_string_random();
export const path=GLib.get_user_state_dir()+'/session-restore-v2.json';
export function read(file) {
    return JSON.parse(new TextDecoder().decode(GLib.file_get_contents(file)[1]));
}
export function write(file,data,etag=null) {
    return Gio.File.new_for_path(file).replace_contents(new TextEncoder().encode(JSON.stringify(data)),
        etag,false,Gio.FileCreateFlags.PRIVATE|Gio.FileCreateFlags.REPLACE_DESTINATION,null)[1];
}
export function openStore(key,settings) {
    const dir=GLib.get_user_state_dir();
    GLib.mkdir_with_parents(dir,0o700);
    if (!GLib.file_test(path,GLib.FileTest.EXISTS)) {
        const prev=dir+'/session-restore-profiles.json', first=dir+'/session-restore.json';
        const old=GLib.file_test(prev,GLib.FileTest.EXISTS)?read(prev):
            {sessions:{[key]:GLib.file_test(first,GLib.FileTest.EXISTS)?read(first):[]}};
        if (old.auto===false) settings.set_boolean('auto',false);
        write(path,migrate(old,key,uuid));
    }
    return reload();
}
export function reload() {
    const [,bytes,etag]=Gio.File.new_for_path(path).load_contents(null);
    const db=JSON.parse(new TextDecoder().decode(bytes));
    if(db.version!==2 || !Array.isArray(db.parents)) throw Error('Unsupported session file');
    return {db,etag};
}
