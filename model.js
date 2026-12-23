import {compatible,distance} from './layout.js';
// Pure data operations. Hardware identities stay separate from layout names.
export function destination(parent, previous) {
    return parent?.layouts.find(x => x.name === previous) ??
        parent?.layouts.find(x => x.id === parent.last) ??
        parent?.layouts.find(x => x.id === parent.primary) ?? parent?.layouts[0];
}

export function update(layout, state) {
    if (layout.locked) throw Error('Unlock this layout before updating it.');
    layout.history = [layout.state, ...layout.history].slice(0, 3);
    layout.state = state;
}

export function migrate(old, key, freshId) {
    const db = {version:2, parents:[], sessions:{}, undo:null};
    const keys = new Set([...Object.keys(old.sessions ?? {}), ...Object.keys(old.selected ?? {}), key]);
    for (const k of keys) {
        const state = windows => ({windows:windows.map(w => ({...w,id:freshId()})),
            count:Math.max(1,...windows.map(w=>w.ws+1)),names:[],active:0,legacy:true});
        if (old.sessions?.[k]) db.sessions[k] = state(old.sessions[k]);
        const layouts = (old.items ?? []).filter(x => old.selected?.[k] === x.name ||
            (k === key && !Object.values(old.selected ?? {}).includes(x.name)))
            .map(x=>({id:freshId(),name:x.name,locked:x.locked,history:[],state:state(x.windows)}));
        if (layouts.length) db.parents.push({key,name:'Setup '+(db.parents.length+1),layouts,
            last:layouts.find(x=>x.name===old.selected?.[k])?.id,primary:layouts[0].id});
    }
    return db;
}

// Match exact live identities before falling back to titles or an unambiguous app.
export function match(saved, live) {
    const left=[...saved], extras=[...live], pairs=[];
    for (const test of [(a,b)=>a.id && a.id===b.id,
        (a,b)=>a.link && a.link===b.link,
        (a,b)=>a.role && a.role===b.role,
        (a,b)=>a.title && a.title===b.title && a.app!=='com.spotify.Client.desktop', ()=>true]) {
        for (const a of [...left]) {
            const options=extras.filter(b=>compatible(a,b) && test(a,b));
            if (options.length!==1 || left.filter(c=>compatible(c,options[0]) && test(c,options[0])).length!==1) continue;
            pairs.push([a,options[0]]);
            extras.splice(extras.indexOf(options[0]),1);
            left.splice(left.indexOf(a),1);
        }
    }
    // Same-app clones can have identical titles. Assign nearest frames first.
    const candidates=[];
    for(const a of left)for(const b of extras){
        if(!compatible(a,b))continue;
        const cost=distance(a,b);
        candidates.push({a,b,cost});
    }
    candidates.sort((x,y)=>x.cost-y.cost || x.a.ws-y.a.ws || (x.b.sequence??0)-(y.b.sequence??0));
    for(const {a,b} of candidates){
        if(!left.includes(a)||!extras.includes(b))continue;
        pairs.push([a,b]);
        left.splice(left.indexOf(a),1);
        extras.splice(extras.indexOf(b),1);
    }
    return {pairs,left,extras};
}

export function validate(s) {
    const valid=n=>Number.isInteger(n)&&n>=0&&n<256;
    if (!s || !valid(s.count) || !s.count || !valid(s.active) || s.active>=s.count ||
        !Array.isArray(s.names) || s.names.length>256 || s.names.some(n=>typeof n!=='string'||n.length>256) ||
        !Array.isArray(s.windows) || s.windows.length>500) throw Error('Invalid workspace data');
    for (const w of s.windows) {
        if (!w || typeof w.app!=='string' || !/^[A-Za-z0-9._+-]+\.desktop$/.test(w.app) ||
            !valid(w.ws) || w.ws>=s.count || !Array.isArray(w.rect) || w.rect.length!==4 ||
            !w.rect.every(n=>Number.isInteger(n)&&Math.abs(n)<100000) || w.rect[2]<=0 || w.rect[3]<=0 ||
            (w.screen && ![w.screen.x,w.screen.y].every(Number.isFinite))) throw Error('Invalid window data');
    }
    return s;
}
