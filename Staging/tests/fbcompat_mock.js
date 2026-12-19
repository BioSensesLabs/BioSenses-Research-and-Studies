(function(){
  const tree = window.__sopdb = window.__sopdb || {};
  const parts = p => String(p||'').split('/').filter(Boolean);
  const clone = v => v===undefined?null:JSON.parse(JSON.stringify(v));
  function getP(p){ let n=tree; for(const k of parts(p)){ if(n==null||typeof n!=='object') return null; n=n[k]; } return n===undefined?null:n; }
  function setP(p,v){ const ks=parts(p); if(!ks.length){ Object.keys(tree).forEach(k=>delete tree[k]); Object.assign(tree, clone(v)||{}); return; } let n=tree; ks.slice(0,-1).forEach(k=>{ if(!n[k]||typeof n[k]!=='object') n[k]={}; n=n[k]; }); if(v===null||v===undefined) delete n[ks.at(-1)]; else n[ks.at(-1)]=clone(v); }
  const denied = () => (window.__denyRoot||[]);
  function snap(p){ const v=clone(getP(p)); return { val:()=>v, exists:()=>v!==null, key: parts(p).at(-1)||null }; }
  function ref(p){ p=parts(p).join('/'); return {
    once(){ if(p==='' && window.__denyRootRead) return Promise.reject(new Error('permission_denied')); if(denied().includes(p)) return Promise.reject(new Error('permission_denied')); return Promise.resolve(snap(p)); },
    on(ev,cb){ setTimeout(()=>cb(snap(p)),0); return cb; }, off(){},
    set(v){ window.__writes=(window.__writes||[]); window.__writes.push(['set',p]); if((window.__denyWrite||[]).includes(p.split('/')[0])) return Promise.reject(new Error('PERMISSION_DENIED')); setP(p,v); return Promise.resolve(); },
    update(o){ window.__writes=(window.__writes||[]); window.__writes.push(['update',p,Object.keys(o).length]); Object.keys(o).forEach(k=>setP((p?p+'/':'')+k,o[k])); return Promise.resolve(); },
    remove(){ setP(p,null); return Promise.resolve(); },
    push(v){ const k='p'+Date.now()+Math.random().toString(36).slice(2,5); const r=ref(p+'/'+k); if(v!==undefined) r.set(v); r.key=k; return r; },
    child(c){ return ref(p+'/'+c); }, orderByChild(){return this;}, limitToLast(){return this;}, equalTo(){return this;}
  };}
  const auth = { setPersistence:()=>Promise.resolve(), onAuthStateChanged:(cb)=>{ setTimeout(()=>cb(null),0); return ()=>{}; }, signOut:()=>Promise.resolve(), currentUser:null, signInWithEmailAndPassword:()=>Promise.reject(new Error('mock')) };
  const authFn = () => auth; authFn.Auth = { Persistence: { NONE:'none', SESSION:'session' } };
  window.firebase = { apps: [], initializeApp(){ this.apps.push({}); return {}; }, database: () => ({ ref }), auth: authFn, app: () => ({}) };
})();
