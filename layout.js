// Screen labels follow physical left-to-right order. They never serve as IDs.
export function labels(state, screens) {
    const order = [...screens].sort((a,b) => a.x-b.x || a.y-b.y);
    const codes = state.windows.map(w => {
        const i = order.findIndex(s => s.id === w.screen?.id);
        return 'W'+(w.ws+1)+'S'+(i < 0 ? '?' : i+1);
    });
    return codes.map((code,i) => {
        const same = codes.map((c,j) => c===code && state.windows[j].app===state.windows[i].app ? j : -1)
            .filter(j => j>=0);
        return code+(same.length>1 ? 'I'+(same.indexOf(i)+1) : '');
    });
}

export function conversation(value) {
    if (typeof value !== 'string') return null;
    const m = value.trim().match(/^https:\/\/chatgpt\.com\/(?:g\/[a-zA-Z0-9_-]+\/)?c\/([a-zA-Z0-9_-]{8,128})\/?$/);
    return m ? 'https://chatgpt.com/c/'+m[1] : null;
}

export function player(w) {
    if (w.app!=='com.spotify.Client.desktop') return null;
    if (/mini[-_ ]?player/i.test(w.role??'')) return 'mini';
    const [, ,width,height]=w.rect;
    return Math.min(width,height)<=420 && Math.max(width,height)<=760 ? 'mini' : 'main';
}

export function compatible(a,b) {
    return a.app===b.app && player(a)===player(b) &&
        (!a.link || !b.link || a.link===b.link);
}

export function distance(a,b) {
    const delta = a.rect.map((x,i)=>Math.abs(x-b.rect[i]));
    return (a.screen?.id===b.screen?.id?0:1200) + Math.abs(a.ws-b.ws)*280 +
        delta[0]+delta[1]+2*(delta[2]+delta[3]);
}

export function reorder(state, order) {
    if (order.length!==state.count || new Set(order).size!==state.count ||
        order.some(i=>!Number.isInteger(i)||i<0||i>=state.count)) throw Error('Invalid desk order');
    return {...state,names:order.map(i=>state.names[i]??''),active:order.indexOf(state.active),
        groups:order.map(i=>state.groups?.[i]??''),
        windows:state.windows.map(w=>({...w,ws:order.indexOf(w.ws)}))};
}

export function moveOrder(state, from, to, mode='move') {
    const indices=Array.from({length:state.count},(_,i)=>i);
    if(!indices.includes(from)||!indices.includes(to))throw Error('Workspace no longer available');
    if(mode==='swap'){
        [indices[from],indices[to]]=[to,from];
        return indices;
    }
    const group=mode==='group' && state.groups?.[from];
    const block=indices.filter(i=>group?state.groups[i]===group:i===from);
    const rest=indices.filter(i=>!block.includes(i));
    rest.splice(to,0,...block);
    return rest;
}

export function insertDesk(state,at,source,uuid) {
    if(state.count>=36)throw Error('Workspace limit reached');
    const names=Array.from({length:state.count},(_,i)=>state.names[i]??'');
    const groups=Array.from({length:state.count},(_,i)=>state.groups?.[i]??'');
    names.splice(at,0,source?.name??'');
    groups.splice(at,0,source?.group??'');
    const windows=state.windows.map(w=>({...w,ws:w.ws>=at?w.ws+1:w.ws}));
    for(const w of source?.windows??[])windows.push({...w,id:uuid(),ws:at});
    return {...state,windows,names,groups,count:state.count+1,active:state.active>=at?state.active+1:state.active};
}
