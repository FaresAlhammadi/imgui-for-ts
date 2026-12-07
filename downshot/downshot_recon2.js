// downshot_recon2.js - pass 2: pull the Unreal Engine version + the global anchors out of libUnreal.so.
// Still recon only, no game changes. SOLO / offline.
//
//   frida -U -n DownshotVR -l downshot_recon2.js     (attach to the already-running game)
//   or:  frida -U -f com.CMVR.DownshotVR -l downshot_recon2.js
//
// Paste the whole [recon2] block back.

'use strict';
function log(m) { console.log("[recon2] " + m); }

function getModule() {
    var m = Process.findModuleByName("libUnreal.so");
    if (m) return m;
    var mods = Process.enumerateModules().filter(function (x) { return /libUnreal|libUE4|libUE5/i.test(x.name); });
    return mods.length ? mods[0] : null;
}

// collect the module's readable ranges so we can scan rodata for strings
function readableRanges(mod) {
    var out = [];
    try {
        mod.enumerateRanges('r--').forEach(function (r) { out.push(r); });
        mod.enumerateRanges('r-x').forEach(function (r) { out.push(r); });
    } catch (e) {
        out.push({ base: mod.base, size: mod.size });
    }
    return out;
}

function scanAscii(ranges, text, maxHits, ctxBefore, ctxAfter) {
    var pattern = "";
    for (var i = 0; i < text.length; i++) {
        var h = text.charCodeAt(i).toString(16);
        pattern += (h.length < 2 ? "0" + h : h) + " ";
    }
    pattern = pattern.trim();
    var hits = [];
    for (var r = 0; r < ranges.length && hits.length < maxHits; r++) {
        try {
            var found = Memory.scanSync(ranges[r].base, ranges[r].size, pattern);
            for (var k = 0; k < found.length && hits.length < maxHits; k++) {
                var at = found[k].address.sub(ctxBefore || 0);
                var s = "";
                try { s = at.readCString((ctxBefore || 0) + text.length + (ctxAfter || 0)); } catch (e) {}
                if (!s) { try { s = found[k].address.readCString(64); } catch (e) {} }
                hits.push({ at: found[k].address, text: (s || "").replace(/[^\x20-\x7e]/g, ".") });
            }
        } catch (e) {}
    }
    return hits;
}

function findVersion(ranges) {
    log("--- engine version ---");
    var found = false;
    ["++UE4+Release-", "++UE5+Release-", "++UE4+", "++UE5+", "Unreal Engine 4", "Unreal Engine 5"].forEach(function (tag) {
        var hits = scanAscii(ranges, tag, 3, 0, 48);
        hits.forEach(function (h) { found = true; log("  " + h.at + "  " + h.text); });
    });
    // bare "4.27" / "5.1" style build strings near "Release"
    ["-Release", "BUILD_VERSION", "BuildVersion"].forEach(function (tag) {
        var hits = scanAscii(ranges, tag, 2, 24, 24);
        hits.forEach(function (h) { log("  (ctx) " + h.at + "  " + h.text); });
    });
    if (!found) log("  no ++UE version string found in rodata - I'll identify the version another way from the symbols below.");
}

function dumpInterestingSymbols(mod) {
    log("--- exports (" + "all) + notable symbols ---");
    var exps = [];
    try { exps = mod.enumerateExports(); } catch (e) {}
    exps.forEach(function (s) { log("  export: " + s.name + " @ " + s.address); });

    var syms = [];
    try { syms = mod.enumerateSymbols(); } catch (e) {}
    var re = /GUObjectArray|GObjects|NamePoolData|GNameBlocksDebug|NamePool|FName|GMalloc|GEngine|GWorld|ProcessEvent|ProcessInternal|StaticFindObject|StaticConstructObject|StaticClass|GNativeAndroidApp|InitGame|GetWorld/i;
    var hits = syms.filter(function (s) { return re.test(s.name); });
    log("--- " + hits.length + " notable symbols (of " + syms.length + ") ---");
    hits.slice(0, 60).forEach(function (s) { log("  sym: " + s.name + " @ " + s.address + "  (off=" + s.address.sub(mod.base) + ")"); });
    if (!hits.length && syms.length) {
        log("  none matched; here is a sample of what IS named so I can recognise the build:");
        syms.slice(0, 40).forEach(function (s) { log("    " + s.name); });
    }
}

function main() {
    log("=== Downshot VR / Unreal recon pass 2 ===");
    var mod = getModule();
    if (!mod) { log("libUnreal.so not found - is the game running?"); return; }
    log("libUnreal.so base=" + mod.base + " size=" + (mod.size / 1048576).toFixed(1) + " MB");
    var ranges = readableRanges(mod);
    log("scanning " + ranges.length + " readable ranges for the version string...");
    findVersion(ranges);
    dumpInterestingSymbols(mod);
    log("=== done. Paste everything above. ===");
}

setTimeout(main, 800);
