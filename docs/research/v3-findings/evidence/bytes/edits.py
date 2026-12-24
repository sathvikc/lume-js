import sys,re
root,ids=sys.argv[1],sys.argv[2].split(',')
def sub(f,pairs):
    p=f'{root}/src/{f}'; s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(f,s.count(a),a[:70]); s=s.replace(a,b)
    open(p,'w').write(s)
def lists(f,names,exp=''):
    p=f'{root}/src/{f}'; s=open(p).read()
    for n in names:
        m=re.search(r'const '+n+r' = \[(.*?)\];',s,re.S); w=re.findall(r"'([^']+)'",m[1])
        s=s[:m.start()]+f"const {n} =\n  '"+' '.join(w)+"';"+s[m.end():]
    open(p,'w').write(s)
if 'lists' in ids:
    lists('handlers/ariaNames.js',['ARIA_STRING_ATTRS']); lists('handlers/htmlAttrs.js',['BOOL_ATTRS','STRING_ATTRS','ARIA_BOOL_ATTRS'])
    sub('handlers/ariaAttr.js',[("ARIA_STRING_ATTRS.includes(","ARIA_STRING_ATTRS.split(' ').includes(")])
    sub('handlers/htmlAttrs.js',[(n+'.map(',n+".split(' ').map(") for n in ('...BOOL_ATTRS','...STRING_ATTRS','...ARIA_BOOL_ATTRS','...ARIA_STRING_ATTRS')])
if 'log' in ids:
    p=f'{root}/src/utils/log.js'; s=open(p).read(); i=s.index('export function logWarn')
    open(p,'w').write(s[:i]+'''function log(method, args) {
  if (typeof console !== 'undefined' && typeof console[method] === 'function') {
    console[method](...args);
  }
}

export function logWarn(...args) {
  log('warn', args);
}

export function logError(...args) {
  log('error', args);
}
''')
if 'plugins' in ids:
    p=f'{root}/src/addons/withPlugins.js'; s=open(p).read()
    def r(a,b):
        global s; assert s.count(a)==1,a[:60]; s=s.replace(a,b)
    r('''    try {
      p.onInit?.();
    } catch (e) {
      logError(`[Lume.js] Plugin "${p.name}" error in onInit:`, e);
    }
''',"    callHook(p, 'onInit');\n")
    r('''        try {
          p.onNotify?.(key, value);
        } catch (e) {
          logError(`[Lume.js] Plugin "${p.name}" error in onNotify:`, e);
        }
''',"        callHook(p, 'onNotify', key, value);\n")
    r('''              try {
                p.onSubscribe?.(subKey);
              } catch (e) {
                logError(`[Lume.js] Plugin "${p.name}" error in onSubscribe:`, e);
              }
''',"              callHook(p, 'onSubscribe', subKey);\n")
    r('''      let value = target[key];

      // onGet chain
      for (const p of plugins) {
        try {
          const r = p.onGet?.(key, value);
          if (r !== undefined) value = r;
        } catch (e) {
          logError(`[Lume.js] Plugin "${p.name}" error in onGet:`, e);
        }
      }

      return value;
''',"      return chainHook(plugins, 'onGet', key, target[key]);\n")
    r('''      let newValue = value;

      // onSet chain
      for (const p of plugins) {
        try {
          const r = p.onSet?.(key, newValue, oldValue);
          if (r !== undefined) newValue = r;
        } catch (e) {
          logError(`[Lume.js] Plugin "${p.name}" error in onSet:`, e);
        }
      }
''',"      const newValue = chainHook(plugins, 'onSet', key, value, oldValue);\n")
    s+='''
/** Calls one plugin hook; an error is logged and counts as no result. */
function callHook(plugin, hook, ...args) {
  try {
    return plugin[hook]?.(...args);
  } catch (e) {
    logError(`[Lume.js] Plugin "${plugin.name}" error in ${hook}:`, e);
  }
}

/** Passes value through a hook of every plugin; undefined keeps it. */
function chainHook(plugins, hook, key, value, ...rest) {
  for (const p of plugins) {
    const r = callHook(p, hook, key, value, ...rest);
    if (r !== undefined) value = r;
  }
  return value;
}
'''
    open(p,'w').write(s)
if 'debug' in ids:
    p=f'{root}/src/addons/debug.js'; s=open(p).read()
    a=s.index("    onInit: () => {"); b=s.index("  };\n}\n",a)
    s=s[:a]+'''    onInit: () => {
      if (globalEnabled) say(label, 'initialized', PLAIN);
    },

    onGet: (key, value) => {
      record('gets', 'logGet', false, key, '#4CAF50', () => `GET %c${key}%c = ${formatValue(value)}`);
      return value;
    },

    onSet: (key, newValue, oldValue) => {
      const logged = record('sets', 'logSet', true, key, '#FF9800',
        () => `SET %c${key}%c: ${formatValue(oldValue)} → ${formatValue(newValue)}`);
      // Show stack trace if enabled (helps find where state changes originate)
      if (logged && getOpt('trace', false)) {
        console.trace(`%c[${label}] Stack trace for ${key}`, 'color: #888');
      }
      return newValue;
    },

    onSubscribe: (key) => {
      if (globalEnabled && matchesFilter(key)) {
        say(label, `SUBSCRIBE %c${key}`, 'color: #9C27B0', KEYSTYLE);
      }
    },

    onNotify: (key, value) => {
      record('notifies', 'logNotify', true, key, '#E91E63', () => `NOTIFY %c${key}%c = ${formatValue(value)}`);
    }
'''+s[b:]
    x='''    return val !== undefined ? val : defaultVal;
  };
'''
    assert s.count(x)==1
    s=s.replace(x,x+'''
  // Counts one hook call and logs it when that is switched on. Internal
  // $-keys are skipped. text is a function so values are only formatted
  // when they are printed.
  const record = (type, option, defaultVal, key, color, text) => {
    if (key[0] === '$') return false;
    incrementStat(label, type, key);
    if (!globalEnabled || !getOpt(option, defaultVal) || !matchesFilter(key)) return false;
    say(label, text(), `color: ${color}`, KEYSTYLE, PLAIN);
    return true;
  };
''')
    s=re.sub(r"console\.log\('%c\[lume-debug\]%c ([^']*)', DIM, ",r"say('lume-debug', '\1', ",s)
    s=s.replace("console.log(`%c[lume-debug]%c Filter set: ${pattern}`, DIM, ","say('lume-debug', `Filter set: ${pattern}`, ")
    s=s.replace("// Global debug state",'''function say(label, text, ...styles) {
  console.log(`%c[${label}]%c ${text}`, DIM, ...styles);
}

// Global debug state''',1)
    a=s.index("    for (const [label, data] of stats) {"); b=s.index("    return result;",a)
    s=s[:a]+'''    for (const [label, data] of stats) {
      result[label] = {};
      for (const type of TYPES) result[label][type] = Object.fromEntries(data[type]);
    }

'''+s[b:]
    a=s.index("    stats.set(label, {"); b=s.index("    });",a)+8
    s=s[:a]+"    stats.set(label, Object.fromEntries(TYPES.map(type => [type, new Map()])));\n"+s[b:]
    s=s.replace("const stats = new Map();","const TYPES = ['gets', 'sets', 'notifies'];\nconst stats = new Map();",1)
    a=s.index("      const allKeys = new Set(["); b=s.index("      if (tableData.length > 0)",a)
    s=s[:a]+'''      const allKeys = new Set(TYPES.flatMap(type => Object.keys(data[type])));

      for (const key of allKeys) {
        const row = { key };
        for (const type of TYPES) row[type] = data[type][key] || 0;
        tableData.push(row);
      }

'''+s[b:]
    open(p,'w').write(s)
if 'repeat' in ids:
    sub('addons/repeat.js',[('''    try {
      if (row.cleanup) row.cleanup();
    } catch (err) {
      logError(`[Lume.js] repeat(): cleanup error for key "${k}":`, err);
    }
    try {
      if (typeof remove === 'function') remove(row.item, row.el);
    } catch (err) {
      logError(`[Lume.js] repeat(): remove error for key "${k}":`, err);
    }
''','''    for (const [name, fn] of [['cleanup', () => row.cleanup?.()], ['remove', () => typeof remove === 'function' && remove(row.item, row.el)]]) {
      try {
        fn();
      } catch (err) {
        logError(`[Lume.js] repeat(): ${name} error for key "${k}":`, err);
      }
    }
''')])
if 'terser' in ids:
    p=f'{root}/scripts/terser-options.js'; s=open(p).read(); s=s.replace("passes: 2,","passes: 5,\n    unsafe_arrows: true,\n    pure_getters: true,"); open(p,'w').write(s)
T=f'{root}/scripts/terser-options.js'; B=f'{root}/scripts/build.js'
if 'arrows' in ids:
    s=open(T).read(); s=s.replace("passes: 2,","passes: 5,\n    unsafe_arrows: true,"); open(T,'w').write(s)
if 'props' in ids:
    for f in (B,f'{root}/scripts/build-cdn.js'):
        q=open(f).read(); q=q.replace('    terserOptions,\n    sourcemap: true','    terserOptions: structuredClone(terserOptions),\n    sourcemap: true').replace('...terserOptions,','...structuredClone(terserOptions),'); open(f,'w').write(q)
    s=open(T).read(); s=s.replace("    toplevel: true,\n","    toplevel: true,\n    props: { regex: /^(unsub|gen|bindings|mark|cleanup)$/ },\n"); open(T,'w').write(s)
    s=open(B).read(); s=s.replace("toplevel: false,","toplevel: false, props: { regex: /^(unsub|gen|bindings|mark|cleanup)$/ },"); open(B,'w').write(s)
    s=open(f'{root}/scripts/build-cdn.js').read(); s=s.replace("      mangle: { toplevel: true },\n",""); open(f'{root}/scripts/build-cdn.js','w').write(s)
if 'nomap' in ids:
    s=open(B).read(); i=s.rindex("sourcemap: true"); s=s[:i]+"sourcemap: 'hidden'"+s[i+15:]; open(B,'w').write(s)
if 'wrap' in ids:
    p=f'{root}/src/all.js'; s=open(p).read(); i=s.index("export * from './index.js'")
    s=s[:i]+'''import { state, batch, withReadObserver, bindDom, effect } from './index.js';
import { computed, watch, repeat, defaultFocusPreservation, defaultScrollPreservation, createDebugPlugin, debug, withPlugins, createCleanupGroup, hydrateState, persist, isReactive, bindLive } from './addons/index.js';
import { show, className, classToggle, boolAttr, ariaAttr, stringAttr, on, htmlAttrs, formHandlers, a11yHandlers } from './handlers/index.js';
export default { state, batch, withReadObserver, bindDom, effect, computed, watch, repeat, defaultFocusPreservation, defaultScrollPreservation, createDebugPlugin, debug, withPlugins, createCleanupGroup, hydrateState, persist, isReactive, bindLive, show, className, classToggle, boolAttr, ariaAttr, stringAttr, on, htmlAttrs, formHandlers, a11yHandlers };
'''
    open(p,'w').write(s)
if 'msgs' in ids or 'msgs2' in ids:
    n=0
    import glob
    M=[(" on this storage — ' +\n      'instances will overwrite each other\\'s data. Use a distinct key per store.'",". Use a distinct key per store.'"),
       (' on this storage — ` +\n      \'instances will overwrite each other\\\'s data. Use a distinct key per store.\'','. Use a distinct key per store.`'),
       (" — use create/update instead"," — use create/update"),
       ("no storage available — persistence disabled","no storage available"),
       ("state not serializable — skipping save","state not serializable"),
       ("could not write — storage full or unavailable?","could not write"),
       ("` — starting fresh`","``"),(' — starting fresh',''),
       (" (no $subscribe or subscribe method)",""),
       (" Are subscriptions created in a loop without cleanup?",""),
       ("bound value is not a function — listener detached","value is not a function"),
       ("must contain exactly one root element","needs exactly one root element"),
       ("Likely an infinite loop: an effect or computed is mutating state it depends on.","Likely an effect changes state it depends on.")]
    if 'msgs2' in ids: M=[m for m in M if not any(k in m[0] for k in ('subscribe method','Are subscriptions','listener detached'))]
    for p in glob.glob(f'{root}/src/**/*.js',recursive=True):
        s=o=open(p).read()
        for a,b in M:
            n+=s.count(a); s=s.replace(a,b)
        if s!=o: open(p,'w').write(s)
    print('msgs replaced',n,file=sys.stderr)
