// downshot_recon.js - reconnaissance for an Unreal Engine Quest game (Downshot VR), SOLO / offline only.
//
// This does NOT mod anything. It inspects the process so we can learn how to mod it:
//   1. lists native modules and picks the Unreal library,
//   2. says whether that library is stripped (are UE symbols present?),
//   3. finds UObject::ProcessEvent - the single function every Blueprint/native event flows through,
//   4. with LOG_EVENTS=true, logs the UFunction names the game fires while you play, so we can spot
//      the ones behind damage/health, recoil and ammo and target them next.
//
// Run (rooted Quest, frida-server running):
//   frida -U -f com.CMVR.Downshot -l downshot_recon.js      (replace with the real package name)
//   or attach to the running game:  frida -U -n Downshot -l downshot_recon.js
//
// Flip LOG_EVENTS to true after you confirm ProcessEvent was found, then play SOLO and watch the log.

'use strict';

var LOG_EVENTS   = false;   // true = print UFunction names as the game calls them (solo play)
var EVENT_FILTER = "";      // only print event names containing this substring (case-insensitive), "" = all
var MAX_PER_SEC  = 40;      // throttle: at most this many event lines per second

function log(m) { console.log("[recon] " + m); }

// ---- 1. modules -------------------------------------------------------------
function listModules() {
    var mods = Process.enumerateModules();
    log("process has " + mods.length + " modules; largest native libraries:");
    mods.filter(function (m) { return /\.so$/.test(m.name); })
        .sort(function (a, b) { return b.size - a.size; })
        .slice(0, 12)
        .forEach(function (m) {
            log("  " + m.name + "  base=" + m.base + "  size=" + (m.size / 1048576).toFixed(1) + " MB  " + m.path);
        });
}

// best guess at the Unreal library: the game's own lib, or a generic UE one
function findUnrealModule() {
    var mods = Process.enumerateModules();
    var byName = mods.filter(function (m) {
        return /(libUE4|libUnreal|libUE5|libDownshot|libgame|lib.*Game.*)\.so$/i.test(m.name);
    });
    if (byName.length) return byName[0];
    // otherwise the biggest non-system .so is almost always the game
    var sys = /^(libc|libm|libdl|libandroid|libGLES|libvulkan|libEGL|libz|libc\+\+|libunwind|liblog|libbinder|libutils|libOpenSLES|libvrapi|libopenxr)/i;
    var cand = mods.filter(function (m) { return /\.so$/.test(m.name) && !sys.test(m.name); })
                   .sort(function (a, b) { return b.size - a.size; });
    return cand.length ? cand[0] : null;
}

// ---- 2. symbols / stripped? -------------------------------------------------
function inspectSymbols(mod) {
    var exps = [], syms = [];
    try { exps = mod.enumerateExports(); } catch (e) {}
    try { syms = mod.enumerateSymbols(); } catch (e) {}
    log(mod.name + ": " + exps.length + " exports, " + syms.length + " symbols " +
        ((exps.length + syms.length) < 50 ? "(looks STRIPPED - we'll pattern-scan instead)" : "(symbols present - good)"));
    var all = exps.concat(syms);
    var hits = all.filter(function (s) {
        return /ProcessEvent|GUObjectArray|StaticFindObject|FName|GMalloc|ProcessInternal|CallFunction/i.test(s.name);
    });
    hits.slice(0, 25).forEach(function (s) { log("  symbol: " + s.name + " @ " + s.address); });
    return all;
}

// ---- 3. find ProcessEvent ---------------------------------------------------
// If symbols exist we read it straight off; UObject::ProcessEvent is a virtual, so the usual
// trick is: find any UObject instance -> read vtable -> ProcessEvent is at a known-ish vtable index.
// Here we first try symbols; a signature scan is the fallback we'll add once we know the UE version.
function findProcessEvent(mod, all) {
    var sym = all.filter(function (s) { return /ProcessEvent/.test(s.name) && !/Internal/.test(s.name); });
    if (sym.length) {
        log("ProcessEvent (from symbols): " + sym[0].name + " @ " + sym[0].address);
        return sym[0].address;
    }
    log("ProcessEvent not in symbols (stripped). Next step: an SDK dump or a UE-version signature scan.");
    log("  -> tell me the UE version (Downshot's store page / a UEDumper run) and I'll add the scan + offsets.");
    return null;
}

// ---- 4. live UFunction logger ----------------------------------------------
// Reads the UFunction name out of ProcessEvent's args. On arm64 the calling convention is
// (this=x0, UFunction* Function=x1, void* Params=x2). A UObject's FName is at an offset that
// varies by UE version, so we read it defensively and fall back to the raw pointer.
function hookProcessEvent(pe) {
    if (!pe) { log("no ProcessEvent address - skipping the live logger"); return; }
    var budget = MAX_PER_SEC, windowStart = Date.now();
    var seen = {};
    Interceptor.attach(pe, {
        onEnter: function (args) {
            if (!LOG_EVENTS) return;
            var now = Date.now();
            if (now - windowStart >= 1000) { windowStart = now; budget = MAX_PER_SEC; }
            if (budget <= 0) return;
            var fn = args[1];
            var name = readFNameish(fn);
            if (EVENT_FILTER && name.toLowerCase().indexOf(EVENT_FILTER.toLowerCase()) < 0) return;
            if (seen[name]) return;          // first occurrence only, keeps the log readable
            seen[name] = true;
            budget--;
            log("UFunction: " + name + "   (fn=" + fn + ")");
        }
    });
    log("hooked ProcessEvent. Set LOG_EVENTS=true and reload to see UFunction names while you play.");
}

// Try a few common UObject-name layouts; return a best-effort string.
function readFNameish(obj) {
    if (obj.isNull()) return "<null>";
    // Common UE4/5 layout: UObjectBase { void* vtable; int32 ObjectFlags; int32 InternalIndex;
    //   UClass* ClassPrivate; FName NamePrivate; ... }  FName = { int32 ComparisonIndex; int32 Number; }
    // NamePrivate offset is commonly 0x18 (arm64, 8-byte vtable). We just read the index and show it;
    // resolving index -> text needs the FName pool, which we wire up once the version is known.
    try {
        var nameIdx = obj.add(0x18).readU32();
        return "FName#" + nameIdx;
    } catch (e) {
        return obj.toString();
    }
}

// ---- run --------------------------------------------------------------------
function main() {
    log("=== Downshot VR / Unreal recon ===");
    log("Frida " + Frida.version + " on " + Process.arch + " / " + Process.platform);
    listModules();
    var mod = findUnrealModule();
    if (!mod) { log("couldn't identify the Unreal module - paste the module list above and I'll pick it."); return; }
    log("Unreal module guess: " + mod.name + " (" + (mod.size / 1048576).toFixed(1) + " MB)");
    var all = inspectSymbols(mod);
    var pe = findProcessEvent(mod, all);
    hookProcessEvent(pe);
    log("=== recon done. Paste everything above back to me. ===");
}

setTimeout(main, 1500);   // let the game's libraries finish loading
