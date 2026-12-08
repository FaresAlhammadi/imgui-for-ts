/*
 * fridaimgui_ncs.ts - the imgui menu + an "NCS MODS" tab for NightclubSimulater.
 *
 *   frida -U -l frida-il2cpp-bridge.js -l fridaimgui_ncs.ts "NightclubSimulater"
 *
 * Same library as fridaimgui.ts (keep the two in step). NCS MODS moves YOUR player only:
 * walk speed, jump power, low gravity, noclip, and Fly (your fly.js, built in - it only loads the
 * first time you switch Fly on).
 */
declare const Il2Cpp: any;

declare const console: any;

const MENU_TITLE     = "astraeus's great imgui";
const DISCORD_URL    = "https://discord.gg/UxUGNmTKJG";
const MENU_VERSION   = "v1.0";
const MENU_HOLD_X    = true;
const SHOW_LASER     = true;
const THEME          = "Skire";
const ROW_LAYOUT     = false;
const SIDEBAR_TABS   = false;
const SIDEBAR_WIDTH  = 150;
const WINDOW_WIDTH   = 1118;
const WINDOW_PATTERN = true;
const SPIRAL_SPIN    = 30;
const SPIRAL_CENTER  = 0;
const HUD_ENABLED    = true;
const HUD_OFFSET     = [0.30, 0.16, 1.0];
const HUD_FONT       = 22;
const UI_SCALE       = 0.00042;
const MENU_SIZE      = 74;        // % of UI_SCALE (Settings > Menu Size %)
const WRIST_MENU     = true;
const WRIST_OFFSET   = [0.12, 0.04, 0.02];
const ROUNDING       = 6;
const PAGE_HEIGHT    = 560;
const ALWAYS_ON_TOP  = true;
const STABILIZE      = true;
const SCROLL_SPEED   = 900;
const UI_IDLE_RATE   = 3;
const UI_STILL_RATE  = 12;
const SHAPES         = "mesh";
const SPAWN_DISTANCE = 0.45;
const RAY_PITCH_DEG  = 0;
const TRIG_THRESH    = 0.55;
const CLASSIC_TITLE  = true;
const MENU_KEYBOARD  = true;
const PIXEL_FONT     = true;
const TAB_ROUNDING   = 9;
const TITLE_FPS      = true;      // FPS line under the title
const TITLE_DISCORD  = false;     // Discord button in the title bar
const MENU_BAR       = false;     // Menu / Tools bar under the title
const FONT_PREFERENCE = ["RobotoMono-Medium", "RobotoMono-Regular", "CourierPrime", "LiberationMono", "consola", "LiberationSans", "Roboto-Regular"];

const EXTRA_FRAME_HOOKS = ["HurricaneVR.Framework.Core.Player.HVRPlayerController",
	"UnityEngine.XR.Interaction.Toolkit.ActionBasedController", "UnityEngine.XR.Interaction.Toolkit.XRController",
	"UnityEngine.SpatialTracking.TrackedPoseDriver", "UnityEngine.InputSystem.XR.TrackedPoseDriver", "Valve.VR.SteamVR_Behaviour_Pose",
	"UnityEngine.EventSystems.EventSystem"];
const POINTER_MODE   = "auto";
const OPEN_GESTURE   = true;
const POKE_REACH     = 0.07;

const CONTROLLER_COMPONENTS = [
	"UnityEngine.SpatialTracking.TrackedPoseDriver", "UnityEngine.InputSystem.XR.TrackedPoseDriver",
	"UnityEngine.XR.Interaction.Toolkit.ActionBasedController", "UnityEngine.XR.Interaction.Toolkit.XRController",
	"HurricaneVR.Framework.Core.Grabbers.HVRHandGrabber", "Valve.VR.SteamVR_Behaviour_Pose", "Autohand.Hand", "OVRGrabber",
];

const PLAYER_CLASS_CANDIDATES = ["Player", "GorillaLocomotion.Player"];
const PLAYER_HOOK_METHODS     = ["LateUpdate", "Update"];
const HAND_MEMBERS: [string, string][] = [
	["get_leftHandAnchor", "get_rightHandAnchor"],
	["leftControllerTransform", "rightControllerTransform"],
	["leftHandFollower", "rightHandFollower"],
	["leftHandTransform", "rightHandTransform"],
	["get_LeftHand", "get_RightHand"],
];

// Built-in NCS script: your fly.js, embedded verbatim. Loaded the first time you switch Fly on.
const BUILTIN_FLY_SRC = "// fly.js v7 \u2014 free fly for NightclubSimulater\n// frida -U -l frida-il2cpp-bridge.js -l fly.js \"NightclubSimulater\"\n//\n// v6 bug: NCSPlayerOwnModel's transform sits at world origin \u2014 it is a manager,\n// not the body. Reading position from it gave (0,0,0), so the target locked to\n// the origin and SetPositionAndRotation teleported the player there. v7 resolves\n// the actual moving transform and REFUSES to write until it looks sane.\n//\n// Run in this order:\n//   Mods.where()            print every candidate transform + position\n//   Mods.sticks(true)       live stick values \u2014 wiggle to confirm input reads\n//   Mods.fly(true)\n//   Mods.panic()            undo everything if it goes wrong\n\nvar C = {}, classCache = {}, booted = false, hooked = false;\nvar own = null, frames = 0, errSeen = {}, pending = [];\nvar flyOn = false, speed = 8.0, dbg = false, stickDbg = false, mode = \"api\";\nvar body = null, target = null, lastWrote = null, saved = {};\nvar fights = 0, samples = 0, driftSum = 0, dvx = 0, dvy = 0, dvz = 0, lastReport = 0;\nvar probeState = null;\nvar deadzone = 0.15, resyncTol = 0.5, holdTol = 0.05;\nvar heldRot = null, rotMode = \"upright\";\nvar useSetMove = false, syncNet = true, netTr = null, netOff = null, teleportTol = 3.0;\nvar netNested = false, manualOff = false, lastAuto = -999;\nvar noclip = true, flatMove = true, ccSaved = null;\n\nfunction err(w, e) {\n  var k = w + \"|\" + e;\n  if (errSeen[k]) return;\n  errSeen[k] = 1;\n  console.log(\"[fly][ERR] \" + w + \": \" + e);\n}\nfunction queue(fn) { pending.push(fn); }\n\nfunction findClass(name, ns) {\n  var key = (ns || \"*\") + \"::\" + name;\n  if (classCache[key] !== undefined) return classCache[key];\n  var asms = Il2Cpp.domain.assemblies;\n  for (var i = 0; i < asms.length; i++) {\n    var cs; try { cs = asms[i].image.classes; } catch (e) { continue; }\n    for (var j = 0; j < cs.length; j++) {\n      if (cs[j].name !== name) continue;\n      if (ns !== undefined && cs[j].namespace !== ns) continue;\n      classCache[key] = cs[j]; return cs[j];\n    }\n  }\n  classCache[key] = null; return null;\n}\n\nfunction init() {\n  if (booted) return;\n  C.Vector3   = findClass(\"Vector3\", \"UnityEngine\");\n  C.Quaternion = findClass(\"Quaternion\", \"UnityEngine\");\n  C.Time      = findClass(\"Time\", \"UnityEngine\");\n  C.Camera    = findClass(\"Camera\", \"UnityEngine\");\n  C.Component = findClass(\"Component\", \"UnityEngine\");\n  C.CC        = findClass(\"CharacterController\", \"UnityEngine\");\n  C.Own       = findClass(\"NCSPlayerOwnModel\", \"MTFrame.Contents.GamePlayer\");\n  C.Move      = findClass(\"HVRPlayerController\");\n  C.Inputs    = findClass(\"HVRPlayerInputs\");\n  C.NetT      = findClass(\"NetworkTransform\", \"Fusion\");\n  booted = true;\n}\n\nfunction vec3(x, y, z) {\n  var p = Memory.alloc(12);\n  p.writeFloat(x); p.add(4).writeFloat(y); p.add(8).writeFloat(z);\n  return new Il2Cpp.ValueType(p, C.Vector3.type);\n}\nfunction rd(v, n) {\n  var h = v.handle ? v.handle : v, o = {};\n  o.x = h.readFloat(); o.y = h.add(4).readFloat();\n  if (n > 2) o.z = h.add(8).readFloat();\n  return o;\n}\nfunction dt() { try { return C.Time.method(\"get_deltaTime\").invoke(); } catch (e) { return 0.0111; } }\nfunction now() { try { return C.Time.method(\"get_time\").invoke(); } catch (e) { return frames / 72.0; } }\n\n// ---------------------------------------------------------------- rotation\nfunction rdQ(v) {\n  var h = v.handle ? v.handle : v;\n  return { x: h.readFloat(), y: h.add(4).readFloat(), z: h.add(8).readFloat(), w: h.add(12).readFloat() };\n}\nfunction quat(q) {\n  var p = Memory.alloc(16);\n  p.writeFloat(q.x); p.add(4).writeFloat(q.y); p.add(8).writeFloat(q.z); p.add(12).writeFloat(q.w);\n  return new Il2Cpp.ValueType(p, C.Quaternion.type);\n}\n// Drop pitch and roll, keep yaw. Feeding head tilt into the rig is what put the\n// horizon on a diagonal \u2014 and it compounds every frame.\nfunction upright(q) {\n  var n = Math.sqrt(q.y * q.y + q.w * q.w);\n  if (n < 0.0001) return { x: 0, y: 0, z: 0, w: 1 };\n  return { x: 0, y: q.y / n, z: 0, w: q.w / n };\n}\nfunction trot(t) { try { return rdQ(t.method(\"get_rotation\").invoke()); } catch (e) { return null; } }\n\n// The transform Fusion.NetworkTransform actually syncs. If we move the rig but\n// not this, our client flies and everyone else sees us standing still.\nfunction netTransform() {\n  if (netTr && !netTr.handle.isNull()) return netTr;\n  if (!C.NetT || !own) return null;\n  try {\n    var go = own.method(\"get_gameObject\").invoke();\n    var c = go.method(\"GetComponentInChildren\", 2).invoke(C.NetT.type.object, true);\n    if (c && !c.handle.isNull()) {\n      netTr = c.method(\"get_transform\").invoke();\n      console.log(\"[fly] NetworkTransform found on [\" + tname(netTr) + \"]\");\n      return netTr;\n    }\n  } catch (e) { err(\"netTransform\", e); }\n  return null;\n}\n\nfunction tpos(t) { try { return rd(t.method(\"get_position\").invoke(), 3); } catch (e) { return null; } }\nfunction tname(t) {\n  try { return t.method(\"get_gameObject\").invoke().method(\"get_name\", 0).invoke().toString(); }\n  catch (e) { return \"?\"; }\n}\n\n// ---------------------------------------------------------------- accessors\nfunction mover() { try { return own.method(\"get_PlayerController\", 0).invoke(); } catch (e) { return null; } }\nfunction inputs() { try { return own.method(\"get_PlayerInputs\", 0).invoke(); } catch (e) { return null; } }\n\nfunction ccOf() {\n  var mc = mover(); if (!mc || !C.Move) return null;\n  var names = [];\n  C.Move.fields.forEach(function (f) {\n    if (!f.isStatic && f.type.name.indexOf(\"CharacterController\") >= 0) names.push(f.name);\n  });\n  for (var i = 0; i < names.length; i++) {\n    try { var v = mc.field(names[i]).value; if (v && !v.handle.isNull()) return v; } catch (e) { }\n  }\n  return null;\n}\n\n// every plausible \"this is the body\" transform, best first\nfunction candidates() {\n  var out = [];\n  var push = function (label, t) {\n    if (!t || t.handle.isNull()) return;\n    out.push({ label: label, t: t, name: tname(t), p: tpos(t) });\n  };\n  var c = ccOf();\n  if (c) { try { push(\"CharacterController\", c.method(\"get_transform\").invoke()); } catch (e) { } }\n  var mc = mover();\n  if (mc) { try { push(\"HVRPlayerController\", mc.method(\"get_transform\").invoke()); } catch (e) { } }\n  try {\n    var cam = C.Camera.method(\"get_main\").invoke();\n    if (cam && !cam.handle.isNull()) {\n      var ct = cam.method(\"get_transform\").invoke();\n      push(\"Camera.main\", ct);\n      push(\"Camera.root\", ct.method(\"get_root\").invoke());\n    }\n  } catch (e) { }\n  if (own) {\n    try { push(\"NCSPlayerOwnModel\", own.method(\"get_transform\").invoke()); } catch (e) { }\n    try { push(\"OwnModel.root\", own.method(\"get_transform\").invoke().method(\"get_root\").invoke()); } catch (e) { }\n  }\n  return out;\n}\n\n// pick the first candidate that is NOT parked at the origin\nfunction resolveBody() {\n  var cs = candidates();\n  for (var i = 0; i < cs.length; i++) {\n    var p = cs[i].p;\n    if (!p) continue;\n    if (Math.abs(p.x) < 0.01 && Math.abs(p.y) < 0.01 && Math.abs(p.z) < 0.01) continue;\n    body = cs[i];\n    console.log(\"[fly] body = \" + body.label + \" (\" + body.name + \") at \" +\n                p.x.toFixed(2) + \",\" + p.y.toFixed(2) + \",\" + p.z.toFixed(2));\n    return body;\n  }\n  body = null;\n  console.log(\"[fly] no usable body transform \u2014 every candidate is at the origin. Run Mods.where().\");\n  return null;\n}\n\n// ---------------------------------------------------------------- input\nfunction vec2Any(obj, klass, words) {\n  if (!obj || !klass) return null;\n  var got = null;\n  // properties\n  klass.methods.forEach(function (m) {\n    if (got || m.parameterCount !== 0 || m.name.indexOf(\"get_\") !== 0) return;\n    if (m.returnType.name.indexOf(\"Vector2\") < 0) return;\n    var n = m.name.toLowerCase();\n    for (var i = 0; i < words.length; i++) {\n      if (n.indexOf(words[i]) >= 0) { try { got = rd(obj.method(m.name, 0).invoke(), 2); } catch (e) { } return; }\n    }\n  });\n  if (got) return got;\n  // fields, including compiler backing fields\n  klass.fields.forEach(function (f) {\n    if (got || f.isStatic) return;\n    if (f.type.name.indexOf(\"Vector2\") < 0) return;\n    var n = f.name.toLowerCase();\n    for (var i = 0; i < words.length; i++) {\n      if (n.indexOf(words[i]) >= 0) { try { got = rd(obj.field(f.name).value, 2); } catch (e) { } return; }\n    }\n  });\n  return got;\n}\nfunction moveStick() { return vec2Any(inputs(), C.Inputs, [\"movementaxis\", \"moveaxis\", \"locomotion\", \"move\"]) || { x: 0, y: 0 }; }\nfunction turnStick() { return vec2Any(inputs(), C.Inputs, [\"turnaxis\", \"turn\"]) || { x: 0, y: 0 }; }\n\nfunction camBasis() {\n  try {\n    var cam = C.Camera.method(\"get_main\").invoke();\n    if (!cam || cam.handle.isNull()) return null;\n    var t = cam.method(\"get_transform\").invoke();\n    return { f: rd(t.method(\"get_forward\").invoke(), 3), r: rd(t.method(\"get_right\").invoke(), 3) };\n  } catch (e) { err(\"camBasis\", e); return null; }\n}\n\nfunction camT() {\n  try {\n    var cam = C.Camera.method(\"get_main\").invoke();\n    if (!cam || cam.handle.isNull()) return null;\n    return cam.method(\"get_transform\").invoke();\n  } catch (e) { return null; }\n}\n\n// Actively find out WHICH transform SetPositionAndRotation moves, instead of\n// assuming. Nudges up 2m, sees what changed, then puts you back.\nfunction startProbe() {\n  var ct = camT();\n  if (!ct || !own) { console.log(\"[fly] probe: no camera/player\"); return; }\n  var camA = tpos(ct);\n  var snap = {};\n  var cs = candidates();\n  for (var i = 0; i < cs.length; i++) snap[cs[i].label] = cs[i].p;\n  var V = { x: camA.x, y: camA.y + 2.0, z: camA.z };\n  try {\n    var rot = ct.method(\"get_rotation\").invoke();\n    own.method(\"SetPositionAndRotation\", 2).invoke(vec3(V.x, V.y, V.z), rot);\n  } catch (e) { err(\"probe write\", e); return; }\n  probeState = { at: frames, snap: snap, camA: camA, V: V };\n  console.log(\"[fly] probe: wrote \" + V.x.toFixed(2) + \",\" + V.y.toFixed(2) + \",\" + V.z.toFixed(2) + \" \u2014 measuring...\");\n}\n\nfunction finishProbe() {\n  var st = probeState; probeState = null;\n  console.log(\"=== probe result: what moved ===\");\n  var cs = candidates();\n  for (var i = 0; i < cs.length; i++) {\n    var before = st.snap[cs[i].label], after = cs[i].p;\n    if (!before || !after) continue;\n    var dx = after.x - before.x, dy = after.y - before.y, dz = after.z - before.z;\n    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);\n    console.log(\"  \" + (d > 0.05 ? \"MOVED \" : \"      \") + cs[i].label +\n                \"  [\" + cs[i].name + \"]  delta \" + d.toFixed(2) + \"m\");\n  }\n  var ct = camT();\n  var camB = ct ? tpos(ct) : null;\n  if (camB) {\n    var cd = Math.sqrt(Math.pow(camB.x - st.camA.x, 2) + Math.pow(camB.y - st.camA.y, 2) + Math.pow(camB.z - st.camA.z, 2));\n    console.log(\"  camera moved \" + cd.toFixed(2) + \"m  => SetPositionAndRotation \" +\n                (cd > 0.05 ? \"WORKS\" : \"did nothing\"));\n    // put the player back: correct our written value by however far the camera drifted\n    if (cd > 0.05) {\n      try {\n        var rot = ct.method(\"get_rotation\").invoke();\n        own.method(\"SetPositionAndRotation\", 2).invoke(\n          vec3(st.V.x - (camB.x - st.camA.x), st.V.y - (camB.y - st.camA.y), st.V.z - (camB.z - st.camA.z)), rot);\n        console.log(\"  restored\");\n      } catch (e) { err(\"probe restore\", e); }\n    }\n  }\n}\n\n// ---------------------------------------------------------------- toggles\nfunction setGravity(zero) {\n  var mc = mover(); if (!mc) return;\n  var names = [];\n  C.Move.fields.forEach(function (f) {\n    if (f.isStatic) return;\n    var n = f.name.toLowerCase();\n    if (n.indexOf(\"gravity\") >= 0 || n.indexOf(\"fallspeed\") >= 0) names.push(f.name);\n  });\n  for (var i = 0; i < names.length; i++) {\n    try {\n      if (zero) {\n        if (saved[names[i]] === undefined) saved[names[i]] = mc.field(names[i]).value;\n        mc.field(names[i]).value = 0.0;\n      } else if (saved[names[i]] !== undefined) {\n        mc.field(names[i]).value = saved[names[i]];\n      }\n    } catch (e) { err(\"gravity/\" + names[i], e); }\n  }\n  console.log(\"[fly] gravity \" + (zero ? \"zeroed\" : \"restored\"));\n}\n\nfunction setNoclip(on) {\n  var c = ccOf();\n  if (!c) { console.log(\"[fly] no CharacterController \u2014 cannot noclip\"); return; }\n  try {\n    if (on) {\n      if (ccSaved === null) ccSaved = !!c.method(\"get_enabled\", 0).invoke();\n      c.method(\"set_enabled\").invoke(false);\n      console.log(\"[fly] noclip on (CharacterController disabled)\");\n    } else if (ccSaved !== null) {\n      c.method(\"set_enabled\").invoke(ccSaved);\n      ccSaved = null;\n      console.log(\"[fly] noclip off\");\n    }\n  } catch (e) { err(\"noclip\", e); }\n}\n\nfunction applyFly() {\n  if (!own) { err(\"apply\", \"no NCSPlayerOwnModel \u2014 load into the club\"); flyOn = false; return; }\n  if (flyOn) {\n    if (!resolveBody()) { flyOn = false; console.log(\"[fly] refusing to enable \u2014 no body transform\"); return; }\n    target = { x: body.p.x, y: body.p.y, z: body.p.z };\n    var q0 = trot(body.t);\n    heldRot = q0 ? upright(q0) : null;\n    lastWrote = null;\n    fights = samples = driftSum = 0; dvx = dvy = dvz = 0;\n    // remember how far the networked avatar sits from the body, so we can keep\n    // it in step rather than leaving it parked where we took off\n    netTr = null; netOff = null; netNested = false;\n    var nt = netTransform();\n    if (nt) {\n      // If our body already lives under the NetworkTransform, moving the body\n      // moves it too. Writing it again applies the motion twice and pins you.\n      try { netNested = !!body.t.method(\"IsChildOf\", 1).invoke(nt); } catch (e) { netNested = false; }\n      if (netNested) {\n        console.log(\"[fly] NetworkTransform is above the body \u2014 it follows automatically, skipping net write\");\n      } else {\n        var np = tpos(nt);\n        if (np) netOff = { x: np.x - body.p.x, y: np.y - body.p.y, z: np.z - body.p.z };\n        console.log(\"[fly] network avatar is separate \u2014 will drag it along\");\n      }\n    }\n  } else {\n    target = null; lastWrote = null; heldRot = null; netOff = null;\n  }\n  setGravity(flyOn);\n  if (noclip) setNoclip(flyOn);\n  // SetMove(false) also appears to stop whatever pushes position to the network\n  // avatar, which makes you invisible to everyone else. Off by default now.\n  if (useSetMove) {\n    try { own.method(\"SetMove\", 1).invoke(!flyOn); console.log(\"[fly] SetMove(\" + !flyOn + \")\"); }\n    catch (e) { err(\"SetMove\", e); }\n  }\n}\n\n// ---------------------------------------------------------------- write\nfunction writeTarget() {\n  if (!target || !body) return;\n  try {\n    if (mode === \"api\") {\n      var q = heldRot ? quat(heldRot) : body.t.method(\"get_rotation\").invoke();\n      own.method(\"SetPositionAndRotation\", 2).invoke(vec3(target.x, target.y, target.z), q);\n    } else {\n      body.t.method(\"set_position\").invoke(vec3(target.x, target.y, target.z));\n    }\n    lastWrote = { x: target.x, y: target.y, z: target.z };\n    // drag the networked avatar along so remote players see the flight\n    if (syncNet && netOff && !netNested) {\n      var nt = netTransform();\n      if (nt) {\n        try { nt.method(\"set_position\").invoke(vec3(target.x + netOff.x, target.y + netOff.y, target.z + netOff.z)); }\n        catch (e) { err(\"netWrite\", e); }\n      }\n    }\n  } catch (e) { err(\"write/\" + mode, e); }\n}\n\nfunction detect() {\n  if (!lastWrote || !body) return;\n  var p = tpos(body.t); if (!p) return;\n  var dx = p.x - lastWrote.x, dy = p.y - lastWrote.y, dz = p.z - lastWrote.z;\n  var d = Math.sqrt(dx * dx + dy * dy + dz * dz);\n  samples++;\n  if (d > 0.02) { fights++; driftSum += d; dvx += dx; dvy += dy; dvz += dz; }\n}\n\nfunction report() {\n  if (!dbg) return;\n  var t0 = now();\n  if (t0 - lastReport < 1.0) return;\n  lastReport = t0;\n  if (!samples) return;\n  if (!fights) console.log(\"[fly] writes holding (\" + samples + \" samples)\");\n  else console.log(\"[fly] overwritten \" + fights + \"/\" + samples +\n                   \"  avg \" + (driftSum / fights).toFixed(3) + \"m\" +\n                   \"  dir \" + (dvx / fights).toFixed(2) + \",\" + (dvy / fights).toFixed(2) + \",\" + (dvz / fights).toFixed(2));\n  fights = samples = driftSum = 0; dvx = dvy = dvz = 0;\n}\n\n// ---------------------------------------------------------------- frame\nfunction tick() {\n  frames++;\n  while (pending.length) { var fn = pending.shift(); try { fn(); } catch (e) { err(\"queued\", e); } }\n\n  if (probeState && frames - probeState.at >= 5) {\n    try { finishProbe(); } catch (e) { err(\"probe\", e); probeState = null; }\n  }\n\n  // Arm itself. Retries until the body resolves, and re-arms after a scene\n  // change, so there is nothing to type after loading the script.\n  if (!flyOn && !manualOff && own && frames - lastAuto > 120) {\n    lastAuto = frames;\n    flyOn = true;\n    applyFly();\n    if (flyOn) console.log(\"[fly] armed \u2014 left stick = gaze, right stick Y = up/down\");\n  }\n\n  if (stickDbg && frames % 20 === 0) {\n    var a = moveStick(), b2 = turnStick();\n    console.log(\"[fly] stick  move \" + a.x.toFixed(2) + \",\" + a.y.toFixed(2) +\n                \"   turn \" + b2.x.toFixed(2) + \",\" + b2.y.toFixed(2));\n  }\n  if (!flyOn || !own || !body) return;\n  try {\n    detect();\n    var b = camBasis(); if (!b) return;\n\n    // stick deadzone \u2014 noise near centre used to cause micro-writes every frame\n    var dzf = function (v) { return Math.abs(v) < deadzone ? 0 : v; };\n    var ms = moveStick(), ts = turnStick();\n    var msx = dzf(ms.x), msy = dzf(ms.y), tsy = dzf(ts.y);\n\n    var d = dt() * speed;\n    var mx, my, mz;\n    if (flatMove) {\n      // Creative-mode controls: left stick moves flat along where you're facing,\n      // right stick Y is the only thing that changes height. Looking down no\n      // longer drives you into the floor.\n      var fx = b.f.x, fz = b.f.z, fl = Math.sqrt(fx * fx + fz * fz);\n      if (fl > 0.001) { fx /= fl; fz /= fl; } else { fx = 0; fz = 1; }\n      var rx = b.r.x, rz = b.r.z, rl = Math.sqrt(rx * rx + rz * rz);\n      if (rl > 0.001) { rx /= rl; rz /= rl; } else { rx = 1; rz = 0; }\n      mx = (fx * msy + rx * msx) * d;\n      mz = (fz * msy + rz * msx) * d;\n      my = tsy * d;\n    } else {\n      mx = (b.f.x * msy + b.r.x * msx) * d;\n      my = (b.f.y * msy) * d + tsy * d;\n      mz = (b.f.z * msy + b.r.z * msx) * d;\n    }\n    var moving = (mx !== 0 || my !== 0 || mz !== 0);\n\n    // Cooperate with SMALL external movement (head motion, network smoothing)\n    // by adopting it as the new target. Fighting it every frame is the shake.\n    // Only a large jump \u2014 a real snap-back \u2014 is worth arguing with.\n    var actual = tpos(body.t);\n    var off = 0;\n    if (actual) {\n      off = Math.sqrt(Math.pow(actual.x - target.x, 2) +\n                      Math.pow(actual.y - target.y, 2) +\n                      Math.pow(actual.z - target.z, 2));\n      if (off < resyncTol) {\n        // small \u2014 head motion or network smoothing. Adopt it; fighting shakes.\n        target.x = actual.x; target.y = actual.y; target.z = actual.z; off = 0;\n      } else if (off > teleportTol) {\n        // huge \u2014 the game deliberately moved us (spawn, respawn, transfer, car).\n        // Dragging the player back out of that is what \"breaks\" spawning.\n        target.x = actual.x; target.y = actual.y; target.z = actual.z; off = 0;\n        var qt = trot(body.t); if (qt) heldRot = (rotMode === \"live\") ? qt : upright(qt);\n        netOff = null;\n        var nt2 = netTransform();\n        if (nt2) {\n          try { netNested = !!body.t.method(\"IsChildOf\", 1).invoke(nt2); } catch (e) { }\n          if (!netNested) {\n            var np2 = tpos(nt2);\n            if (np2) netOff = { x: np2.x - actual.x, y: np2.y - actual.y, z: np2.z - actual.z };\n          }\n        }\n        console.log(\"[fly] game teleported us \u2014 following instead of fighting\");\n      }\n      // in between: a genuine snap-back worth arguing with, so keep our target\n    }\n\n    target.x += mx; target.y += my; target.z += mz;\n\n    // Idle and already in place? Write nothing at all. Gravity is zeroed, so\n    // you hover on your own without us touching the transform.\n    if (moving || off > holdTol) {\n      writeTarget();\n    } else {\n      // Not writing this frame \u2014 so whatever rotation the game has now is\n      // authoritative. Re-capture it (upright) so snap-turn still works.\n      var q = trot(body.t);\n      if (q) heldRot = (rotMode === \"live\") ? q : upright(q);\n    }\n    report();\n  } catch (e) { err(\"tick\", e); }\n}\n\nfunction installHook() {\n  if (hooked) return;\n  if (!C.Own) { err(\"hook\", \"NCSPlayerOwnModel not found\"); return; }\n  try {\n    var m = C.Own.method(\"LateUpdate\", 0);\n    Interceptor.attach(m.virtualAddress, {\n      onEnter: function (args) { own = new Il2Cpp.Object(args[0]); },\n      onLeave: function () { tick(); }\n    });\n    hooked = true;\n    console.log(\"[fly] hooked NCSPlayerOwnModel.LateUpdate\");\n  } catch (e) { err(\"hook\", e); }\n}\n\n// ---------------------------------------------------------------- api\nvar Mods = {\n  where: function () {\n    queue(function () {\n      console.log(\"=== candidate body transforms ===\");\n      var cs = candidates();\n      for (var i = 0; i < cs.length; i++) {\n        var p = cs[i].p;\n        console.log(\"  \" + cs[i].label + \"  [\" + cs[i].name + \"]  \" +\n                    (p ? p.x.toFixed(2) + \", \" + p.y.toFixed(2) + \", \" + p.z.toFixed(2) : \"?\"));\n      }\n      console.log(\"(the one matching where you actually are is the body)\");\n    });\n    return \"queued\";\n  },\n  probe: function () { queue(startProbe); return \"queued \u2014 result in ~5 frames\"; },\n  fly: function (on) {\n    flyOn = (on === undefined) ? !flyOn : !!on;\n    manualOff = !flyOn;\n    queue(function () { applyFly(); console.log(\"[fly] fly = \" + flyOn); });\n    return \"queued\";\n  },\n  panic: function () {\n    queue(function () {\n      flyOn = false; manualOff = true; target = null; lastWrote = null;\n      setNoclip(false);\n      setGravity(false);\n      try { own.method(\"SetMove\", 1).invoke(true); } catch (e) { }\n      console.log(\"[fly] panic \u2014 movement restored, gravity back, fly off\");\n    });\n    return \"queued\";\n  },\n  speed: function (s) { if (s !== undefined) speed = s; return speed; },\n  deadzone: function (v) { if (v !== undefined) deadzone = v; console.log(\"[fly] deadzone = \" + deadzone); return deadzone; },\n  rot: function (m) { if (m) rotMode = (m === \"live\" ? \"live\" : \"upright\"); console.log(\"[fly] rot = \" + rotMode); return rotMode; },\n  noclip: function (v) { if (v !== undefined) noclip = !!v; queue(function () { if (flyOn) setNoclip(noclip); }); console.log(\"[fly] noclip = \" + noclip); return noclip; },\n  gaze: function (v) { flatMove = !v; console.log(\"[fly] controls = \" + (flatMove ? \"flat joystick\" : \"gaze\")); return !flatMove; },\n  setmove: function (v) { useSetMove = !!v; console.log(\"[fly] useSetMove = \" + useSetMove); return useSetMove; },\n  syncNet: function (v) { if (v !== undefined) syncNet = !!v; console.log(\"[fly] syncNet = \" + syncNet); return syncNet; },\n  teleportTol: function (v) { if (v !== undefined) teleportTol = v; console.log(\"[fly] teleportTol = \" + teleportTol); return teleportTol; },\n  netpos: function () {\n    queue(function () {\n      var nt = netTransform();\n      if (!nt) { console.log(\"[fly] no Fusion.NetworkTransform found\"); return; }\n      var np = tpos(nt), bp = body ? tpos(body.t) : null;\n      console.log(\"network avatar : \" + (np ? np.x.toFixed(2) + \",\" + np.y.toFixed(2) + \",\" + np.z.toFixed(2) : \"?\") + \"  [\" + tname(nt) + \"]\");\n      console.log(\"your body      : \" + (bp ? bp.x.toFixed(2) + \",\" + bp.y.toFixed(2) + \",\" + bp.z.toFixed(2) : \"?\"));\n      if (np && bp) {\n        var d = Math.sqrt(Math.pow(np.x - bp.x, 2) + Math.pow(np.y - bp.y, 2) + Math.pow(np.z - bp.z, 2));\n        console.log(\"gap            : \" + d.toFixed(2) + \"m  \" +\n                    (d > 2 ? \"<= this is why nobody can see you fly\" : \"(in step)\"));\n      }\n    });\n    return \"queued\";\n  },\n  level: function () {\n    queue(function () {\n      var q = trot(body ? body.t : null);\n      heldRot = q ? upright(q) : { x: 0, y: 0, z: 0, w: 1 };\n      writeTarget();\n      console.log(\"[fly] levelled\");\n    });\n    return \"queued\";\n  },\n  resyncTol: function (v) { if (v !== undefined) resyncTol = v; console.log(\"[fly] resyncTol = \" + resyncTol); return resyncTol; },\n  holdTol: function (v) { if (v !== undefined) holdTol = v; console.log(\"[fly] holdTol = \" + holdTol); return holdTol; },\n  diag: function (v) { dbg = !!v; return dbg; },\n  sticks: function (v) { stickDbg = !!v; return stickDbg; },\n  mode: function (m) { if (m) mode = (m === \"transform\" ? \"transform\" : \"api\"); console.log(\"[fly] mode = \" + mode); return mode; },\n  rebind: function () { queue(function () { resolveBody(); if (body) target = { x: body.p.x, y: body.p.y, z: body.p.z }; }); return \"queued\"; },\n\n  lateHook: function (name, ns, method) {\n    queue(function () {\n      var k = findClass(name, ns);\n      if (!k) { console.log(\"!! \" + name + \" not found\"); return; }\n      var mn = method || \"LateUpdate\";\n      try {\n        Interceptor.attach(k.method(mn, 0).virtualAddress, { onLeave: function () { if (flyOn) writeTarget(); } });\n        console.log(\"[fly] late rewrite attached to \" + k.type.name + \".\" + mn);\n      } catch (e) { err(\"lateHook\", e); }\n    });\n    return \"queued\";\n  },\n\n  dumpClass: function (name, ns) {\n    var k = findClass(name, ns);\n    if (!k) { console.log(\"!! \" + name + \" not found\"); return; }\n    console.log(\"=== \" + k.type.name + \" ===\");\n    k.fields.forEach(function (f) { console.log(\"  F \" + f.type.name + \" \" + f.name + (f.isStatic ? \" [static]\" : \"\")); });\n    k.methods.forEach(function (m) { console.log(\"  M \" + m.returnType.name + \" \" + m.name + \"/\" + m.parameterCount); });\n  }\n};\n\nglobalThis.Mods = Mods;\n\nIl2Cpp.perform(function () {\n  init();\n  installHook();\n  console.log(\"[fly] v10 \u2014 auto-arms once you are in the club, nothing to type\");\n  console.log(\"[fly] Mods.fly(false) to stop \u00b7 Mods.panic() to restore \u00b7 Mods.speed(12)\");\n});\n";

function ref<T>(v: T): { v: T } { return { v }; }

const S = {
	exampleToggle: ref(false),
	speed:         ref(1.0),
	count:         ref(3),
	mode:          ref(0),
	randomScale:   ref(false),
	randomSat:     ref(false),
	randomHue:     ref(false),
	scaleMod:      ref(1.0),
	satMod:        ref(1.0),
	hueMod:        ref(0.0),
	handDuper:     ref(false),
	itemPath:      ref(0),
	infAmmo:       ref(false),
	infRpg:        ref(false),
	infFlare:      ref(false),
	infRevolver:   ref(false),
	alwaysCocked:  ref(true),
	fly:           ref(false),
	noclip:        ref(false),
	speedBoost:    ref(false),
	showBones:     ref(false),
	showColliders: ref(false),
	logHooks:      ref(false),
};
const HANDS = ["Both", "Left", "Right"];
const MODES = ["Normal", "Fast", "Chaos"];

// Placeholder tabs: every control works (toggles, sliders, lists, buttons) but nothing is wired to a script.
const PH = {
	freeze: ref(false), flyHand: ref(0), velHand: ref(0), flySpeed: ref(1.0), players: ref(0),
	fly: [ref(true), ref(false), ref(false), ref(false)], vel: [ref(false), ref(false), ref(false), ref(false)],
	toggles: [ref(false), ref(false), ref(false), ref(false), ref(false), ref(false)],
	speed: ref(1.0), amount: ref(1), mode: ref(0), hand: ref(0), item: ref(0), group: ref(false),
	scale: ref(1.0), count: ref(1),
};
const PH_PLAYERS = Array.from({ length: 10 }, (_, i) => "Placeholder Player " + (i + 1));
const PH_BUTTONS = ["Trigger", "Grip", "Primary", "Secondary"];
const PH_ITEMS = Array.from({ length: 24 }, (_, i) => "Placeholder Item " + (i + 1 < 10 ? "0" : "") + (i + 1));
const PH_WARNING = ["This tab is a placeholder.", "Nothing in it is connected to a script, so it won't do anything in NCS (Nightclub Simulator). The buttons, toggles and sliders still work - they just don't run any mods."];
const phSeen = new Set<string>();
const phClick = (ui: any, what: string) => ui.notify(what + " (placeholder - no script attached)");
// Shows the warning until Continue is pressed (once per tab, per session). Returns true once past it.
function placeholderGate(ui: any, tab: string): boolean {
	if (phSeen.has(tab)) return true;
	if (ui.notice("Placeholder", PH_WARNING, "Continue")) phSeen.add(tab);
	return false;
}
const DEMO_ITEMS = ["mod.frb", "config.json", "preset_a.frb", "preset_b.frb"];

function onUpdate(): void {
	if (S.exampleToggle.v) {
	}
}

const MAIN_MENUS = [
	{ label: "Menu", items: ["Save Settings", "Recenter", "Test Notification", "Quit"] },
	{ label: "Tools", items: ["Debug", "Plugins", "Soundboard", "Info", "Settings", "About"] },
];
function mainMenuBar(ui: any) {
	const r = ui.menuBar(MAIN_MENUS);
	if (!r) return;
	const it = MAIN_MENUS[r.menu].items[r.item];
	if (it === "Save Settings") ui.saveSettings();
	else if (it === "Recenter") ui.recenter();
	else if (it === "Test Notification") ui.notify("Test notification");
	else if (it === "Quit") ui.close();
	else if (it === "About") ui.confirm("About", [MENU_TITLE + " " + MENU_VERSION, "Dear ImGui style VR menu - pixel ProggyClean font.", "Skire - inspiration, Astraeus - coding."], "Close", () => {}, "OK");
	else ui.selectTab("tabs", it === "Soundboard" ? "Soundboard" : "Settings");
}

function drawMenu(ui: any): void {
	if (ui.begin(MENU_TITLE)) {
		if (MENU_BAR) mainMenuBar(ui);
		ui.beginTabBar("tabs");
		if (ui.tabItem("NCS MODS")) ui.ncsMods();

		if (ui.tabItem("Player")) {
			if (placeholderGate(ui, "Player")) {
				if (ui.section("Movement", true)) {
					ui.checkbox("Freeze In Menu", PH.freeze);
					if (ui.treeNode("Hand Fly", true)) {
						ui.combo("Target hand", PH.flyHand, HANDS);
						for (let i = 0; i < 4; i++) ui.checkbox(PH_BUTTONS[i], PH.fly[i]);
						ui.sliderFloat("Fly Speed", PH.flySpeed, 0.1, 5, 2);
						ui.treePop();
					}
					if (ui.treeNode("Velocity Fly", true)) {
						ui.combo("Target hand##vel", PH.velHand, HANDS);
						for (let i = 0; i < 4; i++) ui.checkbox(PH_BUTTONS[i] + "##vel", PH.vel[i]);
						ui.treePop();
					}
					ui.endSection();
				}
			}
		}

		if (ui.tabItem("Other Players")) {
			if (placeholderGate(ui, "Other Players")) {
				if (ui.section("Players", true)) {
					ui.listBox("##phplayers", PH.players, PH_PLAYERS, 6);
					ui.text("Selected: " + PH_PLAYERS[PH.players.v]);
					if (ui.button("Placeholder Action")) phClick(ui, PH_PLAYERS[PH.players.v]);
					ui.endSection();
				}
			}
		}

		if (ui.tabItem("Items")) {
			if (placeholderGate(ui, "Items")) {
				if (ui.section("Items", true)) {
					ui.listBox("##phitems", PH.item, PH_ITEMS, 8);
					ui.text("Selected: " + PH_ITEMS[PH.item.v]);
					ui.endSection();
				}
				if (ui.section("Options", true)) {
					ui.sliderFloat("Placeholder Scale", PH.scale, 0.1, 5, 2);
					ui.sameLine();
					if (ui.button("Reset##phscale")) PH.scale.v = 1.0;
					ui.checkbox("Placeholder Toggle 5", PH.toggles[4]);
					if (ui.button("Use Selected Item")) phClick(ui, PH_ITEMS[PH.item.v]);
					ui.endSection();
				}
			}
		}

		if (ui.tabItem("Spawning")) {
			if (placeholderGate(ui, "Spawning")) {
				if (ui.section("Spawner", true)) {
					ui.combo("Placeholder Mode", PH.mode, MODES);
					ui.sliderInt("Placeholder Amount", PH.count, 1, 20);
					ui.checkbox("Placeholder Toggle 6", PH.toggles[5]);
					if (ui.button("Spawn Placeholder")) phClick(ui, "Spawn x" + PH.count.v);
					ui.sameLine();
					if (ui.button("Clear Placeholders")) phClick(ui, "Clear");
					ui.endSection();
				}
			}
		}

		if (ui.tabItem("Soundboard")) ui.soundboardTab();

		if (ui.tabItem("Settings")) {
			if (ui.section("Menu", true)) { ui.settings(); ui.endSection(); }
			if (ui.section("Plugins")) { ui.pluginsTab(); ui.endSection(); }
			if (ui.section("Debug")) { ui.debugTab(); ui.endSection(); }
			if (ui.section("Info")) { ui.info(); ui.endSection(); }
			if (ui.section("Credits")) {
				ui.textColored([0.78, 0.66, 1, 1], MENU_TITLE);
				ui.text("Skire  -  Inspiration");
				ui.text("Astraeus  -  Coding (everything)");
				ui.textDisabled("Universal Il2Cpp VR menu");
				if (DISCORD_URL && ui.button("Discord")) ui.openUrl(DISCORD_URL);
				ui.endSection();
			}
		}
		ui.endTabBar();
	}
	ui.end();
}

function drawHud(hud: any): void {
	hud.line(hud.app);
	hud.line("FPS: " + hud.col(hud.fps.toFixed(0), hud.fps >= 65 ? hud.GOOD : hud.fps >= 45 ? hud.WARN : hud.BAD));
	if (hud.battery >= 0) {
		const pct = Math.round(hud.battery * 100);
		hud.line("BAT: " + hud.col(pct + "%", pct > 40 ? hud.GOOD : pct > 15 ? hud.WARN : hud.BAD));
	}
	hud.line(hud.session());
}

console.log("[imgui] loading");

Il2Cpp.perform(() => {
	const logLines: string[] = [];
	const log = (m: string) => {
		console.log("[imgui] " + m);
		const d = new Date(), t = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2);
		for (const line of String(m).split("\n")) { logLines.push("[" + t + "] " + line); }
		while (logLines.length > 300) logLines.shift();
	};
	const _errs = new Set<string>();
	function errOnce(tag: string, e: any) {
		const k = tag + ": " + e;
		if (!_errs.has(k)) { _errs.add(k); log(k); }
	}

	try {

	let _excHook: any = null;
	(globalThis as any).rrexc = (on: boolean = true) => {
		if (!on) { if (_excHook) { _excHook.detach(); _excHook = null; } return false; }
		if (_excHook) return true;
		try {
			const cxa = Il2Cpp.module.findExportByName("__cxa_throw") ?? Module.findGlobalExportByName("__cxa_throw");
			if (cxa) _excHook = Interceptor.attach(cxa, function (args: any) {
				try {
					const ex = new Il2Cpp.Object(args[0].readPointer());
					let msg = "";
					try { const f = ex.tryField("_message"); msg = f?.value?.content ?? ""; } catch {}
					log("C# exception: " + ex.class.name + (msg ? ": " + msg : ""));
				} catch {}
			});
		} catch (e) { log("rrexc: " + e); }
		return !!_excHook;
	};

	function needAsm(name: string): any {
		const a = Il2Cpp.domain.tryAssembly(name);
		if (!a) throw new Error("[imgui] LOAD FAILED: assembly " + name + " not in this game");
		return a.image;
	}
	function need(img: any, name: string): any {
		const k = img.tryClass(name);
		if (!k) throw new Error("[imgui] LOAD FAILED: class " + name + " not in " + img.name + " (stripped?)");
		return k;
	}
	const asmCS   = Il2Cpp.domain.tryAssembly("Assembly-CSharp")?.image ?? null;
	const asmCore = needAsm("UnityEngine.CoreModule");
	const asmPhys = Il2Cpp.domain.tryAssembly("UnityEngine.PhysicsModule")?.image ?? null;
	const asmUIM  = needAsm("UnityEngine.UIModule");
	const asmUI   = needAsm("UnityEngine.UI");
	const asmText = needAsm("UnityEngine.TextRenderingModule");

	const GameObject   = need(asmCore, "UnityEngine.GameObject");
	const UEObject     = need(asmCore, "UnityEngine.Object");
	const Vector3      = need(asmCore, "UnityEngine.Vector3");
	const Vector2      = need(asmCore, "UnityEngine.Vector2");
	const Quaternion   = need(asmCore, "UnityEngine.Quaternion");
	const ColorCls     = need(asmCore, "UnityEngine.Color");
	const Renderer     = need(asmCore, "UnityEngine.Renderer");
	const Shader       = need(asmCore, "UnityEngine.Shader");
	const Resources    = need(asmCore, "UnityEngine.Resources");
	const Collider     = asmPhys ? asmPhys.tryClass("UnityEngine.Collider") : null;
	const TransformCls = need(asmCore, "UnityEngine.Transform");
	const Canvas       = need(asmUIM,  "UnityEngine.Canvas");
	const CanvasScaler = need(asmUI,   "UnityEngine.UI.CanvasScaler");
	const UIText       = need(asmUI,   "UnityEngine.UI.Text");
	const Font         = need(asmText, "UnityEngine.Font");
	const Camera       = asmCore.tryClass("UnityEngine.Camera");

	function hookMethodOf(k: any): any {
		for (const n of PLAYER_HOOK_METHODS) { const m = k.tryMethod(n, 0); if (m) return m; }
		return null;
	}
	function findClassAnywhere(name: string): any {
		const k = asmCS ? asmCS.tryClass(name) : null;
		if (k) return k;
		for (const a of Il2Cpp.domain.assemblies) {
			try { const c = a.image.tryClass(name); if (c) return c; } catch {}
		}
		return null;
	}
	const _SKIP_ASM = /^(mscorlib|netstandard|System|Mono\.|UnityEngine|Unity\.|Newtonsoft)/;
	(globalThis as any).rrfind = (pattern: string = "player|rig|locomotion|avatar|character", max: number = 40) => {
		const re = new RegExp(pattern, "i");
		let n = 0;
		for (const a of Il2Cpp.domain.assemblies) {
			if (_SKIP_ASM.test(a.name)) continue;
			let classes: any[] = [];
			try { classes = a.image.classes; } catch { continue; }
			for (const k of classes) {
				try {
					if (k.name.includes("<") || !re.test(k.name)) continue;
					const upd = PLAYER_HOOK_METHODS.filter(m => { try { return !!k.tryMethod(m, 0); } catch { return false; } });
					const hands: string[] = [];
					try { for (const f of k.fields) if (!f.isStatic && /hand|controller|anchor|eye|head/i.test(f.name)) hands.push(f.name); } catch {}
					try { for (const m of k.methods) if (/^get_.*(hand|controller|anchor|eye|head)/i.test(m.name)) hands.push(m.name); } catch {}
					console.log("  " + a.name + " :: " + k.type.name + "  [" + upd.join("/") + "]" + (hands.length ? "  " + hands.slice(0, 6).join(", ") : ""));
					if (++n >= max) return n + " shown";
				} catch {}
			}
		}
		return n + " found";
	};

	let PlayerCls: any = null;
	for (const n of PLAYER_CLASS_CANDIDATES) {
		const k = findClassAnywhere(n);
		if (k && hookMethodOf(k)) { PlayerCls = k; break; }
	}

	function M(o: any, name: string, argc: number): any {
		const cache = o.__m ?? (o.__m = Object.create(null));
		const key = name + "#" + argc;
		let m = cache[key];
		if (m === undefined) {
			try { m = o.method(name, argc); m.__fails = 0; } catch (e) { errOnce(name, e); m = null; }
			cache[key] = m;
		}
		return m;
	}
	const paused = (m: any) => !!m.__until && Date.now() < m.__until;
	function call(obj: any, name: string, ...args: any[]): any {
		const m = obj ? M(obj, name, args.length) : null;
		if (!m || paused(m)) return null;
		try { const r = m.invoke(...args); m.__fails = 0; return r; }
		catch (e) {
			errOnce(name, e);
			if (++m.__fails >= 3) {
				m.__fails = 0; m.__until = Date.now() + 3000;
				if (!m.__warned) { m.__warned = true; log(name + " keeps failing (scene change?) - pausing it 3s at a time"); }
			}
			return null;
		}
	}
	function get3(t: any, name: string): number[] | null {
		const m = t ? M(t, name, 0) : null;
		if (!m || paused(m)) return null;
		try { return xyz(m.invoke()); } catch { return null; }
	}
	function keep<T>(o: T): T { try { (o as any).ref(false); } catch {} return o; }
	function protectAsset<T>(o: T): T {
		try { (o as any).method("set_hideFlags", 1).invoke(61); } catch {}
		try { persist(o); } catch {}
		return keep(o);
	}
	let cachedPtrOff = -2;
	function alive(o: any): boolean {
		if (!o) return false;
		try { if (o.isNull()) return false; } catch { return false; }
		if (cachedPtrOff === -2) { try { cachedPtrOff = UEObject.field("m_CachedPtr").offset; } catch { cachedPtrOff = -1; } }
		if (cachedPtrOff < 0) return true;
		try { return !o.handle.add(cachedPtrOff).readPointer().isNull(); } catch { return false; }
	}
	const ddolM = UEObject.tryMethod("DontDestroyOnLoad", 1);
	function persist(go: any) { if (ddolM && go) { try { ddolM.invoke(go); } catch (e) { errOnce("DontDestroyOnLoad", e); } } }
	function destroy(o: any) { try { if (o && !o.isNull()) UEObject.method("Destroy", 1).invoke(o); } catch {} }

	// Struct arguments are consumed by the call they're passed to, so a small ring of reusable
	// 16-byte buffers replaces a native allocation (plus its JS finalizer) per Vector3/Quaternion/Color.
	const vtRing: any[] = [];
	let vtNext = 0;
	function vt(klass: any, floats: number[]): any {
		const slot = vtNext++ & 31;
		const p = vtRing[slot] ?? (vtRing[slot] = Memory.alloc(16));
		for (let i = 0; i < floats.length; i++) p.add(i * 4).writeFloat(floats[i]);
		return new Il2Cpp.ValueType(p, klass.type);
	}
	let structArrays = false, structProbed = false;
	const v3  = (x: number, y: number, z: number): any => structArrays ? [x, y, z] : vt(Vector3, [x, y, z]);
	const v2  = (x: number, y: number): any => structArrays ? [x, y] : vt(Vector2, [x, y]);
	const qt  = (q: number[]): any => structArrays ? q : vt(Quaternion, q);
	const col = (c: number[]): any => structArrays ? c : vt(ColorCls, c);
	function probeStructArrays(t: any) {
		if (structProbed) return;
		structProbed = true;
		try {
			const set = M(t, "set_localPosition", 1), get = M(t, "get_localPosition", 0);
			if (set && get) {
				set.invoke([1.25, -2.5, 3.75]);
				const r = xyz(get.invoke());
				structArrays = Math.abs(r[0] - 1.25) < 1e-4 && Math.abs(r[1] + 2.5) < 1e-4 && Math.abs(r[2] - 3.75) < 1e-4;
			}
		} catch { structArrays = false; }
		try { M(t, "set_localPosition", 1).invoke(v3(0, 0, 0)); } catch {}
		log("struct arguments: " + (structArrays ? "plain arrays (fast path)" : "ValueType"));
	}
	function xyz(v: any): number[] {
		return [v.handle.readFloat(), v.handle.add(4).readFloat(), v.handle.add(8).readFloat()];
	}

	function bindTo(m: any, obj: any): any {
		if (typeof m.bind === "function") return m.bind(obj);
		if (typeof m.withHolder === "function") return m.withHolder(obj);
		return null;
	}
	function typedOverload(klass: any, name: string): any {
		for (const m of klass.methods)
			if (m.name === name && m.parameterCount === 1 && m.parameters[0].type.name === "System.Type") return m;
		return null;
	}
	const _compStrategy: { [k: string]: number } = {};
	function componentCall(name: string, go: any, klass: any): any {
		const strategies: (() => any)[] = [
			() => { const m = go.method(name, 1); if (m.parameters[0].type.name !== "System.Type") throw 0; return m.invoke(klass.type.object); },
			() => { const b = bindTo(typedOverload(GameObject, name), go); if (!b) throw 0; return b.invoke(klass.type.object); },
			() => go.method(name, 0).inflate(klass).invoke(),
		];
		const known = _compStrategy[name];
		if (known !== undefined) {
			try { return strategies[known](); } catch (e) { errOnce(name + "(" + klass.name + ")", e); return null; }
		}
		for (let i = 0; i < strategies.length; i++) {
			try { const r = strategies[i](); if (r && !r.isNull()) { _compStrategy[name] = i; return r; } } catch {}
		}
		errOnce(name, "no calling style worked for " + klass.name);
		return null;
	}
	const getComp = (go: any, k: any) => componentCall("GetComponent", go, k);
	const addComp = (go: any, k: any) => componentCall("AddComponent", go, k);

	function newGO(name: string): any {
		try {
			const go = GameObject.new();
			try { go.method("set_name", 1).invoke(Il2Cpp.string(name)); } catch {}
			return keep(go);
		} catch (e) { errOnce("GameObject.new", e); }
		const go = GameObject.method("CreatePrimitive", 1).invoke(3);
		const r = getComp(go, Renderer); if (r) call(r, "set_enabled", false);
		if (Collider) destroy(getComp(go, Collider));
		return keep(go);
	}

	let menuShader: any = null, menuShaderName = "";
	let font: any = null;
	let fontVer = 0;
	let monoAdv = 0;
	let loadedFonts: { name: string; font: any }[] = [];
	let resReady = false;
	function initResources() {
		if (resReady) return;
		resReady = true;
		for (const sn of ["UI/Default", "Sprites/Default", "Hidden/Internal-Colored", "Unlit/Transparent", "Unlit/Color", "UI/Default Font", "GUI/Text Shader"]) {
			try { const s = Shader.method("Find").invoke(Il2Cpp.string(sn)); if (s && !s.isNull()) { menuShader = keep(s); menuShaderName = sn; log("shader: " + sn); break; } } catch {}
		}
		if (!menuShader) log("no unlit shader found - panels may render pink");
		try {
			const findAll = Resources.tryMethod ? Resources.tryMethod("FindObjectsOfTypeAll", 1) : null;
			if (findAll) {
				const arr = findAll.inflate ? findAll.inflate(Font).invoke() : findAll.invoke(Font.type.object);
				const n2 = arr ? arr.length : 0;
				for (let i = 0; i < n2; i++) {
					try {
						const f = arr.get(i);
						if (!f || f.isNull()) continue;
						const nm = String(f.method("get_name").invoke().content);
						if (!loadedFonts.some(x => x.name === nm)) loadedFonts.push({ name: nm, font: keep(f) });
					} catch {}
				}
			}
		} catch (e) { errOnce("font scan", e); }
		for (const pref of FONT_PREFERENCE) {
			const f = loadedFonts.find(x => x.name.toLowerCase() === pref.toLowerCase());
			if (f) { font = f.font; log("font: " + f.name); break; }
		}
		if (!font) for (const b of ["LegacyRuntime.ttf", "Arial.ttf"]) {
			try {
				const f = Resources.method("GetBuiltinResource", 1).inflate(Font).invoke(Il2Cpp.string(b));
				if (f && !f.isNull()) { font = keep(f); log("font: builtin " + b); break; }
			} catch {}
		}
		if (!font && loadedFonts.length) { font = loadedFonts[0].font; log("font: " + loadedFonts[0].name); }
		if (!font) log("no font found - text won't render");
		const fi = loadedFonts.findIndex(x => x.font === font);
		if (fi >= 0) selectFont(fi); else { monoAdv = 0; fontVer++; }
		if (menuShader) try { initShapes(); } catch (e) { errOnce("shapes", e); }
		try { appId = String(need(asmCore, "UnityEngine.Application").method("get_identifier").invoke().content); } catch { appId = "unknown app"; }
	}
	let appId = "";
	// fallback Unity font (used for the HUD, and for menu text if the pixel font can't be drawn)
	function selectFont(i: number) {
		const f = loadedFonts[i];
		if (!f) return;
		font = f.font; setFont.v = i; fontVer++;
		monoAdv = /proggy/i.test(f.name) ? 0.4375 : /mono|consol|courier/i.test(f.name) ? 0.6 : 0;
	}
	const SystemInfo = asmCore.tryClass("UnityEngine.SystemInfo");
	const batteryM = SystemInfo ? SystemInfo.tryMethod("get_batteryLevel", 0) : null;
	const OutlineCls = asmUI.tryClass("UnityEngine.UI.Outline");

	const ovr = { btn: null as any, one: 1, axis: null as any, index: 1, L: 1, R: 2, stick: null as any, thumb: 1 };
	function enumVal(cls: any, name: string, fb: number): number {
		try { const n = Number(cls.field(name).value); if (!isNaN(n)) return n; } catch {}
		return fb;
	}
	try {
		const OVRIn = findClassAnywhere("OVRInput");
		if (OVRIn) for (const m of OVRIn.methods) {
			if (m.name !== "Get" || m.parameterCount !== 2) continue;
			const t0: string = m.parameters[0].type.name;
			if (/(^|[.+\/])Button$/.test(t0) && !ovr.btn) {
				ovr.btn = m;
				ovr.one = enumVal(m.parameters[0].type.class, "One", 1);
				ovr.L   = enumVal(m.parameters[1].type.class, "LTouch", 1);
				ovr.R   = enumVal(m.parameters[1].type.class, "RTouch", 2);
			} else if (/(^|[.+\/])Axis2D$/.test(t0) && !ovr.stick) {
				ovr.stick = m;
				ovr.thumb = enumVal(m.parameters[0].type.class, "PrimaryThumbstick", 1);
			} else if (/(^|[.+\/])Axis1D$/.test(t0) && !ovr.axis) {
				ovr.axis  = m;
				ovr.index = enumVal(m.parameters[0].type.class, "PrimaryIndexTrigger", 1);
			}
		}
	} catch (e) { log("OVRInput setup err: " + e); }
	const ovrFails: { [k: string]: number } = { btn: 0, stick: 0, axis: 0 };
	function ovrFailed(k: "btn" | "stick" | "axis", e: any) {
		errOnce("OVRInput " + k, e);
		if (++ovrFails[k] >= 3) { (ovr as any)[k] = null; log("OVRInput " + k + " stopped answering - using the other inputs"); }
	}
	function ovrX(): boolean {
		if (!ovr.btn) return false;
		try { const v = !!ovr.btn.invoke(ovr.one, ovr.L); ovrFails.btn = 0; return v; } catch (e) { ovrFailed("btn", e); return false; }
	}
	function ovrRightStickY(): number {
		if (!ovr.stick) return 0;
		try { const v = ovr.stick.invoke(ovr.thumb, ovr.R); ovrFails.stick = 0; return v.handle.add(4).readFloat(); } catch (e) { ovrFailed("stick", e); return 0; }
	}
	function ovrRightTrigger(): number {
		if (!ovr.axis) return 0;
		try { const v = ovr.axis.invoke(ovr.index, ovr.R) as number; ovrFails.axis = 0; return v; } catch (e) { ovrFailed("axis", e); return 0; }
	}

	function asTransform(o: any): any {
		if (!o || o.isNull()) return null;
		return o.class.name === "Transform" ? o : o.method("get_transform", 0).invoke();
	}
	function readMember(obj: any, n: string): any {
		return n.startsWith("get_") ? obj.method(n, 0).invoke() : obj.field(n).value;
	}
	function staticTypeOverload(klass: any, name: string): any {
		for (const m of klass.methods)
			if (m.name === name && m.parameterCount === 1 && m.parameters[0].type.name === "System.Type") return m;
		return null;
	}
	const findOneM = staticTypeOverload(UEObject, "FindObjectOfType");
	const findAllM = staticTypeOverload(UEObject, "FindObjectsOfType");
	function objectsOf(klass: any): any[] {
		if (!findAllM || !klass) return [];
		try {
			const arr = findAllM.invoke(klass.type.object), out: any[] = [];
			for (let i = 0; i < arr.length; i++) { const o = arr.get(i); if (o && !o.isNull()) out.push(o); }
			return out;
		} catch (e) { errOnce("FindObjectsOfType", e); return []; }
	}
	function objectOf(klass: any): any {
		if (!klass) return null;
		if (findOneM) { try { const o = findOneM.invoke(klass.type.object); if (o && !o.isNull()) return o; } catch {} }
		return objectsOf(klass)[0] ?? null;
	}
	const nameOf = (o: any): string => { try { return String(o.method("get_name", 0).invoke().content); } catch { return ""; } };
	const posOf = (t: any): number[] | null => get3(t, "get_position");

	const OVRRigCls = findClassAnywhere("OVRCameraRig");
	const controllerClasses = CONTROLLER_COMPONENTS.map(findClassAnywhere).filter(k => !!k);
	const rig = { head: null as any, left: null as any, right: null as any, headSrc: "", handSrc: "", nextScan: 0 };
	let leftT: any = null, rightT: any = null;

	function sideOf(name: string): number {
		const n = name.toLowerCase();
		if (/left/.test(n) || /(^|[^a-z])l([^a-z]|$)/.test(n)) return -1;
		if (/right/.test(n) || /(^|[^a-z])r([^a-z]|$)/.test(n)) return 1;
		return 0;
	}
	function pairFrom(cands: { t: any; name: string; score: number }[], head: number[] | null, headRight: number[] | null): any[] | null {
		let best: any[] = [null, null], bestScore = [-1e9, -1e9];
		for (const c of cands) {
			const p = posOf(c.t);
			if (!p) continue;
			let side = sideOf(c.name), score = c.score;
			if (head) {
				const d = Math.hypot(p[0] - head[0], p[1] - head[1], p[2] - head[2]);
				if (d < 0.05 || d > 1.6) continue;
				score -= d;
				if (!side && headRight) side = ((p[0] - head[0]) * headRight[0] + (p[2] - head[2]) * headRight[2]) > 0 ? 1 : -1;
			}
			if (!side) continue;
			const i = side < 0 ? 0 : 1;
			if (score > bestScore[i]) { bestScore[i] = score; best[i] = c.t; }
		}
		return best[0] && best[1] && !best[0].handle.equals(best[1].handle) ? best : null;
	}
	function findHead(): any {
		if (OVRRigCls) {
			const inst = objectOf(OVRRigCls);
			if (inst) for (const n of ["get_centerEyeAnchor", "centerEyeAnchor"]) {
				try { const t = asTransform(readMember(inst, n)); if (t) { rig.headSrc = "OVRCameraRig"; return t; } } catch {}
			}
		}
		if (Camera) {
			try { const c = Camera.method("get_main", 0).invoke(); if (c && !c.isNull()) { rig.headSrc = "Camera.main"; return c.method("get_transform", 0).invoke(); } } catch {}
			const cams = objectsOf(Camera);
			const named = cams.find(c => /eye|head|center|main|player/i.test(nameOf(c))) ?? cams[0];
			if (named) { rig.headSrc = "camera '" + nameOf(named) + "'"; return named.method("get_transform", 0).invoke(); }
		}
		return null;
	}
	function findHands(head: any): any[] | null {
		const hp = head ? posOf(head) : null;
		let hr: number[] | null = null;
		try { if (head) hr = xyz(head.method("get_right", 0).invoke()); } catch {}
		if (OVRRigCls) {
			const inst = objectOf(OVRRigCls);
			if (inst) for (const [l, r] of [["get_leftHandAnchor", "get_rightHandAnchor"], ["leftHandAnchor", "rightHandAnchor"]]) {
				try {
					const lt = asTransform(readMember(inst, l)), rt = asTransform(readMember(inst, r));
					if (lt && rt) { rig.handSrc = "OVRCameraRig anchors"; return [lt, rt]; }
				} catch {}
			}
		}
		for (const k of controllerClasses) {
			const cands = objectsOf(k).filter(o => !isRemote(o)).map(o => { try { const t = asTransform(o); return { t, name: nameOf(t), score: 5 }; } catch { return null; } })
				.filter(c => !!c) as { t: any; name: string; score: number }[];
			const pair = pairFrom(cands, hp, hr);
			if (pair) { rig.handSrc = k.name + " components"; return pair; }
		}
		if (PlayerCls) {
			const inst = objectOf(PlayerCls);
			if (inst) for (const [l, r] of HAND_MEMBERS) {
				try {
					const lt = asTransform(readMember(inst, l)), rt = asTransform(readMember(inst, r));
					if (lt && rt) { rig.handSrc = PlayerCls.name + "." + l.replace(/^get_/, ""); return [lt, rt]; }
				} catch {}
			}
		}
		const want = /(hand|controller|anchor|palm|wrist)/i, skip = /(bone|finger|thumb|index|middle|ring|pinky|mesh|model|visual|render|collider|ik|target|ui|canvas|grab|offset|attach|hint|pole|joint|tip|ray|line|pointer)/i;
		const cands: { t: any; name: string; score: number }[] = [];
		let pool: any[] = [];
		const rigRoot = head ? call(head, "get_root") : null;
		if (rigRoot && !rigRoot.isNull()) pool = childTransforms(rigRoot);
		if (!pool.length) pool = objectsOf(TransformCls).slice(0, 4000);
		for (const t of pool) {
			const name = nameOf(t);
			if (!name || !want.test(name) || skip.test(name)) continue;
			const score = (/controller/i.test(name) ? 5 : 0) + (/\b(left|right|l_|r_)/i.test(name) ? 3 : 0)
				+ (/hand/i.test(name) ? 2 : 0) + (/palm|wrist/i.test(name) ? 2 : 0) + (/anchor/i.test(name) ? 1 : 0);
			cands.push({ t, name, score });
		}
		const pair = pairFrom(cands, hp, hr);
		if (pair) { rig.handSrc = "name scan (" + nameOf(pair[0]) + " / " + nameOf(pair[1]) + ")"; return pair; }
		return null;
	}
	function isRemote(o: any): boolean {
		try { if (o.method("get_IsMine", 0).invoke() === false) return true; } catch {}
		try { if (o.field("IsMine").value === false) return true; } catch {}
		return false;
	}
	function childTransforms(root: any): any[] {
		const collect = (arr: any): any[] => {
			const out: any[] = [];
			try { const n = arr ? arr.length : 0; for (let i = 0; i < n && i < 3000; i++) { const t = arr.get(i); if (t && !t.isNull()) out.push(t); } } catch {}
			return out;
		};
		try { const m = TransformCls.method("GetComponentsInChildren", 2); const b = bindTo(m, root); if (b) { const r = collect(b.invoke(TransformCls.type.object, true)); if (r.length) return r; } } catch {}
		try { const g = TransformCls.method("GetComponentsInChildren", 1); if (g && g.inflate) { const b = bindTo(g.inflate(TransformCls), root); if (b) { const r = collect(b.invoke(true)); if (r.length) return r; } } } catch {}
		try { const g = TransformCls.method("GetComponentsInChildren", 0); if (g && g.inflate) { const b = bindTo(g.inflate(TransformCls), root); if (b) { const r = collect(b.invoke()); if (r.length) return r; } } } catch {}
		try { const m = TransformCls.method("GetComponentsInChildren", 1); const b = bindTo(m, root); if (b) { const r = collect(b.invoke(TransformCls.type.object)); if (r.length) return r; } } catch {}
		return [];
	}

	const HVRInputsCls = findClassAnywhere("HurricaneVR.Framework.ControllerInput.HVRPlayerInputs");
	const hvr = { inputs: null as any, left: null as any, right: null as any, next: 0, off: {} as { [k: string]: number } };
	function hvrReady(): boolean {
		if (!HVRInputsCls) return false;
		if (hvr.inputs && alive(hvr.inputs) && alive(hvr.left) && alive(hvr.right)) return true;
		hvr.inputs = hvr.left = hvr.right = null;
		const now = Date.now();
		if (now < hvr.next) return false;
		hvr.next = now + 2000;
		for (const o of objectsOf(HVRInputsCls)) {
			if (isRemote(o)) continue;
			const l = call(o, "get_LeftController"), r = call(o, "get_RightController");
			if (l && !l.isNull() && r && !r.isNull()) {
				hvr.inputs = keep(o); hvr.left = keep(l); hvr.right = keep(r);
				log("HurricaneVR input found");
				return true;
			}
		}
		return false;
	}
	function hvrRead(c: any, name: string, kind: "bool" | "float" | "y"): number | null {
		let off = hvr.off[name];
		if (off === undefined) {
			off = -1;
			for (const fn of [name, "<" + name + ">k__BackingField"]) {
				try { const f = c.class.field(fn); if (!f.isStatic) { off = f.offset; break; } } catch {}
			}
			hvr.off[name] = off;
		}
		try {
			if (off > 0) { const p = c.handle.add(off); return kind === "bool" ? p.readU8() : kind === "float" ? p.readFloat() : p.add(4).readFloat(); }
			let v: any;
			try { v = c.field(name).value; } catch { v = call(c, "get_" + name); }
			if (v === null || v === undefined) return null;
			return kind === "y" ? v.handle.add(4).readFloat() : Number(v);
		} catch { return null; }
	}
	const hvrX = (): boolean => hvrReady() && !!hvrRead(hvr.left, "PrimaryButton", "bool");
	const hvrTrigger = (): number => (hvrReady() && hvrRead(hvr.right, "Trigger", "float")) || 0;
	const hvrStickY = (): number => (hvrReady() && hvrRead(hvr.right, "JoystickAxis", "y")) || 0;

	function updateRig() {
		if (rig.head && !alive(rig.head)) {
			rig.head = null;
			sceneQuietUntil = Date.now() + 1200;
			log("scene change - menu paused for a moment");
		}
		if (rig.left && (!alive(rig.left) || !alive(rig.right))) rig.left = rig.right = null;
		const now = Date.now();
		if ((!rig.head || !rig.left) && now >= rig.nextScan) {
			rig.nextScan = now + 3000;
			const hadHands = !!rig.left;
			if (!rig.head) { const h = findHead(); if (h) { rig.head = keep(h); log("head: " + rig.headSrc); } }
			if (!rig.left) {
				const hands = findHands(rig.head);
				if (hands) { rig.left = keep(hands[0]); rig.right = keep(hands[1]); log("hands: " + rig.handSrc); }
				else if (!hadHands && !rig.handSrc) { rig.handSrc = "none"; log("no hands found yet (retrying every 3s) - pointer falls back to gaze"); }
			}
		}
		leftT = rig.left; rightT = rig.right;
	}
	function headT(): any { return rig.head ?? leftT; }
	function headPose(withUp: boolean = false): { p: number[]; f: number[]; u: number[] } | null {
		const t = headT();
		if (!t) return null;
		const p = get3(t, "get_position"), f = get3(t, "get_forward");
		if (!p || !f) return null;
		return { p, f, u: withUp ? (get3(t, "get_up") ?? [0, 1, 0]) : [0, 1, 0] };
	}

	const LegacyInput = Il2Cpp.domain.tryAssembly("UnityEngine.InputLegacyModule")?.image?.tryClass("UnityEngine.Input") ?? null;
	const legacyGetKey = LegacyInput ? LegacyInput.methods.find((m: any) => m.name === "GetKey" && m.parameterCount === 1 && /KeyCode$/.test(m.parameters[0].type.name)) ?? null : null;
	let legacyOK: boolean | null = legacyGetKey ? null : false;
	const KEY_A = 330, KEY_X = 332;

	const asmXR = Il2Cpp.domain.tryAssembly("UnityEngine.XRModule")?.image ?? Il2Cpp.domain.tryAssembly("UnityEngine.VRModule")?.image ?? null;
	const InputDevicesCls = asmXR ? asmXR.tryClass("UnityEngine.XR.InputDevices") : null;
	const CommonUsagesCls = asmXR ? asmXR.tryClass("UnityEngine.XR.CommonUsages") : null;
	let xrReady = false, xrGetDevice: any = null, xrTryBool: any = null, xrTryFloat: any = null;
	let usageTrigBtn: any = null, usagePrimBtn: any = null, usageSecBtn: any = null, usageTrig: any = null;
	try {
		if (InputDevicesCls && CommonUsagesCls) {
			xrGetDevice = InputDevicesCls.method("GetDeviceAtXRNode", 1);
			for (const m of InputDevicesCls.methods) {
				if (m.name !== "GetDeviceAtXRNode") continue;
			}
			const getUsage = (n: string) => { try { return CommonUsagesCls.method("get_" + n, 0).invoke(); } catch { return null; } };
			usageTrigBtn = getUsage("triggerButton"); usagePrimBtn = getUsage("primaryButton");
			usageSecBtn = getUsage("secondaryButton"); usageTrig = getUsage("trigger");
			xrReady = !!(xrGetDevice && (usageTrigBtn || usagePrimBtn));
			if (xrReady) log("XR input: InputDevices ready (new Input System)");
		}
	} catch (e) { xrReady = false; }
	const xrDevs: { [node: number]: { dev: any; m: any; at: number } } = {};
	const xrOut = Memory.alloc(8);
	function xrDevice(node: number): { dev: any; m: any; at: number } | null {
		if (!xrReady) return null;
		const now = Date.now(), c = xrDevs[node];
		if (c && now - c.at < 1000) return c;
		try {
			const dev = xrGetDevice.invoke(node);
			const m = dev && dev.method ? dev.method("TryGetFeatureValue", 2) : null;
			return xrDevs[node] = { dev, m, at: now };
		} catch { delete xrDevs[node]; return null; }
	}
	function xrButton(node: number, usage: any): boolean {
		if (!xrReady || !usage) return false;
		const c = xrDevice(node);
		if (!c || !c.m) return false;
		try {
			xrOut.writeU8(0);
			const ok = c.m.invoke(usage, xrOut);
			return !!ok && xrOut.readU8() !== 0;
		} catch { delete xrDevs[node]; return false; }
	}
	function legacyKey(code: number): boolean {
		if (!legacyGetKey || legacyOK === false) return false;
		try { const v = !!legacyGetKey.invoke(code); legacyOK = true; return v; }
		catch (e) { legacyOK = false; log("legacy input unavailable (game uses the new Input System): " + e); return false; }
	}
	const legacyGetAxis = LegacyInput ? LegacyInput.methods.find((m: any) => m.name === "GetAxis" && m.parameterCount === 1) ?? null : null;
	let legacyAxisOK: boolean | null = legacyGetAxis ? null : false;
	const axisNames = new Map<string, any>();
	const axisName = (n: string) => axisNames.get(n) ?? (axisNames.set(n, keep(Il2Cpp.string(n))), axisNames.get(n));
	function legacyStickY(): number {
		if (!legacyGetAxis || legacyAxisOK === false) return 0;
		for (const name of ["Vertical", "RVerticalAxis", "Oculus_CrossPlatform_SecondaryThumbstickVertical"]) {
			try { const v = legacyGetAxis.invoke(axisName(name)) as number; legacyAxisOK = true; if (Math.abs(v) > 0.2) return v; }
			catch { legacyAxisOK = false; return 0; }
		}
		return 0;
	}
	function legacyTrigger(): number {
		if (!legacyGetAxis || legacyAxisOK === false) return 0;
		for (const name of ["Oculus_CrossPlatform_SecondaryIndexTrigger", "Oculus_CrossPlatform_PrimaryIndexTrigger", "RIndexTrigger", "Fire1", "Submit"]) {
			try { const v = legacyGetAxis.invoke(axisName(name)) as number; if (Math.abs(v) > 0.01) return v; } catch { return 0; }
		}
		return 0;
	}

	const add = (a: number[], b: number[]) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
	const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
	const mul = (a: number[], s: number) => [a[0] * s, a[1] * s, a[2] * s];
	const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const len = (a: number[]) => Math.sqrt(dot(a, a));
	const norm = (a: number[]) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
	const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x;
	function quatFromBasis(r: number[], u: number[], f: number[]): number[] {
		const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = f[0], m12 = f[1], m22 = f[2];
		const tr = m00 + m11 + m22;
		if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
		if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
		if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
		const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
	}
	function basisFacing(f: number[]): { r: number[]; u: number[]; f: number[] } {
		f = norm(f);
		let r = cross([0, 1, 0], f);
		if (len(r) < 1e-3) r = [1, 0, 0];
		r = norm(r);
		return { r, u: cross(f, r), f };
	}

	const THEMES: { [name: string]: { [k: string]: number[] } } = {
		ImGuiDark: {
			Text: [1, 1, 1, 1], TextDisabled: [0.50, 0.50, 0.50, 1], TextOnActive: [1, 1, 1, 1],
			WindowBg: [0.06, 0.06, 0.06, 0.94], Pattern: [0.26, 0.59, 0.98, 0.10], PopupBg: [0.08, 0.08, 0.08, 0.94], Border: [0.43, 0.43, 0.50, 0.50],
			TitleBg: [0.04, 0.04, 0.04, 1], TitleBgActive: [0.16, 0.29, 0.48, 1], MenuBarBg: [0.14, 0.14, 0.14, 1],
			RowBg: [1, 1, 1, 0.03], RowHover: [0.26, 0.59, 0.98, 0.20],
			FrameBg: [0.16, 0.29, 0.48, 0.54], FrameBgHovered: [0.26, 0.59, 0.98, 0.40], FrameBgActive: [0.26, 0.59, 0.98, 0.67],
			Check: [0.26, 0.59, 0.98, 1], CheckMark: [0.26, 0.59, 0.98, 1],
			SliderFill: [0.24, 0.52, 0.88, 0.60], SliderFillActive: [0.26, 0.59, 0.98, 0.80], SliderGrab: [0.24, 0.52, 0.88, 1], SliderGrabActive: [0.26, 0.59, 0.98, 1],
			Button: [0.26, 0.59, 0.98, 0.40], ButtonHovered: [0.26, 0.59, 0.98, 1], ButtonActive: [0.06, 0.53, 0.98, 1],
			Header: [0.26, 0.59, 0.98, 0.31], HeaderHovered: [0.26, 0.59, 0.98, 0.80], HeaderActive: [0.26, 0.59, 0.98, 1],
			Separator: [0.43, 0.43, 0.50, 0.50], Tab: [0.18, 0.35, 0.58, 0.86], TabHovered: [0.26, 0.59, 0.98, 0.80], TabActive: [0.20, 0.41, 0.68, 1],
			PlotHistogram: [0.90, 0.70, 0, 1], Cursor: [1, 1, 1, 1], Laser: [0.26, 0.59, 0.98, 0.7], Accent: [0.26, 0.59, 0.98, 1],
			Grip: [0.26, 0.59, 0.98, 0.20], GripHovered: [0.26, 0.59, 0.98, 0.67], GripActive: [0.26, 0.59, 0.98, 0.95],
			ModalDim: [0.80, 0.80, 0.80, 0.35], Discord: [0.35, 0.4, 0.95, 0.9], DiscordHovered: [0.45, 0.5, 1, 1],
			ScrollbarBg: [0.02, 0.02, 0.02, 0.53], ScrollbarGrab: [0.31, 0.31, 0.31, 1], ScrollbarGrabHovered: [0.41, 0.41, 0.41, 1], ScrollbarGrabActive: [0.51, 0.51, 0.51, 1],
			TableHeaderBg: [0.19, 0.19, 0.20, 1], TableBorderStrong: [0.31, 0.31, 0.35, 1], TableBorderLight: [0.23, 0.23, 0.25, 1], TableRowBgAlt: [1, 1, 1, 0.06],
			ListRow: [0.16, 0.29, 0.48, 0.30], ListRowAlt: [0.16, 0.29, 0.48, 0.45], NoticeTitle: [1, 0.80, 0.40, 1], NoticeBorder: [1, 0.78, 0.40, 0.75],
		},
		Skire: {
			Text: [0.92, 0.91, 0.95, 1], TextDisabled: [0.60, 0.57, 0.68, 1], TextOnActive: [0.84, 0.74, 1, 1], HeaderText: [0.80, 0.68, 1, 1],
			WindowBg: [0.035, 0.028, 0.055, 0.80], Pattern: [1, 1, 1, 0.85], PopupBg: [0.10, 0.08, 0.15, 0.97], Border: [0.46, 0.41, 0.62, 0.55],
			TitleBg: [0.06, 0.05, 0.09, 0.9], TitleBgActive: [0.10, 0.08, 0.15, 0.95],
			RowBg: [0.36, 0.31, 0.48, 0.30], RowHover: [0.46, 0.40, 0.62, 0.50],
			FrameBg: [0.36, 0.31, 0.48, 0.62], FrameBgHovered: [0.45, 0.39, 0.60, 0.72], FrameBgActive: [0.53, 0.47, 0.70, 0.80],
			Check: [0.74, 0.62, 1, 1], CheckMark: [0.74, 0.62, 1, 1],
			SliderFill: [0.55, 0.50, 0.72, 0.9], SliderFillActive: [0.70, 0.64, 0.88, 1], SliderGrab: [0.60, 0.55, 0.78, 1], SliderGrabActive: [0.76, 0.70, 0.95, 1],
			Button: [0.52, 0.48, 0.64, 0.85], ButtonHovered: [0.62, 0.57, 0.76, 0.92], ButtonActive: [0.72, 0.66, 0.88, 1],
			Header: [0.40, 0.34, 0.54, 0.66], HeaderHovered: [0.48, 0.42, 0.64, 0.80], HeaderActive: [0.56, 0.50, 0.72, 0.90],
			Separator: [0.46, 0.41, 0.62, 0.50], Tab: [0.36, 0.31, 0.48, 0.72], TabHovered: [0.50, 0.44, 0.66, 0.85], TabActive: [0.56, 0.50, 0.70, 0.90],
			PlotHistogram: [0.74, 0.62, 1, 0.9], Cursor: [0.95, 0.92, 1, 1], Laser: [0.70, 0.55, 0.95, 0.7], Accent: [0.80, 0.70, 1, 1],
			Grip: [0.56, 0.50, 0.72, 0.35], GripHovered: [0.62, 0.57, 0.80, 0.7], GripActive: [0.72, 0.66, 0.90, 0.95],
			ModalDim: [0.02, 0.01, 0.04, 0.6], Discord: [0.35, 0.4, 0.95, 0.9], DiscordHovered: [0.45, 0.5, 1, 1],
			ListRow: [0.36, 0.31, 0.48, 0.42], ListRowAlt: [0.44, 0.39, 0.58, 0.42],
			NoticeTitle: [1, 0.80, 0.40, 1], NoticeBorder: [1, 0.78, 0.40, 0.75], TabOverline: [0.80, 0.74, 0.96, 1],
		},
		Purple: {
			Text: [0.86, 0.83, 0.95, 1], TextDisabled: [0.62, 0.58, 0.75, 0.85], TextOnActive: [1, 1, 1, 1],
			WindowBg: [0.10, 0.07, 0.16, 0.92], Pattern: [0.62, 0.45, 0.95, 0.30], PopupBg: [0.12, 0.08, 0.20, 0.98], Border: [0.5, 0.42, 0.75, 0.45],
			TitleBg: [0.09, 0.06, 0.15, 0.97], TitleBgActive: [0.13, 0.09, 0.22, 0.99],
			RowBg: [0.16, 0.12, 0.26, 0.55], RowHover: [0.30, 0.22, 0.45, 0.7],
			FrameBg: [0.18, 0.13, 0.30, 0.85], FrameBgHovered: [0.28, 0.20, 0.44, 0.9], FrameBgActive: [0.36, 0.26, 0.55, 0.95],
			Check: [0.72, 0.60, 1, 1], CheckMark: [0.78, 0.66, 1, 1],
			SliderFill: [0.48, 0.36, 0.80, 0.8], SliderFillActive: [0.62, 0.48, 0.95, 0.95], SliderGrab: [0.75, 0.62, 1, 1], SliderGrabActive: [0.86, 0.76, 1, 1],
			Button: [0.30, 0.22, 0.48, 0.85], ButtonHovered: [0.44, 0.32, 0.66, 0.95], ButtonActive: [0.58, 0.44, 0.85, 1],
			Header: [0.26, 0.19, 0.42, 0.75], HeaderHovered: [0.40, 0.30, 0.60, 0.9], HeaderActive: [0.54, 0.40, 0.80, 1],
			Separator: [0.6, 0.5, 0.85, 0.28], Tab: [0.16, 0.11, 0.26, 0.9], TabHovered: [0.34, 0.25, 0.52, 0.92], TabActive: [0.46, 0.36, 0.68, 0.98],
			PlotHistogram: [0.72, 0.60, 1, 0.9], Cursor: [0.95, 0.92, 1, 1], Laser: [0.62, 0.45, 0.95, 0.7], Accent: [0.78, 0.66, 1, 1],
			Grip: [0.7, 0.6, 0.95, 0.4], GripHovered: [0.7, 0.6, 0.95, 0.8], GripActive: [0.86, 0.78, 1, 1],
			ModalDim: [0.02, 0.01, 0.05, 0.6], Discord: [0.35, 0.4, 0.95, 0.9], DiscordHovered: [0.45, 0.5, 1, 1],
		},
		Crimson: {
			Text: [1, 0.95, 0.96, 1], TextDisabled: [0.95, 0.7, 0.75, 0.85], TextOnActive: [0.22, 0.02, 0.06, 1],
			WindowBg: [0.45, 0.08, 0.15, 0.84], Pattern: [1, 0.58, 0.66, 0.34], PopupBg: [0.24, 0.03, 0.08, 0.97], Border: [1, 0.5, 0.6, 0.55],
			TitleBg: [0.2, 0.02, 0.06, 0.95], TitleBgActive: [0.28, 0.03, 0.08, 0.98],
			RowBg: [0.12, 0.01, 0.04, 0.42], RowHover: [0.5, 0.07, 0.16, 0.62],
			FrameBg: [0.1, 0.01, 0.03, 0.72], FrameBgHovered: [0.32, 0.04, 0.1, 0.8], FrameBgActive: [0.5, 0.08, 0.16, 0.9],
			Check: [0.42, 0.98, 0.48, 1], CheckMark: [0.42, 0.98, 0.48, 1],
			SliderFill: [0.93, 0.32, 0.44, 0.75], SliderFillActive: [1, 0.45, 0.56, 0.95], SliderGrab: [1, 0.6, 0.68, 1], SliderGrabActive: [1, 0.75, 0.8, 1],
			Button: [0.6, 0.1, 0.2, 0.8], ButtonHovered: [0.85, 0.2, 0.32, 0.95], ButtonActive: [1, 0.32, 0.44, 1],
			Header: [0.55, 0.09, 0.18, 0.7], HeaderHovered: [0.78, 0.17, 0.29, 0.9], HeaderActive: [0.95, 0.27, 0.4, 1],
			Separator: [1, 0.6, 0.68, 0.25], Tab: [0.16, 0.02, 0.05, 0.82], TabHovered: [0.55, 0.1, 0.2, 0.9], TabActive: [0.96, 0.7, 0.75, 0.97],
			PlotHistogram: [0.42, 0.98, 0.48, 0.9], Cursor: [1, 1, 1, 1], Laser: [1, 0.4, 0.5, 0.7], Accent: [1, 0.6, 0.7, 1],
			Grip: [1, 0.62, 0.7, 0.4], GripHovered: [1, 0.62, 0.7, 0.8], GripActive: [1, 0.8, 0.85, 1],
			ModalDim: [0.05, 0, 0.02, 0.6], Discord: [0.35, 0.4, 0.95, 0.9], DiscordHovered: [0.45, 0.5, 1, 1],
		},
		Dark: {
			Text: [1, 1, 1, 1], TextDisabled: [0.5, 0.5, 0.5, 1], TextOnActive: [1, 1, 1, 1],
			WindowBg: [0.06, 0.06, 0.06, 0.94], Pattern: [0.26, 0.59, 0.98, 0.12], PopupBg: [0.08, 0.08, 0.08, 0.96], Border: [0.43, 0.43, 0.5, 0.5],
			TitleBg: [0.04, 0.04, 0.04, 1], TitleBgActive: [0.16, 0.29, 0.48, 1],
			RowBg: [1, 1, 1, 0.03], RowHover: [0.26, 0.59, 0.98, 0.2],
			FrameBg: [0.16, 0.29, 0.48, 0.54], FrameBgHovered: [0.26, 0.59, 0.98, 0.4], FrameBgActive: [0.26, 0.59, 0.98, 0.67],
			Check: [0.26, 0.59, 0.98, 1], CheckMark: [0.26, 0.59, 0.98, 1],
			SliderFill: [0.26, 0.59, 0.98, 0.45], SliderFillActive: [0.26, 0.59, 0.98, 0.7], SliderGrab: [0.24, 0.52, 0.88, 1], SliderGrabActive: [0.26, 0.59, 0.98, 1],
			Button: [0.26, 0.59, 0.98, 0.4], ButtonHovered: [0.26, 0.59, 0.98, 1], ButtonActive: [0.06, 0.53, 0.98, 1],
			Header: [0.26, 0.59, 0.98, 0.31], HeaderHovered: [0.26, 0.59, 0.98, 0.8], HeaderActive: [0.26, 0.59, 0.98, 1],
			Separator: [0.43, 0.43, 0.5, 0.5], Tab: [0.18, 0.35, 0.58, 0.86], TabHovered: [0.26, 0.59, 0.98, 0.8], TabActive: [0.2, 0.41, 0.68, 1],
			PlotHistogram: [0.9, 0.7, 0, 1], Cursor: [1, 1, 1, 1], Laser: [0.26, 0.59, 0.98, 0.7], Accent: [0.26, 0.59, 0.98, 1],
			Grip: [0.26, 0.59, 0.98, 0.2], GripHovered: [0.26, 0.59, 0.98, 0.67], GripActive: [0.26, 0.59, 0.98, 0.95],
			ModalDim: [0, 0, 0, 0.6], Discord: [0.35, 0.4, 0.95, 0.9], DiscordHovered: [0.45, 0.5, 1, 1],
		},
	};
	const THEME_NAMES = Object.keys(THEMES);
	const style = {
		scale: UI_SCALE * MENU_SIZE / 100, width: WINDOW_WIDTH, titleH: 30, pad: 14, spacingX: 10, spacingY: 8,
		frameH: 38, framePadX: 14, fontSize: 24, grabW: 7, tabH: 59, tabPadX: 28, itemW: 0.636,
		rows: ROW_LAYOUT, rowH: 38, rowGap: 3, labelFrac: 0.42, tabsFill: false, opacity: 1, rounding: ROUNDING,
		sidebar: SIDEBAR_TABS, sidebarW: SIDEBAR_WIDTH,
		wrist: WRIST_MENU, onTop: ALWAYS_ON_TOP, stabilize: STABILIZE,
		spin: SPIRAL_SPIN,
		pageMode: PAGE_HEIGHT > 0 ? 0 : 1, pageH: PAGE_HEIGHT > 0 ? PAGE_HEIGHT : 470,
		colors: {} as { [k: string]: number[] },
	};
	const C = style.colors;
	function applyTheme(name: string) { const t = THEMES[name] ?? THEMES.Skire; for (const k in t) C[k] = t[k]; }
	applyTheme(THEME);
	const fade = (c: number[], m: number) => [c[0], c[1], c[2], c[3] * m];

	const CREATE_BUDGET = 16;
	const ALIGN_LEFT = 3, ALIGN_CENTER = 4, ALIGN_RIGHT = 5;
	const L_BG = 0, L_ROW = 1, L_FRAME = 2, L_FILL = 3, L_POPUP = 4, L_POPUPROW = 5, L_MODAL = 6, L_CURSOR = 7;
	const Q_PATTERN = 2981, Q_LASER = 2997;
	const TEX_FILL = 0, TEX_RING = 1, TEX_TRI = 2;
	const ALL_CORNERS = 15, TOP_CORNERS = 3, BOTTOM_CORNERS = 12;
	const winRadius = () => style.rounding * 2;

	// two-arm archimedean spiral: thin anti-aliased lines with a faint glow, dimmer toward the edges.
	// Built a few rows per frame (patternStep) so loading never stalls the game. With two arms the
	// pattern is symmetric under a half turn, so each computed row also fills its mirror row.
	const PAT_N = 768, PAT_ARMS = 2, PAT_TURNS = 14, PAT_POW = 0.66;
	let patternBytes: Uint8Array | null = null, patRow = 0;
	function patternStep(budgetMs: number): boolean {
		if (patRow >= PAT_N / 2) return true;
		if (!patternBytes) patternBytes = new Uint8Array(PAT_N * PAT_N * 4);
		const TAU = Math.PI * 2, half = PAT_N / 2, px = patternBytes, until = Date.now() + budgetMs;
		do {
			const j = patRow++, jm = PAT_N - 1 - j, dy = j / (PAT_N - 1) - 0.5;
			for (let i = 0; i < PAT_N; i++) {
				const dx = i / (PAT_N - 1) - 0.5, rn = Math.sqrt(dx * dx + dy * dy) * 2;
				let a = 0, cr = 190, cg = 165, cb = 250;
				if (rn < 1) {
					const ph = PAT_TURNS * Math.pow(rn, PAT_POW) + PAT_ARMS * Math.atan2(dy, dx) / TAU;
					const slope = PAT_TURNS * PAT_POW * Math.pow(Math.max(rn, 0.002), PAT_POW - 1);
					const dpx = Math.abs(ph - Math.round(ph)) / slope * half;
					const line = Math.min(1, Math.max(0, 0.85 - dpx) + 0.12 * Math.exp(-(dpx * dpx) / 4));
					a = line * (0.5 + 0.5 * Math.pow(1 - rn, 0.8)) * Math.min(1, rn * 30) * Math.min(1, (1 - rn) * 12);
					const t = Math.min(1, rn * 1.6);
					cr = Math.round(236 + (212 - 236) * t); cg = Math.round(120 + (196 - 120) * t); cb = Math.round(255 + (255 - 255) * t);
				}
				const v = Math.min(255, Math.round(a * 255)), o = (j * PAT_N + i) * 4, om = (jm * PAT_N + (PAT_N - 1 - i)) * 4;
				px[o] = px[om] = cr; px[o + 1] = px[om + 1] = cg; px[o + 2] = px[om + 2] = cb;
				px[o + 3] = px[om + 3] = v;
			}
		} while (patRow < PAT_N / 2 && Date.now() < until);
		if (patRow >= PAT_N / 2) patternStars(px);
		return patRow >= PAT_N / 2;
	}
	// small soft star dots scattered over the disc (fixed seed, so they're the same every run)
	function patternStars(px: Uint8Array) {
		let seed = 1337;
		const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
		for (let n = 0; n < 110; n++) {
			const rr = Math.sqrt(rnd()) * 0.47 * PAT_N, th = rnd() * Math.PI * 2;
			const cx = PAT_N / 2 + Math.cos(th) * rr, cy = PAT_N / 2 + Math.sin(th) * rr;
			const size = 0.5 + rnd() * 0.8, bright = 0.35 + rnd() * 0.5, tint = rnd() < 0.4;
			for (let y = Math.floor(cy - size - 1); y <= Math.ceil(cy + size + 1); y++) for (let x = Math.floor(cx - size - 1); x <= Math.ceil(cx + size + 1); x++) {
				if (x < 0 || y < 0 || x >= PAT_N || y >= PAT_N) continue;
				const f = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / (size + 0.6)) * bright;
				if (f <= 0) continue;
				const o = (y * PAT_N + x) * 4;
				px[o] = Math.round(px[o] + (255 - px[o]) * f);
				px[o + 1] = Math.round(px[o + 1] + ((tint ? 200 : 255) - px[o + 1]) * f);
				px[o + 2] = Math.round(px[o + 2] + (255 - px[o + 2]) * f);
				px[o + 3] = Math.max(px[o + 3], Math.round(255 * f));
			}
		}
	}

	const CIRC_N = 64;
	const circleBytes = new Uint8Array(CIRC_N * CIRC_N * 4);
	{
		const c = (CIRC_N - 1) / 2, R0 = CIRC_N / 2 - 1;
		for (let j = 0; j < CIRC_N; j++) for (let i = 0; i < CIRC_N; i++) {
			const d = Math.hypot(i - c, j - c), o = (j * CIRC_N + i) * 4;
			circleBytes[o] = circleBytes[o + 1] = circleBytes[o + 2] = 255;
			circleBytes[o + 3] = Math.round(255 * Math.min(1, Math.max(0, R0 - d + 0.5)));
		}
	}

	const ringBytes = new Uint8Array(CIRC_N * CIRC_N * 4);
	{
		const c = (CIRC_N - 1) / 2, R0 = CIRC_N / 2 - 1, Rin = R0 - 4;
		for (let j = 0; j < CIRC_N; j++) for (let i = 0; i < CIRC_N; i++) {
			const d = Math.hypot(i - c, j - c), o = (j * CIRC_N + i) * 4;
			const a = Math.min(1, Math.max(0, R0 - d + 0.5)) * Math.min(1, Math.max(0, d - Rin + 0.5));
			ringBytes[o] = ringBytes[o + 1] = ringBytes[o + 2] = 255;
			ringBytes[o + 3] = Math.round(255 * a);
		}
	}

	// down-pointing triangle (rotated for right-pointing), ImGui-style arrow; row 0 is the bottom of the texture
	const triBytes = new Uint8Array(CIRC_N * CIRC_N * 4);
	{
		const SS = 4, top = 0.2, apex = 0.84, half = 0.42;
		for (let j = 0; j < CIRC_N; j++) for (let i = 0; i < CIRC_N; i++) {
			let hit = 0;
			for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
				const x = (i + (si + 0.5) / SS) / CIRC_N, y = (j + (sj + 0.5) / SS) / CIRC_N;
				if (y >= top && y <= apex && Math.abs(x - 0.5) <= half * (apex - y) / (apex - top)) hit++;
			}
			const o = ((CIRC_N - 1 - j) * CIRC_N + i) * 4;
			triBytes[o] = triBytes[o + 1] = triBytes[o + 2] = 255;
			triBytes[o + 3] = Math.round(255 * hit / (SS * SS));
		}
	}

	// ProggyClean (Dear ImGui's default font) as a 1-bit glyph atlas: ASCII 32..126, 16 per row, 8x16 cells,
	// each glyph 7 px wide and 14 px tall (baseline at 10). The menu draws text itself from this, so it never
	// depends on the game being able to load a font.
	const GLYPH_TEX = 128, GLYPH_ADV = 7, GLYPH_H = 14, GLYPH_EM = 16;
	const GLYPH_ATLAS = "AAAAAAAAAAAAAAAAAAAAAAAAFAAAAAAIEAQAAAAAACAACBQoCCIMCAgIAAAAAAAgAAgUKDwVEggICAAAAAAAEAAIAH4KFRIABBAICAAAABAACAAUCgpMAAQQKggAAAAIAAgAFBwoUgAEEBw+AD4ACAAIAD8oVCIABBAqCAAAAAQAAAAKKFQiAAQQCAgEAAQEAAgACh4iXAAICAAABAAEAgAAAAAIAAAACAgAAAQAAAIAAAAAAAAAABAEAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHAgcHCA+GD4cHAAAAAAAHCIMIiIwAgQgIiIAAAAAACIiCiAgKAICECIiCAQwAAYgKggQGCQeHhAcIggEDH4YECoICCAiICIIIjwAAAMAYAgiCAQgfiAiCCIgAAAMfhgIIggCIiAiIgQiEAgEMAAGABw+PhwgHBwEHAwIBAAAAAgAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwYHjgePj44QhwcQgJjRhgiGCJEIgICREIIECICY0YkWSQiAkICAgJCCBASAlVKQlUkPgJCHh4CfggQCgJVSkJVPEICQgICckIIEA4CSVJCOUJCAkICAkJCCBASAklSQgJCQkQiAgJEQggQIgJBYiQ8Qj44Hj4COEIcDkI+QWIYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHAIcCAAeGB48f0JBQUJBfgQCEAgAIiQiQghCQUlCQUAEBBAUACJCIgIIQiJJJCIgBAQQFAAiQiIMCEIiVRgUEAQIECIAHkIeMAhCFFUYCAgECBAiAAJCEkAIQhQ2JAgEBBAQAAACJCJCCEIIIkIIAgQQEAAAAlhCPAg8CCJCCH4EIBAAAABAAAAAAAAAAAAABCAQAH8AAAAAAAAAAAAAABwAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAIAIAA4AAIIEAIMAAAACAACACAABAACAAACCAAAAAAAAgAgAAQAAgAAAggAAAAAHB4cPBwePB4MGCIINx4cACAiIiIiBCIiCBASCEkiIgA8IgIiPgQiIggQCghJIiIAIiICIgIEIiIIEA4ISSIiACIiIiIiBCIiCBASCEkiIgA8Hhw8HAQ8IggQIghJIhwAAAAAAAAAIAAAEAAAAAAAAAAAAAAAACAAAA4AAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwCAYAAAAAAAAEAAAAAAAACAgIAAAAAAAABAAAAAAAAAgICAAAHjwaPDwiIkEiIj4ICAgAACIiJgIEIiJJFCIgCAgITgAiIgIMBCIUSQgiEAYIMDkAIiICEAQiFFUIIggICAgAACIiAiAEIgg2FCIECAgIAAAePAIeODwIIiI8PggICAAAAiAAAAAAAAAAIAAICAgAAAIgAAAAAAAAACAAMAgGAAACIAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
	function glyphAtlasBytes(): Uint8Array {
		const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", lut = new Uint8Array(128);
		for (let i = 0; i < 64; i++) lut[A.charCodeAt(i)] = i;
		const src = GLYPH_ATLAS.replace(/=+$/, ""), bits = new Uint8Array(GLYPH_TEX * GLYPH_TEX / 8);
		let o = 0;
		for (let i = 0; i < src.length; i += 4) {
			const n = (lut[src.charCodeAt(i)] << 18) | (lut[src.charCodeAt(i + 1)] << 12) | ((lut[src.charCodeAt(i + 2)] || 0) << 6) | (lut[src.charCodeAt(i + 3)] || 0);
			if (o < bits.length) bits[o++] = (n >> 16) & 255;
			if (o < bits.length) bits[o++] = (n >> 8) & 255;
			if (o < bits.length) bits[o++] = n & 255;
		}
		const out = new Uint8Array(GLYPH_TEX * GLYPH_TEX * 4);
		for (let y = 0; y < GLYPH_TEX; y++) for (let x = 0; x < GLYPH_TEX; x++) {
			const on = (bits[(y * GLYPH_TEX + x) >> 3] >> (x & 7)) & 1, o4 = ((GLYPH_TEX - 1 - y) * GLYPH_TEX + x) * 4;
			out[o4] = out[o4 + 1] = out[o4 + 2] = 255;
			out[o4 + 3] = on ? 255 : 0;
		}
		return out;
	}
	const plainText = (s: string) => s.replace(/<\/?(color|b|i|size)[^>]*>/g, "");
	// quads for one line of text in glyph pixels: x from 0 to 7*n, y centred on 0 (+7 top, -7 bottom)
	function glyphQuads(s: string): { verts: number[]; uvs: number[]; tris: number[] } {
		const verts: number[] = [], uvs: number[] = [], tris: number[] = [];
		let x = 0;
		for (const ch of s) {
			let code = ch.charCodeAt(0);
			if (code < 32 || code > 126) code = 63;
			if (code !== 32) {
				const gi = code - 32, gx = (gi % 16) * 8, gy = Math.floor(gi / 16) * 16, T = GLYPH_TEX;
				const u0 = gx / T, u1 = (gx + GLYPH_ADV) / T, v0 = 1 - gy / T, v1 = 1 - (gy + GLYPH_H) / T;
				const base = verts.length / 3, h = GLYPH_H / 2;
				verts.push(x, h, 0, x + GLYPH_ADV, h, 0, x, -h, 0, x + GLYPH_ADV, -h, 0);
				uvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
				tris.push(base, base + 1, base + 3, base, base + 3, base + 2);
			}
			x += GLYPH_ADV;
		}
		return { verts, uvs, tris };
	}
	const glyphOn = ref(PIXEL_FONT);
	const glyphText = () => glyphOn.v && !!glyphTex && rectMode === "mesh";

	interface RCmd { x: number; y: number; w: number; h: number; c: number[]; l: number; rot?: number; rad?: number; corners?: number; tex?: number; }
	interface TCmd { x: number; y: number; w: number; h: number; s: string; c: number[]; a: number; l: number; fs?: number; }
	interface Rect { x: number; y: number; w: number; h: number; }
	interface Win {
		title: string; order: number; hud: boolean; shown?: boolean; lastP?: number[]; lastQ?: number[];
		root: any; rootT: any; canvas: any; canvasT: any; rootOn: boolean; pattern: any;
		buckets: any[]; rpool: any[][]; tpool: any[][]; gpool: any[][];
		clipOn: boolean; clipTop: number; clipBot: number; scroll: number; scrollTarget: number; sbVisible: boolean;
		P: number[]; r: number[]; u: number[]; f: number[]; q: number[]; poseDirty: boolean; appliedScale: number;
		W: number; H: number; hitH: number; collapsed: boolean; placed: boolean;
		visible: boolean; wasVisible: boolean;
		rc: RCmd[]; tc: TCmd[]; rb?: RCmd[][]; tb?: TCmd[][]; cursorEl?: any;
		cy: number; rowY: number; rowH: number; lastX: number; lastW: number; sameLine: boolean; indent: number; sideOff?: number;
		popup: Rect | null; popupNext: Rect | null;
		grip: { hov: boolean; held: boolean };
		follow?: string;
		flags?: WinFlags;
	}
	interface WinFlags {
		noTitle?: boolean; follow?: string; noCollapse?: boolean; noMove?: boolean; noResize?: boolean; noBackground?: boolean;
		noScrollbar?: boolean; noNav?: boolean; unsaved?: boolean; width?: number;
	}

	const wins = new Map<string, Win>();
	let cur: Win | null = null;
	let budget = CREATE_BUDGET;

	const io = { rayO: [0, 0, 0], rayD: [0, 0, 1], hasRay: false, down: false, pressed: false, released: false, open: false, justOpened: false, scroll: 0 };
	let mouseWin: Win | null = null, mouseX = -1, mouseY = -1, mouseT = 0;
	let activeId = "", activeWin: Win | null = null;
	let dragWin: Win | null = null, dragT = 0, dragLX = 0, dragLY = 0;
	let openPopup: string | null = null;
	const openHeaders = new Map<string, boolean>();
	const tabSel = new Map<string, string>();
	const tabCount = new Map<string, number>();
	const tabNext = new Map<string, string>();
	let bar: { id: string; y: number; nx: number; h: number; n: number; contentY: number; pageH: number;
		side?: boolean; sideX?: number; sideY?: number; sideW?: number; topY?: number; textSum?: number;
		widths?: number[]; ids?: string[]; scrolling?: boolean; first?: number; last?: number; pad?: number; stripW?: number; area?: boolean } | null = null;
	const tabTextSum = new Map<string, number>();
	// horizontal tab scrolling: last frame's tab text widths + ids, the first visible tab, and thumbstick carry-over
	const tabWidths = new Map<string, number[]>(), tabIds = new Map<string, string[]>(), tabFirst = new Map<string, number>();
	let tabStickAcc = 0;
	const TAB_MIN_PAD = 12;
	const tabArrowW = () => style.tabH;
	const sliderIds = new Set<string>();
	let scrollDrag: { win: Win; y: number; start: number; on: boolean } | null = null;
	let sbGrab = 0;
	const isDragWidget = (id: string) => sliderIds.has(id) || /##(resize|title|sb|collapse|close|discord)$/.test(id) || id.startsWith("##modal");
	let resizeStart: { scale: number; mx: number; my: number } | null = null;
	let modal: { id: string; win: string; title: string; body: string[]; yes: string; no: string; onYes: () => void } | null = null;
	function confirm(title: string, body: string[], yes: string, onYes: () => void, no: string = "Cancel") {
		const win = cur ? cur.title : MENU_TITLE;
		modal = { id: "##modal:" + title, win, title, body, yes, no, onYes };
		openPopup = modal.id;
	}
	function openUrl(url: string): boolean {
		try { need(asmCore, "UnityEngine.Application").method("OpenURL", 1).invoke(Il2Cpp.string(url)); log("opened " + url); return true; }
		catch (e) { errOnce("OpenURL", e); return false; }
	}
	let measuring = false;
	let fps = 0, lastMs = Date.now();
	const lastMouse = { x: -1, y: -1 };
	let clickCount = 0;

	function newWin(title: string): Win {
		return {
			title, order: wins.size, hud: false, root: null, rootT: null, canvas: null, canvasT: null, rootOn: false, pattern: null,
			buckets: [], rpool: [], tpool: [], gpool: [], clipOn: false, clipTop: 0, clipBot: 0, scroll: 0, scrollTarget: 0, sbVisible: false,
			P: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], q: [0, 0, 0, 1], poseDirty: true, appliedScale: 0,
			W: style.width, H: 200, hitH: 200, collapsed: false, placed: false, visible: false, wasVisible: false,
			rc: [], tc: [], cy: 0, rowY: 0, rowH: 0, lastX: 0, lastW: 0, sameLine: false, indent: 0,
			popup: null, popupNext: null, grip: { hov: false, held: false },
		};
	}

	function faceAt(w: Win, at: number[], viewer: number[]) {
		const b = basisFacing(sub(at, viewer));
		w.r = b.r; w.u = b.u; w.f = b.f; w.q = quatFromBasis(b.r, b.u, b.f);
	}
	function winCenter(w: Win): number[] {
		return add(add(w.P, mul(w.r, w.W * style.scale / 2)), mul(w.u, -w.H * style.scale / 2));
	}
	class OneEuro {
		private x: number[] | null = null;
		private dx = [0, 0, 0];
		private t = 0;
		constructor(private minCutoff: number, private beta: number, private dCutoff: number = 1) {}
		reset() { this.x = null; }
		filter(v: number[], nowMs: number): number[] {
			const x = this.x;
			if (!x) { this.x = [v[0], v[1], v[2]]; this.t = nowMs; return [v[0], v[1], v[2]]; }
			const dt = (nowMs - this.t) / 1000;
			if (dt <= 0) return [x[0], x[1], x[2]];
			this.t = nowMs;
			const ad = 1 / (1 + 1 / (2 * Math.PI * this.dCutoff * dt)), dx = this.dx;
			for (let i = 0; i < 3; i++) dx[i] += ad * ((v[i] - x[i]) / dt - dx[i]);
			const fc = this.minCutoff + this.beta * Math.sqrt(dx[0] * dx[0] + dx[1] * dx[1] + dx[2] * dx[2]);
			const ax = 1 / (1 + 1 / (2 * Math.PI * fc * dt));
			for (let i = 0; i < 3; i++) x[i] += ax * (v[i] - x[i]);
			return [x[0], x[1], x[2]];
		}
	}
	const wristPosF = new OneEuro(1.0, 8), wristDirF = new OneEuro(0.5, 3);
	const rayPosF = new OneEuro(2.5, 12), rayDirF = new OneEuro(2.5, 12);
	let lateAt = 0;
	const lateActive = () => Date.now() - lateAt < 250;

	const isWrist = (w: Win) => style.wrist && w.order === 0 && !w.hud;
	function anchorWrist(w: Win): boolean {
		if (!leftT) return false;
		const hand = get3(leftT, "get_position");
		const hp = hand ? headPose() : null;
		if (!hand || !hp) return false;
		const head = hp.p;
		const toFace = [head[0] - hand[0], 0, head[2] - hand[2]];
		const away = len(toFace) < 1e-3 ? [0, 0, 1] : mul(norm(toFace), -1);
		const right = norm(cross([0, 1, 0], away));
		const Wm = w.W * style.scale, Hm = w.H * style.scale;
		let center = add(add(hand, mul(right, WRIST_OFFSET[0])), add([0, WRIST_OFFSET[1] + Hm / 2, 0], mul(away, WRIST_OFFSET[2])));
		let facing = norm(sub(center, head));
		if (style.stabilize) {
			const now = Date.now();
			center = wristPosF.filter(center, now);
			facing = norm(wristDirF.filter(facing, now));
		}
		const b = basisFacing(facing);
		w.r = b.r; w.u = b.u; w.f = b.f; w.q = quatFromBasis(b.r, b.u, b.f);
		w.P = add(sub(center, mul(w.r, Wm / 2)), mul(w.u, Hm / 2));
		w.placed = true; w.poseDirty = true;
		return true;
	}
	// a window with `follow` (the keyboard) hangs just below the window it follows, facing the same way
	function followWin(w: Win): boolean {
		const m = w.follow ? wins.get(w.follow) : null;
		if (!m || !m.placed) return false;
		w.r = m.r.slice(); w.u = m.u.slice(); w.f = m.f.slice(); w.q = m.q.slice();
		w.P = add(add(m.P, mul(m.u, -(m.H + 14) * style.scale)), mul(m.r, (m.W - w.W) / 2 * style.scale));
		w.placed = true; w.poseDirty = true;
		return true;
	}
	function place(w: Win): boolean {
		if (w.follow) return followWin(w);
		if (isWrist(w)) return anchorWrist(w);
		const hp = headPose();
		if (!hp) return false;
		let fwd = [hp.f[0], 0, hp.f[2]];
		fwd = len(fwd) < 0.2 ? norm(hp.f) : norm(fwd);
		const right = norm(cross([0, 1, 0], fwd));
		const Wm = w.W * style.scale, Hm = w.H * style.scale;
		const center = add(add(hp.p, mul(fwd, SPAWN_DISTANCE + Wm * 0.35)), add(mul(right, w.order * (Wm + 0.05)), [0, -0.08, 0]));
		faceAt(w, center, hp.p);
		w.P = add(sub(center, mul(w.r, Wm / 2)), mul(w.u, Hm / 2));
		w.placed = true; w.poseDirty = true;
		return true;
	}
	function outOfView(w: Win): boolean {
		const hp = headPose();
		if (!hp) return false;
		const d = sub(winCenter(w), hp.p);
		return len(d) > 1.8 || dot(norm(d), norm(hp.f)) < 0.35;
	}

	function project(w: Win, bounded: boolean): { t: number; x: number; y: number } | null {
		const denom = dot(io.rayD, w.f);
		if (denom < 1e-4) return null;
		const t = dot(sub(w.P, io.rayO), w.f) / denom;
		if (t <= 0) return null;
		const rel = sub(add(io.rayO, mul(io.rayD, t)), w.P);
		const x = dot(rel, w.r) / style.scale, y = -dot(rel, w.u) / style.scale;
		if (bounded && (x < 0 || y < 0 || x > w.W || y > w.hitH)) return null;
		return { t, x, y };
	}

	function newFrame(inp: { rayO: number[] | null; rayD: number[] | null; down: boolean; open: boolean; scroll: number }) {
		io.scroll = inp.open ? inp.scroll : 0;
		const now = Date.now();
		const dt = Math.max(1, now - lastMs); lastMs = now;
		fps = fps * 0.9 + (1000 / dt) * 0.1;

		io.justOpened = inp.open && !io.open;
		io.open = inp.open;
		io.hasRay = !!(inp.rayO && inp.rayD);
		if (inp.rayO && inp.rayD) { io.rayO = inp.rayO; io.rayD = norm(inp.rayD); }
		const down = inp.down && io.hasRay && io.open;
		io.pressed = down && !io.down;
		io.released = !down && io.down;
		if (down && !io.down) clickCount++;
		io.down = down;

		if (!io.open) { activeId = ""; activeWin = null; dragWin = null; openPopup = null; }
		if (io.justOpened) for (const w of wins.values()) if (w.placed && !isWrist(w) && outOfView(w)) place(w);

		if (dragWin && io.down) {
			const hit = add(io.rayO, mul(io.rayD, dragT));
			const hp = headPose();
			if (hp) faceAt(dragWin, hit, hp.p);
			dragWin.P = add(sub(hit, mul(dragWin.r, dragLX * style.scale)), mul(dragWin.u, dragLY * style.scale));
			dragWin.poseDirty = true;
		}

		lastMouse.x = mouseX; lastMouse.y = mouseY;
		mouseWin = null; mouseX = mouseY = -1; mouseT = 0;
		if (!io.hasRay || !io.open) return;
		if (activeWin && activeWin.wasVisible) {
			const p = project(activeWin, false);
			if (p) { mouseWin = activeWin; mouseX = p.x; mouseY = p.y; mouseT = p.t; }
			return;
		}
		let best: { t: number; x: number; y: number } | null = null;
		for (const w of wins.values()) {
			if (!w.wasVisible || !w.placed) continue;
			const p = project(w, true);
			if (p && (!best || p.t < best.t)) { best = p; mouseWin = w; }
		}
		if (best) { mouseX = best.x; mouseY = best.y; mouseT = best.t; }
	}

	function R(x: number, y: number, w: number, h: number, c: number[], l: number, rot: number = 0, rad: number = 0,
	           corners: number = ALL_CORNERS, tex: number = TEX_FILL) {
		if (!cur || measuring || w <= 0 || h <= 0) return;
		const win = cur;
		if (win.clipOn && l < L_POPUP) {
			if (rot || tex === TEX_TRI) { const cy = y + h / 2; if (cy < win.clipTop || cy > win.clipBot) return; }
			else {
				let y0 = y, y1 = y + h;
				if (y1 <= win.clipTop || y0 >= win.clipBot) return;
				if (y0 < win.clipTop) { y0 = win.clipTop; corners &= ~TOP_CORNERS; }
				if (y1 > win.clipBot) { y1 = win.clipBot; corners &= ~BOTTOM_CORNERS; }
				y = y0; h = y1 - y0;
				if (h < 0.5) return;
			}
		}
		win.rc.push({ x, y, w, h, c, l, rot, rad, corners, tex });
	}
	function RR(x: number, y: number, w: number, h: number, c: number[], l: number, k: number = 1, corners: number = ALL_CORNERS) {
		R(x, y, w, h, c, l, 0, style.rounding * k, corners);
	}
	function T(x: number, y: number, w: number, h: number, s: string, c: number[], a: number, l: number, fs?: number) {
		if (!cur || measuring || !s) return;
		const win = cur;
		if (win.clipOn && l < L_POPUP) {
			const vis = (Math.min(y + h, win.clipBot) - Math.max(y, win.clipTop)) / h;
			if (vis <= 0.45) return;
			if (vis < 1) c = fade(c, (vis - 0.45) / 0.55);
		}
		win.tc.push({ x, y, w, h, s, c, a, l, fs });
	}
	function textW(s: string, fs: number = style.fontSize): number {
		const adv = glyphText() ? GLYPH_ADV / GLYPH_EM : monoAdv;
		if (adv > 0) { let n = 0; for (const _ of s) n++; return Math.ceil(n * adv * fs); }
		let w = 0;
		for (const ch of s) {
			w += " il.,:;'|!".includes(ch) ? 0.3 : "mwMW@".includes(ch) ? 0.85
			   : ch >= "A" && ch <= "Z" ? 0.66 : ch >= "0" && ch <= "9" ? 0.56 : 0.52;
		}
		return Math.ceil(w * fs);
	}
	function labelId(label: string): [string, string] {
		const k = label.indexOf("###");
		if (k >= 0) return [label.slice(0, k), (cur ? cur.title : "") + "/" + label.slice(k + 3)];
		const i = label.indexOf("##");
		return [i >= 0 ? label.slice(0, i) : label, (cur ? cur.title : "") + "/" + label];
	}
	function itemWidth(): number {
		if (!cur) return 80;
		return Math.max(80, Math.min(Math.round(cur.W * style.itemW), fullW() - 40));
	}
	function fullW(): number {
		if (!cur) return 0;
		const side = (cur.sideOff ?? 0);
		return cur.W - style.pad * 2 - cur.indent - side - (cur.clipOn && cur.sbVisible ? 14 : 0);
	}
	function item(w: number, h: number, gap: number = style.spacingY): [number, number] {
		const win = cur!;
		let x: number, y: number;
		if (win.sameLine) {
			x = win.lastX + win.lastW + style.spacingX; y = win.rowY;
			win.rowH = Math.max(win.rowH, h); win.sameLine = false;
		} else {
			x = style.pad + win.indent + (win.sideOff ?? 0); y = win.cy;
			win.rowY = y; win.rowH = h;
		}
		win.cy = win.rowY + win.rowH + gap;
		win.lastX = x; win.lastW = w;
		return [x, win.clipOn ? y - Math.round(win.scroll) : y];
	}
	function inRect(px: number, py: number, r: Rect | null): boolean {
		return !!r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
	}
	function underPopup(id: string): boolean {
		const win = cur!;
		return !!(win.popup && openPopup && !id.startsWith(openPopup) && inRect(mouseX, mouseY, win.popup));
	}
	function behavior(id: string, x: number, y: number, w: number, h: number) {
		if (measuring) return { hov: false, held: false, clicked: false };
		const win = cur!;
		const clipped = win.clipOn && !(openPopup && id.startsWith(openPopup)) && (mouseY < win.clipTop || mouseY >= win.clipBot);
		const hov = mouseWin === win && !clipped && !underPopup(id) && (activeId === "" || activeId === id) && inRect(mouseX, mouseY, { x, y, w, h });
		if (hov && io.pressed && activeId === "") { activeId = id; activeWin = win; }
		const held = activeId === id && io.down;
		const clicked = activeId === id && io.released && hov;
		return { hov, held, clicked };
	}

	function row(id: string, label: string, hitWholeRow: boolean) {
		const fw = fullW(), h = style.rowH;
		const [x, y] = item(fw, h, style.rowGap);
		const b = hitWholeRow ? behavior(id, x, y, fw, h) : { hov: false, held: false, clicked: false };
		const lit = b.hov || (mouseWin === cur && !underPopup(id) && activeId === "" && inRect(mouseX, mouseY, { x, y, w: fw, h }));
		RR(x, y, fw, h, lit ? C.RowHover : C.RowBg, L_ROW);
		const lw = Math.floor(fw * style.labelFrac);
		T(x + 12, y, lw - 12, h, label, C.Text, ALIGN_LEFT, L_FRAME);
		return { x, y, w: fw, h, cx: x + lw, cw: fw - lw - 10, b };
	}
	function line(ax: number, ay: number, bx: number, by: number, t: number, c: number[], l: number) {
		const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
		R((ax + bx) / 2 - (L + t) / 2, (ay + by) / 2 - t / 2, L + t, t, c, l, Math.atan2(dy, dx) * 180 / Math.PI, t / 2);
	}
	function tickMark(x: number, y: number, s: number, c: number[]) {
		const t = Math.max(2.5, s * 0.14);
		line(x + s * 0.2, y + s * 0.52, x + s * 0.42, y + s * 0.74, t, c, L_FILL);
		line(x + s * 0.42, y + s * 0.74, x + s * 0.82, y + s * 0.26, t, c, L_FILL);
	}
	// dir 0 = pointing down, 1 = pointing right, 2 = pointing left
	function arrow(x: number, y: number, s: number, dir: number, c: number[], l: number = L_FILL) {
		if (rectMode === "mesh" && roundOK && triTex && quadMesh) { R(x, y, s, s, c, l, dir === 1 ? -90 : dir === 2 ? 90 : 0, 0, ALL_CORNERS, TEX_TRI); return; }
		const n = 5, step = s * 0.64 / n;
		for (let k = 0; k < n; k++) {
			const len = s * 0.84 * (1 - k / n);
			if (dir === 1) R(x + s * 0.2 + k * step, y + (s - len) / 2, step + 0.5, len, c, l);
			else if (dir === 2) R(x + s * 0.8 - (k + 1) * step, y + (s - len) / 2, step + 0.5, len, c, l);
			else R(x + (s - len) / 2, y + s * 0.2 + k * step, len, step + 0.5, c, l);
		}
	}
	const arrowSize = () => Math.round(style.fontSize * 0.5);
	const lineH = () => Math.round(style.fontSize * 0.8125) + 6;
	function fitTail(s: string, w: number): string {
		while (s.length > 1 && textW(s) > w) s = s.slice(1);
		return s;
	}
	function measure(fn: () => void): number {
		const savedCur = cur, savedBar = bar;
		const m = newWin("__measure");
		m.W = savedCur ? savedCur.W : style.width; m.indent = savedCur ? savedCur.indent : 0;
		cur = m; bar = null; measuring = true;
		try { fn(); } catch {}
		measuring = false; cur = savedCur; bar = savedBar;
		return m.cy;
	}
	function setMenuScale(sc: number) {
		style.scale = Math.min(UI_SCALE * 3, Math.max(UI_SCALE * 0.4, sc));
		setSize.v = Math.round(style.scale / UI_SCALE * 100);
	}

	let menuFps = 0, menuFpsAt = 0;
	function begin(title: string, open?: { v: boolean }, flags?: WinFlags): boolean {
		if (open && !open.v) return false;
		let w = wins.get(title);
		if (!w) { w = newWin(title); wins.set(title, w); }
		cur = w;
		w.flags = flags ?? {};
		w.visible = true; w.W = flags && flags.width ? flags.width : style.width;
		w.rc.length = 0; w.tc.length = 0;
		if (flags && flags.follow) w.follow = flags.follow;
		if (!w.placed) place(w);
		if (flags && flags.noTitle) {
			w.grip = { hov: false, held: false }; w.collapsed = false;
			w.cy = style.pad; w.rowY = w.cy; w.rowH = 0; w.sameLine = false; w.indent = 0; w.lastX = 0; w.lastW = 0;
			return true;
		}

		const th = style.titleH, classic = CLASSIC_TITLE, noCollapse = !!(flags && flags.noCollapse);
		if (classic || noCollapse) w.collapsed = false;
		const arrowB = classic || noCollapse ? { hov: false, held: false, clicked: false } : behavior(title + "/##collapse", 0, 0, th, th);
		if (arrowB.clicked) w.collapsed = !w.collapsed;
		let closeW = 0;
		if (open) {
			closeW = th;
			const cb = behavior(title + "/##close", w.W - th, 0, th, th);
			if (cb.hov) RR(w.W - th + 4, 4, th - 8, th - 8, cb.held ? C.ButtonActive : C.ButtonHovered, L_FILL);
			T(w.W - th, 0, th, th, "X", C.Text, ALIGN_CENTER, L_FRAME);
			if (cb.clicked) open.v = false;
			if (flags && flags.unsaved) { const d = Math.round(th * 0.28); R(w.W - th - d - 6, (th - d) / 2, d, d, C.Text, L_FILL, 0, d / 2); closeW += d + 8; }
		} else if (flags && flags.unsaved) {
			const d = Math.round(th * 0.28); closeW = d + 16; R(w.W - d - 10, (th - d) / 2, d, d, C.Text, L_FILL, 0, d / 2);
		}
		const titleW = textW(title);
		let discordW = 0;
		if (w.order === 0 && DISCORD_URL && TITLE_DISCORD && !classic) {
			discordW = textW("Discord") + 22;
			const dx = th + titleW + 12, dh = th - 8;
			const db = behavior(title + "/##discord", dx, 4, discordW, dh);
			RR(dx, 4, discordW, dh, db.hov || db.held ? C.DiscordHovered : C.Discord, L_FILL);
			T(dx, 4, discordW, dh, "Discord", C.Text, ALIGN_CENTER, L_FRAME);
			if (db.clicked) {
				confirm("Open Discord?", ["This opens " + DISCORD_URL.replace("https://", ""), "in your browser. The game will go to the background."],
					"Open", () => {
						if (openUrl(DISCORD_URL)) notify("Opening Discord in your browser");
						else notify("Couldn't open a browser here - " + DISCORD_URL.replace("https://", ""), 10);
					});
			}
			discordW += 12;
		}
		const tbx = classic ? 0 : th + titleW + 12 + discordW;
		const tb = behavior(title + "/##title", tbx, 0, w.W - tbx - closeW, th);
		if (tb.hov && io.pressed && activeId === title + "/##title" && !isWrist(w) && !(flags && flags.noMove)) {
			dragWin = w; dragT = mouseT; dragLX = mouseX; dragLY = mouseY;
		}
		const focused = mouseWin === w || dragWin === w;
		const fpsLine = TITLE_FPS && w.order === 0 && !w.collapsed;
		const cellH = Math.round(14 * style.fontSize / 16);
		if (classic) {
			const tTop = Math.round(cellH * 0.857), fTop = tTop + Math.round(cellH * 1.43);
			T(style.pad + 3, tTop, w.W - style.pad * 2 - closeW, cellH, title, C.Text, ALIGN_LEFT, L_FRAME);
			if (fpsLine) {
				const now = Date.now();
				if (now - menuFpsAt >= 500) { menuFpsAt = now; menuFps = fps; }
				T(style.pad + 3, fTop, 400, cellH, "FPS: " + menuFps.toFixed(1), C.Text, ALIGN_LEFT, L_FRAME);
			}
		} else {
			RR(0, 0, w.W, th, focused ? C.TitleBgActive : C.TitleBg, L_FRAME, 2, w.collapsed ? ALL_CORNERS : TOP_CORNERS);
			const tx = noCollapse ? style.pad : th;
			if (!noCollapse) {
				if (arrowB.hov) RR(4, 4, th - 8, th - 8, C.ButtonHovered, L_FILL);
				const as = arrowSize();
				arrow((th - as) / 2, (th - as) / 2, as, w.collapsed ? 1 : 0, C.Text);
			}
			T(tx, 0, titleW + 8, th, title, C.Text, ALIGN_LEFT, L_FRAME);
			if (MENU_VERSION) T(w.W - closeW - 90, 0, 80, th, MENU_VERSION, C.TextDisabled, ALIGN_RIGHT, L_FRAME);
			if (fpsLine) {
				const fpsC = fps >= 65 ? [0.33, 1, 0.4, 1] : fps >= 45 ? [1, 0.85, 0.29, 1] : [1, 0.33, 0.4, 1];
				T(th, th - 2, 160, 18, "FPS: " + fps.toFixed(1), fpsC, ALIGN_LEFT, L_FRAME, style.fontSize - 2);
			}
		}

		w.grip = { hov: false, held: false };
		if (!w.collapsed && !(flags && flags.noResize)) {
			const gs = 22, gid = title + "/##resize";
			const gb = behavior(gid, w.W - gs, w.H - gs, gs, gs);
			if (gb.hov && io.pressed && activeId === gid) resizeStart = { scale: style.scale, mx: mouseX * style.scale, my: mouseY * style.scale };
			if (gb.held && resizeStart && mouseWin === w) {
				const mx = mouseX * style.scale, my = mouseY * style.scale;
				const d0 = resizeStart.mx * resizeStart.mx + resizeStart.my * resizeStart.my;
				if (d0 > 1e-6) setMenuScale(resizeStart.scale * (mx * resizeStart.mx + my * resizeStart.my) / d0);
			}
			w.grip = { hov: gb.hov, held: gb.held };
		}

		const fpsPad = fpsLine ? (classic ? lineH() - 4 : 16) : 0;
		w.cy = classic ? Math.round(cellH * 0.857) + Math.round(cellH * (fpsLine ? 1.24 + 1.62 : 1.62)) : th + fpsPad + style.pad; w.rowY = w.cy; w.rowH = 0; w.sameLine = false; w.indent = 0; w.lastX = 0; w.lastW = 0;
		return !w.collapsed;
	}

	function end() {
		const w = cur;
		if (!w) return;
		w.H = w.collapsed ? style.titleH : Math.max(style.titleH + style.pad * 2, w.cy - style.spacingY + style.pad);
		if (modal && openPopup !== modal.id) modal = null;
		if (modal && modal.win === w.title) drawModal(w);
		w.popup = w.popupNext; w.popupNext = null;
		w.hitH = w.popup ? Math.max(w.H, w.popup.y + w.popup.h) : w.H;
		const wr = winRadius();
		const noBg = !!(w.flags && w.flags.noBackground);
		if (!noBg) R(0, 0, w.W, w.H, fade(C.WindowBg, style.opacity), L_BG, 0, wr);
		if (noBg) {}
		else if (wr >= 10) R(0, 0, w.W, w.H, C.Border, L_FILL, 0, wr, ALL_CORNERS, TEX_RING);
		else {
			const bt = 1.5;
			R(0, 0, w.W, bt, C.Border, L_FILL); R(0, w.H - bt, w.W, bt, C.Border, L_FILL);
			R(0, bt, bt, w.H - bt * 2, C.Border, L_FILL); R(w.W - bt, bt, bt, w.H - bt * 2, C.Border, L_FILL);
		}
		if (!w.collapsed && !w.follow && !(w.flags && w.flags.noResize)) {
			const gc = w.grip.held ? C.GripActive : w.grip.hov ? C.GripHovered : C.Grip;
			for (let k = 1; k <= 3; k++) line(w.W - 4 - k * 6, w.H - 4, w.W - 4, w.H - 4 - k * 6, 2.5, gc, L_FILL);
		}
		cur = null;
	}

	function drawModal(w: Win) {
		const m = modal!;
		w.popupNext = { x: 0, y: 0, w: w.W, h: w.H };
		R(0, 0, w.W, w.H, C.ModalDim, L_POPUP, 0, winRadius());
		const lh = style.fontSize + 8, bw = Math.min(520, w.W - 80);
		const bh = 16 + lh + 8 + m.body.length * lh + 14 + style.frameH + 16;
		const bx = (w.W - bw) / 2, by = Math.max(style.titleH + 8, (w.H - bh) / 2);
		RR(bx, by, bw, bh, C.PopupBg, L_POPUPROW, 1.6);
		R(bx, by, bw, bh, C.Border, L_MODAL, 0, style.rounding * 1.6, ALL_CORNERS, TEX_RING);
		let y = by + 16;
		T(bx + 18, y, bw - 36, lh, m.title, C.Accent, ALIGN_LEFT, L_MODAL, style.fontSize + 2); y += lh + 8;
		for (const line of m.body) { T(bx + 18, y, bw - 36, lh, line, C.Text, ALIGN_LEFT, L_MODAL); y += lh; }
		y += 14;
		const btnW = 120, gap = 10;
		const yesX = bx + bw - 18 - btnW, noX = yesX - gap - btnW;
		const nb = behavior(m.id + "/no", noX, y, btnW, style.frameH), yb = behavior(m.id + "/yes", yesX, y, btnW, style.frameH);
		RR(noX, y, btnW, style.frameH, nb.held ? C.FrameBgActive : nb.hov ? C.FrameBgHovered : C.FrameBg, L_MODAL);
		RR(yesX, y, btnW, style.frameH, yb.held ? C.ButtonActive : yb.hov ? C.ButtonHovered : C.Button, L_MODAL);
		T(noX, y, btnW, style.frameH, m.no, C.Text, ALIGN_CENTER, L_MODAL);
		T(yesX, y, btnW, style.frameH, m.yes, C.Text, ALIGN_CENTER, L_MODAL);
		if (nb.clicked) { modal = null; openPopup = null; }
		if (yb.clicked) { const f = m.onYes; modal = null; openPopup = null; try { f(); } catch (e) { errOnce("confirm", e); } }
	}

	function text(s: string, c: number[] = C.Text) {
		const h = lineH();
		const [x, y] = item(textW(s), h);
		T(x + (style.rows ? 12 : 0), y, Math.max(textW(s), fullW()), h, s, c, ALIGN_LEFT, L_FRAME);
	}

	function button(label: string, width?: number): boolean {
		const [disp, id] = labelId(label);
		const bw = width ?? textW(disp) + style.framePadX * 2;
		let x: number, y: number, bh: number;
		if (style.rows) {
			const joined = cur!.sameLine;
			[x, y] = item(bw, style.rowH, style.rowGap);
			if (!joined) RR(x, y, fullW(), style.rowH, C.RowBg, L_ROW);
			bh = style.frameH;
			y += (style.rowH - bh) / 2;
			if (!joined) x += 6;
		} else {
			bh = style.frameH;
			[x, y] = item(bw, bh);
		}
		const b = behavior(id, x, y, bw, bh);
		RR(x, y, bw, bh, b.held ? C.ButtonActive : b.hov ? C.ButtonHovered : C.Button, L_FRAME);
		T(x, y, bw, bh, disp, C.Text, ALIGN_CENTER, L_FRAME);
		return b.clicked;
	}

	function checkbox(label: string, r: { v: boolean }, desc?: string): boolean {
		const [disp, id] = labelId(label);
		if (style.rows) {
			const rw = row(id, disp, true);
			if (rw.b.clicked) r.v = !r.v;
			const bs = style.frameH - 4, bx = rw.cx, by = rw.y + (rw.h - bs) / 2;
			RR(bx, by, bs, bs, rw.b.held ? C.FrameBgActive : rw.b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME, 0.7);
			if (r.v) tickMark(bx, by, bs, C.Check);
			if (desc) T(bx + bs + 10, rw.y, rw.cw - bs - 10, rw.h, desc, C.TextDisabled, ALIGN_LEFT, L_FRAME);
			return rw.b.clicked;
		}
		const sz = style.frameH, lw = textW(disp), gap = Math.round(style.frameH * 0.22);
		const [x, y] = item(sz + gap + lw, sz);
		const b = behavior(id, x, y, sz + gap + lw, sz);
		if (b.clicked) r.v = !r.v;
		RR(x, y, sz, sz, b.held ? C.FrameBgActive : b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME, 0.7);
		if (r.v) tickMark(x, y, sz, C.Check);
		T(x + sz + gap, y, lw, sz, disp, C.Text, ALIGN_LEFT, L_FRAME);
		return b.clicked;
	}

	function slider(label: string, r: { v: number }, min: number, max: number, isInt: boolean, decimals: number): boolean {
		const [disp, id] = labelId(label);
		const fmt = (v: number) => isInt ? String(Math.round(v)) : v.toFixed(decimals);
		let fx: number, fy: number, fw: number, fh: number, hy: number, hh: number;
		if (style.rows) {
			const rw = row(id, disp, false);
			fx = rw.cx; fw = rw.cw; fh = style.frameH - 4; fy = rw.y + (rw.h - fh) / 2;
			hy = rw.y; hh = rw.h;
		} else {
			fw = itemWidth(); fh = style.frameH;
			[fx, fy] = item(fw + style.spacingX + textW(disp), fh);
			hy = fy; hh = fh;
			T(fx + fw + style.spacingX, fy, textW(disp), fh, disp, C.Text, ALIGN_LEFT, L_FRAME);
		}
		sliderIds.add(id);
		const b = behavior(id, fx, hy, fw, hh);
		let changed = false;
		if (b.held && mouseWin === cur) {
			let v = min + clamp01((mouseX - fx) / fw) * (max - min);
			if (isInt) v = Math.round(v);
			if (v !== r.v) { r.v = v; changed = true; }
		}
		const f = clamp01((r.v - min) / (max - min || 1));
		RR(fx, fy, fw, fh, b.held ? C.FrameBgActive : b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME);
		const gw = Math.min(style.grabW, fw - 4), gx = fx + 2 + (fw - 4 - gw) * f;
		RR(gx, fy + 2, gw, fh - 4, b.held ? C.SliderGrabActive : C.SliderGrab, L_FILL, 0.7);
		T(fx, fy, fw, fh, fmt(r.v), C.Text, ALIGN_CENTER, L_FRAME);
		return changed;
	}
	const sliderFloat = (label: string, r: { v: number }, min: number, max: number, decimals: number = 2) => slider(label, r, min, max, false, decimals);
	const sliderInt = (label: string, r: { v: number }, min: number, max: number) => slider(label, r, min, max, true, 0);

	function combo(label: string, r: { v: number }, items: string[]): boolean {
		const [disp, id] = labelId(label);
		const win = cur!;
		let fx: number, fy: number, fw: number, fh: number, b: { hov: boolean; held: boolean; clicked: boolean }, popY: number;
		if (style.rows) {
			const rw = row(id, disp, true);
			fx = rw.cx; fw = rw.cw; fh = style.frameH - 4; fy = rw.y + (rw.h - fh) / 2; b = rw.b; popY = rw.y + rw.h;
		} else {
			fw = itemWidth(); fh = style.frameH;
			[fx, fy] = item(fw + style.spacingX + textW(disp), fh);
			b = behavior(id, fx, fy, fw, fh); popY = fy + fh + 2;
			T(fx + fw + style.spacingX, fy, textW(disp), fh, disp, C.Text, ALIGN_LEFT, L_FRAME);
		}
		if (b.clicked) openPopup = openPopup === id ? null : id;
		const isOpen = openPopup === id;
		RR(fx, fy, fw, fh, isOpen || b.held ? C.FrameBgActive : b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME);
		T(fx + 10, fy, fw - fh - 10, fh, items[r.v] ?? "", C.Text, ALIGN_LEFT, L_FRAME);
		const as = arrowSize();
		arrow(fx + fw - fh + (fh - as) / 2, fy + (fh - as) / 2, as, 0, C.Text);

		let changed = false;
		if (isOpen) {
			const rowH = style.frameH;
			const SEARCH_MIN = 8, MAX_ROWS = 8;
			const cs = comboState(id);
			const showSearch = items.length > SEARCH_MIN;
			const q = cs.filter.trim().toLowerCase();
			const filtered: number[] = [];
			for (let i = 0; i < items.length; i++) if (!q || items[i].toLowerCase().indexOf(q) >= 0) filtered.push(i);

			const searchH = showSearch ? rowH + 4 : 0;
			const visRows = Math.min(MAX_ROWS, Math.max(1, filtered.length));
			const listH = visRows * rowH;
			const pr: Rect = { x: fx, y: popY + 2, w: fw, h: searchH + listH + 8 };
			const onKeyboard = !!(mouseWin && mouseWin.follow === win.title);
			if (io.pressed && !b.hov && !onKeyboard && (mouseWin !== win || !inRect(mouseX, mouseY, win.popup))) { openPopup = null; }
			if (openPopup === id) {
				win.popupNext = pr;
				RR(pr.x, pr.y, pr.w, pr.h, C.PopupBg, L_POPUP);

				let listY = pr.y + 4;
				if (showSearch) {
					RR(pr.x + 4, listY, pr.w - 8, rowH, C.FrameBg, L_POPUPROW);
					const typing = kb !== null && kb.id === id + "/search";
					const shown = cs.filter.length ? fitTail(cs.filter + (typing ? "_" : ""), pr.w - 24) : "Search...";
					T(pr.x + 12, listY, pr.w - 16, rowH, shown, cs.filter.length ? C.Text : C.TextDisabled, ALIGN_LEFT, L_POPUPROW);
					const sb = behavior(id + "/search", pr.x + 4, listY, pr.w - 8, rowH);
					if (sb.clicked) kbFocus(id + "/search", () => cs.filter, v => { cs.filter = v; cs.scroll = 0; }, () => openPopup === id);
					listY += searchH;
				}

				const maxScroll = Math.max(0, filtered.length - visRows);
				if (Math.abs(io.scroll) > 0.01) { cs.scroll += io.scroll > 0 ? 1 : -1; io.scroll = 0; }
				cs.scroll = Math.max(0, Math.min(maxScroll, cs.scroll));

				for (let vr = 0; vr < visRows; vr++) {
					const fi = vr + cs.scroll;
					if (fi >= filtered.length) break;
					const i = filtered[fi];
					const iy = listY + vr * rowH;
					const ib = behavior(id + "/" + i, pr.x + 4, iy, pr.w - 8, rowH);
					if (ib.hov || i === r.v) RR(pr.x + 4, iy, pr.w - 8, rowH, ib.hov ? C.HeaderHovered : C.Header, L_POPUPROW);
					T(pr.x + 12, iy, pr.w - 16, rowH, items[i], C.Text, ALIGN_LEFT, L_POPUPROW);
					if (ib.clicked) { r.v = i; changed = true; openPopup = null; cs.filter = ""; cs.scroll = 0; }
				}
				if (maxScroll > 0) {
					const trackH = listH, thumbH = Math.max(12, trackH * visRows / filtered.length);
					const ty = listY + (trackH - thumbH) * (cs.scroll / maxScroll);
					RR(pr.x + pr.w - 6, listY, 3, trackH, C.FrameBg, L_POPUPROW);
					RR(pr.x + pr.w - 6, ty, 3, thumbH, C.TextDisabled, L_POPUPROW);
				}
			}
		}
		return changed;
	}
	const comboStates: { [id: string]: { filter: string; scroll: number } } = {};
	function comboState(id: string): { filter: string; scroll: number } {
		return comboStates[id] ?? (comboStates[id] = { filter: "", scroll: 0 });
	}
	(globalThis as any).comboSearch = (labelPart: string, text: string) => {
		let hit = 0;
		for (const k of Object.keys(comboStates)) if (k.toLowerCase().indexOf(labelPart.toLowerCase()) >= 0) { comboStates[k].filter = text; comboStates[k].scroll = 0; hit++; }
		return hit ? "filtered " + hit + " combo(s) to \"" + text + "\"" : "no open combo matching \"" + labelPart + "\" (open the dropdown first)";
	};

	function collapsingHeader(label: string, defaultOpen: boolean = false): boolean {
		const [disp, id] = labelId(label);
		if (!openHeaders.has(id)) openHeaders.set(id, defaultOpen);
		const fw = fullW(), fh = style.rows ? style.rowH : style.frameH;
		const [x0, y] = item(fw, fh, style.rows ? style.rowGap : style.spacingY + 4);
		const x = x0 - style.pad / 2, hw = fw + style.pad;
		const b = behavior(id, x, y, hw, fh);
		if (b.clicked) openHeaders.set(id, !openHeaders.get(id));
		const isOpen = !!openHeaders.get(id);
		RR(x, y, hw, fh, b.held ? C.HeaderActive : b.hov ? C.HeaderHovered : C.Header, L_FRAME);
		const as = Math.round(style.fontSize * 0.6), ax = x + Math.round(fh * 0.74), lx = x + Math.round(fh * 1.95);
		arrow(ax, y + (fh - as) / 2, as, isOpen ? 0 : 1, C.HeaderText ?? C.Text);
		T(lx, y, hw - (lx - x) - 8, fh, disp, C.HeaderText ?? C.Text, ALIGN_LEFT, L_FRAME);
		return isOpen;
	}
	// indent guides: thin vertical lines down the left of open sections / tree nodes
	const guides: { gx: number; y0: number; amount: number }[] = [];
	function guideLine(g: { gx: number; y0: number }) {
		if (!cur || measuring) return;
		const y1 = cur.cy - style.spacingY - (cur.clipOn ? Math.round(cur.scroll) : 0);
		if (y1 > g.y0 + 2) R(g.gx, g.y0, 1.5, y1 - g.y0, fade(C.Separator, 0.8), L_ROW);
	}
	// a collapsing header whose content is indented with a guide line; close with endSection() when it returns true
	const SECTION_INDENT = () => Math.round(style.frameH * 1.28);
	function section(label: string, defaultOpen: boolean = false): boolean {
		const open = collapsingHeader(label, defaultOpen);
		if (open && cur) {
			const x = style.pad + cur.indent + (cur.sideOff ?? 0), y = cur.cy - (cur.clipOn ? Math.round(cur.scroll) : 0);
			const amount = SECTION_INDENT();
			guides.push({ gx: x + Math.round(amount * 0.70), y0: y - style.spacingY, amount });
			cur.indent += amount;
		}
		return open;
	}
	function endSection() {
		const g = guides.pop();
		if (!g || !cur) return;
		guideLine(g);
		cur.indent = Math.max(0, cur.indent - g.amount);
	}
	const treeIndent = () => Math.round(style.frameH * 0.54);
	function treeNode(label: string, defaultOpen: boolean = false): boolean {
		const [disp, id] = labelId(label);
		if (!openHeaders.has(id)) openHeaders.set(id, defaultOpen);
		const fh = Math.round(14 * style.fontSize / 16), as = Math.round(style.fontSize * 0.42);
		const tw = as + style.spacingX + textW(disp) + 8;
		const [x, y] = item(tw, fh, style.rows ? style.rowGap : style.spacingY);
		const b = behavior(id, x, y, Math.max(tw, fullW() * 0.5), fh);
		if (b.clicked) openHeaders.set(id, !openHeaders.get(id));
		const isOpen = !!openHeaders.get(id);
		if (b.hov || b.held) RR(x, y, fullW(), fh, b.held ? C.HeaderActive : C.HeaderHovered, L_FRAME);
		const ax = x + Math.round(style.frameH * 0.55);
		arrow(ax, y + (fh - as) / 2, as, isOpen ? 0 : 1, C.Text);
		T(x + Math.round(style.frameH * 1.33), y, textW(disp) + 8, fh, disp, C.Text, ALIGN_LEFT, L_FRAME);
		if (isOpen && cur) cur.indent += treeIndent();
		return isOpen;
	}
	function treePop() { if (cur) cur.indent = Math.max(0, cur.indent - treeIndent()); }
	function separator() { const [x, y] = item(fullW(), 2); R(x, y, fullW(), 2, C.Separator, L_FRAME, 0, 1); }
	function spacing() { item(0, style.spacingY); }
	function sameLine() { if (cur) cur.sameLine = true; }
	function indent(px: number = 16) { if (cur) cur.indent += px; }
	function unindent(px: number = 16) { if (cur) cur.indent = Math.max(0, cur.indent - px); }
	function progressBar(frac: number, overlay?: string) {
		const fw = fullW(), fh = style.frameH;
		const [x, y] = item(fw, fh);
		RR(x, y, fw, fh, C.FrameBg, L_FRAME);
		RR(x, y, fw * clamp01(frac), fh, C.PlotHistogram, L_FILL);
		T(x, y, fw, fh, overlay ?? Math.round(clamp01(frac) * 100) + "%", C.Text, ALIGN_CENTER, L_FRAME);
	}

	// ---- text entry: fields focus the on-screen keyboard window, which types into them ----
	let kb: { id: string; get: () => string; set: (v: string) => void; alive?: () => boolean } | null = null;
	let kbShift = false;
	// runtime switches a menu can drive (the demo's Configuration flags use these)
	const rt = { keyboard: ref(true), stickScroll: ref(true), cursor: ref(true) };
	function kbFocus(id: string, get: () => string, set: (v: string) => void, alive?: () => boolean) {
		if (!rt.keyboard.v) { notify("On-screen keyboard is switched off"); return; }
		kb = kb && kb.id === id ? null : { id, get, set, alive };
		kbShift = false;
	}
	function inputText(label: string, r: { v: string }, hint: string = ""): boolean {
		const [disp, id] = labelId(label);
		let fx: number, fy: number, fw: number, fh: number, b: { hov: boolean; held: boolean; clicked: boolean };
		if (style.rows) {
			const rw = row(id, disp, true);
			fx = rw.cx; fw = rw.cw; fh = style.frameH - 4; fy = rw.y + (rw.h - fh) / 2; b = rw.b;
		} else {
			fw = itemWidth(); fh = style.frameH;
			[fx, fy] = item(fw + (disp ? style.spacingX + textW(disp) : 0), fh);
			b = behavior(id, fx, fy, fw, fh);
			if (disp) T(fx + fw + style.spacingX, fy, textW(disp), fh, disp, C.Text, ALIGN_LEFT, L_FRAME);
		}
		if (b.clicked) kbFocus(id, () => r.v, v => { r.v = v; });
		const focused = !!kb && kb.id === id;
		RR(fx, fy, fw, fh, focused || b.held ? C.FrameBgActive : b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME);
		const shown = r.v.length || focused ? fitTail(r.v + (focused ? "_" : ""), fw - 20) : hint;
		T(fx + 10, fy, fw - 20, fh, shown, r.v.length || focused ? C.Text : C.TextDisabled, ALIGN_LEFT, L_FRAME);
		return focused;
	}

	function wrapText(str: string, width: number): string[] {
		const out: string[] = [];
		for (const para of str.split("\n")) {
			let line = "";
			for (const word of para.split(" ")) {
				const next = line ? line + " " + word : word;
				if (line && textW(next) > width) { out.push(line); line = word; } else line = next;
			}
			out.push(line);
		}
		return out;
	}
	// framed message box: title, word-wrapped lines, one button; returns true when the button is clicked
	function notice(title: string, lines: string[], buttonLabel: string = "OK"): boolean {
		const [, id] = labelId(title + "##notice");
		const fw = fullW(), pad = 16, lh = lineH();
		const body: string[] = [];
		for (const l of lines) body.push(...wrapText(l, fw - pad * 2), "");
		body.pop();
		const bw = textW(buttonLabel) + style.framePadX * 2;
		const h = pad + lh + 8 + body.length * lh + 14 + style.frameH + pad;
		const [x, y] = item(fw, h);
		const rad = style.rounding * 1.6;
		RR(x, y, fw, h, C.PopupBg, L_ROW, 1.6);
		R(x, y, fw, h, C.NoticeBorder ?? C.Accent, L_FRAME, 0, Math.max(rad, 10), ALL_CORNERS, TEX_RING);
		let ty = y + pad;
		const as = arrowSize();
		arrow(x + pad, ty + (lh - as) / 2, as, 1, C.NoticeTitle ?? C.Accent);
		T(x + pad + as + 8, ty, fw - pad * 2, lh, title, C.NoticeTitle ?? C.Accent, ALIGN_LEFT, L_FRAME);
		ty += lh + 8;
		for (const l of body) { if (l) T(x + pad, ty, fw - pad * 2, lh, l, C.Text, ALIGN_LEFT, L_FRAME); ty += lh; }
		ty += 14;
		const b = behavior(id, x + pad, ty, bw, style.frameH);
		RR(x + pad, ty, bw, style.frameH, b.held ? C.ButtonActive : b.hov ? C.ButtonHovered : C.Button, L_FRAME);
		T(x + pad, ty, bw, style.frameH, buttonLabel, C.Text, ALIGN_CENTER, L_FRAME);
		return b.clicked;
	}

	// list box with a search field on top and a letter column on the left (click a letter to jump)
	function listBox(label: string, r: { v: number }, items: string[], rows: number = 8): boolean {
		const [disp, id] = labelId(label);
		const cs = comboState(id);
		const q = cs.filter.trim().toLowerCase();
		const filtered: number[] = [];
		for (let i = 0; i < items.length; i++) if (!q || items[i].toLowerCase().indexOf(q) >= 0) filtered.push(i);
		const rowH = style.frameH, gap = 4, colW = style.frameH;
		const fw = fullW(), listH = rows * rowH, h = rowH + gap + listH + 8;
		const [x, y] = item(fw, h + (disp ? lineH() : 0));
		let top = y;
		if (disp) { T(x, y, fw, lineH(), disp, C.Text, ALIGN_LEFT, L_FRAME); top += lineH(); }
		RR(x, top, fw, h, C.FrameBg, L_ROW);
		const lx = x + colW + 8, lw = fw - colW - 12;

		const sid = id + "/search", typing = !!kb && kb.id === sid;
		const sb = behavior(sid, lx, top + 4, lw, rowH);
		if (sb.clicked) kbFocus(sid, () => cs.filter, v => { cs.filter = v; cs.scroll = 0; });
		RR(lx, top + 4, lw, rowH, typing ? C.FrameBgActive : sb.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME);
		T(lx + 10, top + 4, lw - 20, rowH, cs.filter.length || typing ? fitTail(cs.filter + (typing ? "_" : ""), lw - 24) : "Search...",
			cs.filter.length || typing ? C.Text : C.TextDisabled, ALIGN_LEFT, L_FRAME);

		const listY = top + 4 + rowH + gap;
		const letters: string[] = [];
		for (const i of filtered) {
			const m = /[a-z0-9]/i.exec(items[i].replace(/^item_/i, ""));
			const ch = m ? m[0].toUpperCase() : "#";
			if (letters.indexOf(ch) < 0) letters.push(ch);
		}
		letters.sort();
		const cellH = Math.max(lineH(), listH / Math.max(1, letters.length));
		const shownLetters = Math.min(letters.length, Math.floor(listH / cellH));
		for (let k = 0; k < shownLetters; k++) {
			const ly = listY + k * cellH, ch = letters[k];
			const lb = behavior(id + "/letter/" + ch, x + 4, ly, colW, cellH);
			if (lb.hov || lb.held) RR(x + 4, ly, colW, cellH, lb.held ? C.ButtonActive : C.ButtonHovered, L_FRAME);
			T(x + 4, ly, colW, cellH, ch, C.TextDisabled, ALIGN_CENTER, L_FRAME);
			if (lb.clicked) {
				const at = filtered.findIndex(i => { const m = /[a-z0-9]/i.exec(items[i].replace(/^item_/i, "")); return !!m && m[0].toUpperCase() === ch; });
				if (at >= 0) cs.scroll = at;
			}
		}

		const maxScroll = Math.max(0, filtered.length - rows);
		const overList = mouseWin === cur && inRect(mouseX, mouseY, { x: lx, y: listY, w: lw, h: listH });
		if (overList && Math.abs(io.scroll) > 0.01) { cs.scroll += io.scroll > 0 ? 1 : -1; io.scroll = 0; }
		cs.scroll = Math.max(0, Math.min(maxScroll, cs.scroll));
		let changed = false;
		for (let vr = 0; vr < rows; vr++) {
			const fi = vr + cs.scroll;
			if (fi >= filtered.length) break;
			const i = filtered[fi], iy = listY + vr * rowH;
			const ib = behavior(id + "/" + i, lx, iy, lw, rowH);
			const bg = i === r.v ? C.HeaderActive : ib.hov ? C.HeaderHovered : (fi % 2 ? (C.ListRowAlt ?? C.FrameBg) : (C.ListRow ?? C.FrameBg));
			RR(lx, iy + 1, lw - (maxScroll > 0 ? 10 : 0), rowH - 2, bg, L_FRAME);
			T(lx + 10, iy, lw - 20, rowH, items[i], C.Text, ALIGN_LEFT, L_FRAME);
			if (ib.clicked) { r.v = i; changed = true; }
		}
		if (!filtered.length) T(lx + 10, listY, lw - 20, rowH, "no matches", C.TextDisabled, ALIGN_LEFT, L_FRAME);
		if (maxScroll > 0) {
			const thumbH = Math.max(16, listH * rows / filtered.length), ty = listY + (listH - thumbH) * (cs.scroll / maxScroll);
			RR(lx + lw - 6, listY, 6, listH, C.FrameBg, L_FRAME, 0.5);
			RR(lx + lw - 6, ty, 6, thumbH, C.SliderGrab, L_FILL, 0.5);
		}
		return changed;
	}

	const KB_ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
	function drawKeyboard() {
		if (!kb) return;
		if (!rt.keyboard.v) { kb = null; return; }
		if (kb.alive && !kb.alive()) { kb = null; return; }
		const main = [...wins.values()].find(w => w.order === 0 && !w.hud);
		if (!main || !main.placed) return;
		if (!begin("##keyboard", undefined, { noTitle: true, follow: main.title })) { end(); return; }
		const k = kb, sx = style.spacingX, unit = (fullW() - sx * 9) / 10;
		const span = (n: number) => unit * n + sx * (n - 1);
		const type = (s: string) => k.set(k.get() + s);
		const cur0 = k.get();
		const [px, py] = item(fullW(), style.frameH);
		RR(px, py, fullW(), style.frameH, C.FrameBgActive, L_FRAME);
		T(px + 10, py, fullW() - 20, style.frameH, fitTail(cur0 + "_", fullW() - 24), C.Text, ALIGN_LEFT, L_FRAME);
		for (let ri = 0; ri < KB_ROWS.length; ri++) {
			const keys = KB_ROWS[ri];
			if (ri === 2) cur!.indent += (unit + sx) / 2;
			if (ri === 3 && button(kbShift ? "SHIFT##kb" : "Shift##kb", span(1.5))) kbShift = !kbShift;
			for (let i = 0; i < keys.length; i++) {
				if (i > 0 || ri === 3) sameLine();
				const ch = kbShift ? keys[i].toUpperCase() : keys[i];
				if (button(ch + "##kb" + keys[i], unit)) { type(ch); if (kbShift) kbShift = false; }
			}
			if (ri === 2) cur!.indent -= (unit + sx) / 2;
			if (ri === 3) { sameLine(); if (button("Back##kb", span(1.5))) k.set(k.get().slice(0, -1)); }
		}
		if (button("_##kb", unit)) type("_");
		sameLine(); if (button("Clear##kb", span(2))) k.set("");
		sameLine(); if (button("Space##kb", span(5))) type(" ");
		sameLine(); if (button("Done##kb", span(2))) kb = null;
		end();
	}

	function beginTabBar(id: string): boolean {
		const win = cur!;
		const side = style.sidebar;
		if (side) {
			const topY = win.cy;
			bar = { id: win.title + "/" + id, y: topY, nx: style.pad + win.indent, h: style.frameH + 6, n: 0,
				contentY: topY, pageH: Infinity, side: true, sideX: style.pad + win.indent, sideY: topY, sideW: style.sidebarW, topY };
			win.sideOff = style.sidebarW + 10;
		} else {
			const h = style.tabH;
			const [, y] = item(fullW(), h, style.spacingY + 2);
			bar = { id: win.title + "/" + id, y, nx: style.pad + win.indent, h, n: 0, contentY: win.cy, pageH: Infinity, textSum: 0 };
		}
		const next = tabNext.get(bar.id);
		if (next !== undefined) { tabSel.set(bar.id, next); tabNext.delete(bar.id); win.scroll = win.scrollTarget = 0; }
		if (!side) layoutTabs(win, next !== undefined);
		if (!measuring && style.pageMode !== 2) {
			bar.pageH = style.pageMode === 0 ? style.pageH : measure(settings);
			win.clipOn = true; win.clipTop = bar.contentY; win.clipBot = bar.contentY + bar.pageH;
			win.scroll += (win.scrollTarget - win.scroll) * 0.35;
			if (Math.abs(win.scrollTarget - win.scroll) < 0.5) win.scroll = win.scrollTarget;
		}
		return true;
	}
	// When the tabs can't all fit (even with tight padding) the strip shows a run of whole tabs that fits,
	// plus < > buttons on the right; pointing at the strip and pushing the thumbstick also scrolls it.
	function layoutTabs(win: Win, selChanged: boolean) {
		const b = bar!;
		b.widths = []; b.ids = []; b.scrolling = false;
		const ws = tabWidths.get(b.id), ids = tabIds.get(b.id);
		if (!ws || !ids || !ws.length) return;
		const n = ws.length, full = fullW(), natural = ws.reduce((a, w) => a + w + TAB_MIN_PAD * 2, 0);
		if (natural <= full) { tabFirst.delete(b.id); return; }
		const avail = full - tabArrowW() * 2 - 6, tw = (i: number) => ws[i] + TAB_MIN_PAD * 2;
		let first = Math.max(0, Math.min(n - 1, tabFirst.get(b.id) ?? 0));
		const overStrip = mouseWin === win && mouseY >= b.y && mouseY < b.y + b.h && mouseX >= style.pad && mouseX < style.pad + full;
		if (overStrip && io.scroll) {
			tabStickAcc += io.scroll; io.scroll = 0;
			while (tabStickAcc > 60) { first = Math.min(n - 1, first + 1); tabStickAcc -= 60; }
			while (tabStickAcc < -60) { first = Math.max(0, first - 1); tabStickAcc += 60; }
		} else if (!overStrip) tabStickAcc = 0;
		const lastFrom = (f: number) => { let used = 0, l = f - 1; while (l + 1 < n && used + tw(l + 1) <= avail) { used += tw(l + 1); l++; } return Math.max(f, l); };
		// bring the selected tab into view when the selection changes (or the first time), not while browsing
		const selIdx = selChanged || !tabFirst.has(b.id) ? ids.indexOf(tabSel.get(b.id) ?? "") : -1;
		if (selIdx >= 0 && selIdx < first) first = selIdx;
		while (selIdx >= 0 && selIdx > lastFrom(first) && first < selIdx) first++;
		// never leave a gap at the right end
		while (first > 0 && lastFrom(first - 1) === n - 1) first--;
		const last = lastFrom(first);
		let used = 0;
		for (let i = first; i <= last; i++) used += tw(i);
		tabFirst.set(b.id, first);
		b.scrolling = true; b.first = first; b.last = last;
		b.pad = TAB_MIN_PAD + Math.max(0, avail - used) / (2 * (last - first + 1));
		b.stripW = avail;
	}
	function tabItem(label: string): boolean {
		if (!bar) return false;
		const [disp] = labelId(label);
		const tid = bar.id + "/" + label;
		if (!tabSel.has(bar.id)) tabSel.set(bar.id, tid);
		const win = cur!, clip = win.clipOn;
		win.clipOn = false;
		let sel: boolean;
		if (bar.side) {
			const th = style.frameH + 6, gap = 4;
			const x = bar.sideX!, y = bar.sideY!, w = bar.sideW!;
			bar.sideY! += th + gap; bar.n++;
			const b = behavior(tid, x, y, w, th);
			if (b.clicked) tabNext.set(bar.id, tid);
			sel = tabSel.get(bar.id) === tid;
			RR(x, y, w, th, sel ? C.TabActive : b.hov ? C.TabHovered : C.Tab, L_FRAME, sel ? undefined : undefined);
			T(x + 10, y, w - 12, th, disp, sel ? C.TextOnActive : C.Text, ALIGN_LEFT, L_FRAME);
		} else {
			// ImGui "resize down" fitting: tabs hug their text, padding shrinks when they would overflow the bar
			const n = tabCount.get(bar.id) ?? 0, gap = 0, txw = textW(disp), sum = tabTextSum.get(bar.id);
			const idx = bar.n;
			bar.n++;
			bar.widths!.push(txw); bar.ids!.push(tid);
			bar.textSum = (bar.textSum ?? 0) + txw;
			sel = tabSel.get(bar.id) === tid;
			if (bar.scrolling && (idx < bar.first! || idx > bar.last!)) { win.clipOn = clip; return sel; }
			let padX = style.tabPadX;
			if (bar.scrolling) padX = bar.pad!;
			else if (n > 0 && sum !== undefined) padX = Math.max(4, Math.min(padX, (fullW() - gap * (n - 1) - sum) / (2 * n)));
			const tw = style.tabsFill && n > 0 && !bar.scrolling ? (fullW() - gap * (n - 1)) / n : txw + padX * 2;
			const x = bar.nx;
			bar.nx += tw + gap;
			// one connected strip: only its outer ends are rounded (left end on the first shown tab, right end on the last)
			const firstShown = bar.scrolling ? bar.first! : 0, lastShown = bar.scrolling ? bar.last! : n - 1;
			const ends = (idx === firstShown ? 1 | 8 : 0) | (n > 0 && idx === lastShown ? 2 | 4 : 0);
			const b = behavior(tid, x, bar.y, tw, bar.h);
			if (b.clicked) tabNext.set(bar.id, tid);
			R(x, bar.y, tw, bar.h, sel ? C.TabActive : b.hov ? C.TabHovered : C.Tab, L_FRAME, 0, ends ? TAB_ROUNDING : 0, ends);
			const cellH = Math.round(14 * style.fontSize / 16);
			T(x, bar.y + Math.round(bar.h * 0.568 - cellH / 2), tw, cellH, disp, sel ? C.TextOnActive : C.Text, ALIGN_CENTER, L_FRAME);
			if (sel) {
				const inset = ends ? TAB_ROUNDING * 0.6 : 0;
				R(x + ((ends & 1) ? inset : 0), bar.y, tw - ((ends & 1) ? inset : 0) - ((ends & 2) ? inset : 0), 1.5, C.TabOverline ?? C.Accent, L_FILL);
			}
		}
		win.clipOn = clip;
		return sel;
	}
	function drawTabArrows(id: string, y: number, h: number, first: number, last: number, n: number) {
		const aw = tabArrowW(), x0 = style.pad + fullW() - aw * 2, as = arrowSize();
		const btn = (i: number, dir: number, enabled: boolean, step: number) => {
			const x = x0 + i * aw, b = behavior(id + "/##tabscroll" + i, x, y, aw, h);
			const c = !enabled ? fade(C.Tab, 0.5) : b.held ? C.TabActive : b.hov ? C.TabHovered : C.Tab;
			R(x, y, aw, h, c, L_FRAME, 0, TAB_ROUNDING, i === 0 ? 1 | 8 : 2 | 4);
			arrow(x + (aw - as) / 2, y + (h - as) / 2, as, dir, enabled ? C.Text : C.TextDisabled);
			if (b.clicked && enabled) tabFirst.set(id, Math.max(0, Math.min(n - 1, first + step)));
		};
		btn(0, 2, first > 0, -1);
		btn(1, 1, last < n - 1, 1);
	}
	// A scrolling region with no tabs: everything until endScrollArea() is clipped to `height`
	// and scrolls with the thumbstick, by dragging, or with the scrollbar.
	function beginScrollArea(id: string, height: number = style.pageH): boolean {
		const win = cur!;
		bar = { id: win.title + "/" + id, y: win.cy, nx: style.pad + win.indent, h: 0, n: 0, contentY: win.cy, pageH: Infinity, area: true };
		if (!measuring) {
			bar.pageH = height;
			win.clipOn = true; win.clipTop = bar.contentY; win.clipBot = bar.contentY + height;
			win.scroll += (win.scrollTarget - win.scroll) * 0.35;
			if (Math.abs(win.scrollTarget - win.scroll) < 0.5) win.scroll = win.scrollTarget;
		}
		return true;
	}
	function endScrollArea() { endTabBar(); }

	// Dear ImGui-style menu bar under the title: returns { menu, item } for the item clicked this frame
	function menuBar(menus: { label: string; items: string[] }[]): { menu: number; item: number } | null {
		const win = cur!;
		const h = lineH() + 4, y = win.cy - style.pad;
		R(0, y, win.W, h, C.MenuBarBg ?? C.TitleBg, L_FRAME);
		let x = style.pad * 0.5, result: { menu: number; item: number } | null = null;
		for (let i = 0; i < menus.length; i++) {
			const m = menus[i], id = win.title + "/##menu/" + m.label, tw = textW(m.label) + 16;
			const b = behavior(id, x, y, tw, h);
			if (b.hov && openPopup && openPopup.indexOf("/##menu/") >= 0 && openPopup !== id) openPopup = id;
			if (b.clicked) openPopup = openPopup === id ? null : id;
			const open = openPopup === id;
			if (open || b.hov) R(x, y, tw, h, open ? C.HeaderActive : C.HeaderHovered, L_FRAME);
			T(x, y, tw, h, m.label, C.Text, ALIGN_CENTER, L_FRAME);
			if (open) {
				const rowH = lineH() + 4;
				let pw = tw;
				for (const it of m.items) pw = Math.max(pw, textW(it) + 40);
				const pr: Rect = { x, y: y + h, w: pw, h: m.items.length * rowH + 8 };
				if (io.pressed && !b.hov && (mouseWin !== win || !inRect(mouseX, mouseY, win.popup))) openPopup = null;
				else {
					win.popupNext = pr;
					R(pr.x, pr.y, pr.w, pr.h, C.PopupBg, L_POPUP);
					R(pr.x, pr.y, pr.w, 1, C.Border, L_POPUPROW); R(pr.x, pr.y + pr.h - 1, pr.w, 1, C.Border, L_POPUPROW);
					R(pr.x, pr.y, 1, pr.h, C.Border, L_POPUPROW); R(pr.x + pr.w - 1, pr.y, 1, pr.h, C.Border, L_POPUPROW);
					for (let k = 0; k < m.items.length; k++) {
						const iy = pr.y + 4 + k * rowH, ib = behavior(id + "/" + k, pr.x + 4, iy, pr.w - 8, rowH);
						if (ib.hov) R(pr.x + 4, iy, pr.w - 8, rowH, C.HeaderHovered, L_POPUPROW);
						T(pr.x + 14, iy, pr.w - 20, rowH, m.items[k], C.Text, ALIGN_LEFT, L_POPUPROW);
						if (ib.clicked) { result = { menu: i, item: k }; openPopup = null; }
					}
				}
			}
			x += tw;
		}
		win.cy = y + h + style.pad; win.rowY = win.cy; win.rowH = 0;
		return result;
	}
	function bulletText(str: string, c: number[] = C.Text) {
		const h = lineH(), d = Math.round(style.fontSize * 0.28);
		const [x, y] = item(textW(str) + h, h);
		R(x + (h - d) / 2, y + (h - d) / 2, d, d, c, L_FRAME, 0, d / 2);
		T(x + h, y, Math.max(textW(str), fullW() - h), h, str, c, ALIGN_LEFT, L_FRAME);
	}
	function textWrapped(str: string, c: number[] = C.Text) {
		for (const l of wrapText(str, fullW() - 4)) text(l, c);
	}
	function radioButton(label: string, r: { v: number }, value: number): boolean {
		const [disp, id] = labelId(label);
		const d = style.frameH, lw = textW(disp);
		const [x, y] = item(d + style.spacingX + lw, d);
		const b = behavior(id, x, y, d + style.spacingX + lw, d);
		if (b.clicked) r.v = value;
		R(x, y, d, d, b.held ? C.FrameBgActive : b.hov ? C.FrameBgHovered : C.FrameBg, L_FRAME, 0, d / 2);
		if (r.v === value) { const k = d * 0.3; R(x + k, y + k, d - k * 2, d - k * 2, C.CheckMark ?? C.Check, L_FILL, 0, (d - k * 2) / 2); }
		T(x + d + style.spacingX, y, lw, d, disp, C.Text, ALIGN_LEFT, L_FRAME);
		return b.clicked;
	}
	function tooltip(lines: string[]) {
		const win = cur!;
		if (mouseWin !== win) return;
		const lh = lineH(), w = Math.max(...lines.map(l => textW(l))) + 20, h = lines.length * lh + 12;
		const x = Math.min(mouseX + 18, win.W - w), y = mouseY + 18;
		R(x, y, w, h, C.PopupBg, L_MODAL);
		R(x, y, w, 1, C.Border, L_MODAL); R(x, y + h - 1, w, 1, C.Border, L_MODAL); R(x, y, 1, h, C.Border, L_MODAL); R(x + w - 1, y, 1, h, C.Border, L_MODAL);
		for (let i = 0; i < lines.length; i++) T(x + 10, y + 6 + i * lh, w - 20, lh, lines[i], C.Text, ALIGN_LEFT, L_MODAL);
	}
	// "(?)" after the previous widget; hovering it shows desc
	function helpMarker(desc: string) {
		sameLine();
		const s2 = "(?)", w = textW(s2), h = lineH();
		const [x, y] = item(w, h);
		T(x, y, w + 4, h, s2, C.TextDisabled, ALIGN_LEFT, L_FRAME);
		if (!measuring && mouseWin === cur && inRect(mouseX, mouseY, { x, y, w, h }) && !(cur!.clipOn && (mouseY < cur!.clipTop || mouseY >= cur!.clipBot)))
			tooltip(wrapText(desc, 520));
	}
	function table(headers: string[], rows: string[][]) {
		const fw = fullW(), n = headers.length, cw = fw / n, rh = lineH() + 4;
		const [x, y] = item(fw, rh * (rows.length + 1));
		R(x, y, fw, rh, C.TableHeaderBg ?? C.Header, L_ROW);
		for (let c = 0; c < n; c++) T(x + c * cw + 8, y, cw - 12, rh, headers[c], C.Text, ALIGN_LEFT, L_FRAME);
		for (let r = 0; r < rows.length; r++) {
			const ry = y + rh * (r + 1);
			if (r % 2) R(x, ry, fw, rh, C.TableRowBgAlt ?? C.RowBg, L_ROW);
			for (let c = 0; c < n; c++) T(x + c * cw + 8, ry, cw - 12, rh, rows[r][c] ?? "", C.Text, ALIGN_LEFT, L_FRAME);
			R(x, ry, fw, 1, C.TableBorderLight ?? C.Separator, L_FRAME);
		}
		const strong = C.TableBorderStrong ?? C.Separator, th = rh * (rows.length + 1);
		R(x, y, fw, 1, strong, L_FRAME); R(x, y + th - 1, fw, 1, strong, L_FRAME);
		for (let c = 0; c <= n; c++) R(Math.min(x + c * cw, x + fw - 1), y, 1, th, c === 0 || c === n ? strong : (C.TableBorderLight ?? C.Separator), L_FRAME);
	}
	// reserve a w x h area and draw into it with coordinates relative to its top-left corner
	function canvas(h: number, w: number = fullW()) {
		const [x, y] = item(w, h);
		return {
			x, y, w, h,
			rect: (rx: number, ry: number, rw: number, rh: number, c: number[], rounding: number = 0) => R(x + rx, y + ry, rw, rh, c, L_FRAME, 0, rounding),
			circle: (cx: number, cy: number, r: number, c: number[]) => R(x + cx - r, y + cy - r, r * 2, r * 2, c, L_FRAME, 0, r),
			ring: (cx: number, cy: number, r: number, c: number[]) => R(x + cx - r, y + cy - r, r * 2, r * 2, c, L_FILL, 0, r, ALL_CORNERS, TEX_RING),
			line: (x1: number, y1: number, x2: number, y2: number, t: number, c: number[]) => line(x + x1, y + y1, x + x2, y + y2, t, c, L_FILL),
			triangle: (tx: number, ty: number, size: number, dir: number, c: number[]) => arrow(x + tx, y + ty, size, dir, c, L_FILL),
			text: (tx: number, ty: number, str: string, c: number[] = C.Text) => T(x + tx, y + ty, textW(str) + 8, lineH(), str, c, ALIGN_LEFT, L_FRAME),
		};
	}
	function selectTab(barId: string, label: string) {
		if (!cur) return;
		const id = cur.title + "/" + barId;
		tabNext.set(id, id + "/" + label);
	}
	function endTabBar() {
		const win = cur;
		if (bar && win && !measuring) {
			tabCount.set(bar.id, bar.n);
			if (!bar.side && !bar.area) {
				tabTextSum.set(bar.id, bar.textSum ?? 0);
				tabWidths.set(bar.id, bar.widths ?? []); tabIds.set(bar.id, bar.ids ?? []);
				const clipWas = win.clipOn;
				win.clipOn = false;
				if (bar.scrolling) drawTabArrows(bar.id, bar.y, bar.h, bar.first!, bar.last!, bar.n);
				else {
					const x1 = win.W - style.pad - (win.sbVisible ? 14 : 0) + style.pad / 2;
					if (x1 > bar.nx + 4) R(bar.nx, bar.y + 1, x1 - bar.nx, 1.5, fade(C.Separator, 0.9), L_FRAME);
				}
				win.clipOn = clipWas;
			}
			if (win.clipOn) {
				const used = win.cy - bar.contentY, pageH = bar.pageH, maxScroll = Math.max(0, used - pageH);
				if (io.scroll && !(win.flags && win.flags.noNav) && (mouseWin === win || (!mouseWin && win.order === 0))) win.scrollTarget += io.scroll;
				if (io.pressed && mouseWin === win && mouseY >= win.clipTop && mouseY < win.clipBot)
					scrollDrag = { win, y: mouseY, start: win.scrollTarget, on: false };
				if (scrollDrag && scrollDrag.win === win) {
					if (!io.down) scrollDrag = null;
					else if (mouseWin === win) {
						const dy = mouseY - scrollDrag.y;
						if (!scrollDrag.on && maxScroll > 0 && Math.abs(dy) > 14 && !isDragWidget(activeId)) {
							scrollDrag.on = true; activeId = "##scrolldrag"; activeWin = win;
						}
						if (scrollDrag.on) win.scrollTarget = win.scroll = scrollDrag.start - dy;
					}
				}
				win.clipOn = false;
				if (maxScroll > 0) {
					const hideBar = !!(win.flags && win.flags.noScrollbar);
					const trackH = pageH - 14, tx = win.W - style.pad - 8, thumbH = Math.max(28, trackH * pageH / used);
					const sid = win.title + "/##sb";
					let ty = win.clipTop + (trackH - thumbH) * (win.scroll / maxScroll);
					const sb = hideBar ? { hov: false, held: false, clicked: false } : behavior(sid, tx - 6, ty, 20, thumbH);
					if (sb.hov && io.pressed && activeId === sid) sbGrab = mouseY - ty;
					if (sb.held && mouseWin === win) {
						win.scrollTarget = win.scroll = (mouseY - sbGrab - win.clipTop) / (trackH - thumbH) * maxScroll;
					}
					win.scrollTarget = Math.max(0, Math.min(maxScroll, win.scrollTarget));
					win.scroll = Math.max(0, Math.min(maxScroll, win.scroll));
					ty = win.clipTop + (trackH - thumbH) * (win.scroll / maxScroll);
					if (!hideBar) R(tx, win.clipTop, 6, trackH, C.ScrollbarBg ?? C.FrameBg, L_FRAME, 0, 3);
					if (!hideBar) R(tx, ty, 6, thumbH, sb.held ? (C.ScrollbarGrabActive ?? C.SliderFillActive) : sb.hov ? (C.ScrollbarGrabHovered ?? C.SliderGrab) : (C.ScrollbarGrab ?? C.SliderFill), L_FILL, 0, 3);
				} else { win.scrollTarget = win.scroll = 0; }
				win.sbVisible = maxScroll > 0 && !(win.flags && win.flags.noScrollbar);
				win.cy = bar.contentY + pageH; win.rowY = win.cy; win.rowH = 0; win.sameLine = false;
			}
			if (bar.side) {
				const dx = bar.sideX! + bar.sideW! + 4;
				const dh = Math.max(bar.pageH, (bar.sideY! - bar.topY!));
				R(dx, bar.topY!, 2, dh, C.TabActive, L_FRAME, 0, 1);
				cur!.sideOff = 0;
			}
		}
		if (bar && bar.side && cur) cur.sideOff = 0;
		bar = null;
	}

	const hudWin = newWin("__hud");
	hudWin.hud = true; hudWin.W = 700;
	let hudP: number[] | null = null, hudF = [0, 0, 1], hudY = 0;
	const notes: { s: string; until: number }[] = [];
	const t0 = Date.now();
	const two = (n: number) => (n < 10 ? "0" : "") + n;
	const hms = (sec: number) => two(Math.floor(sec / 3600)) + ":" + two(Math.floor(sec / 60) % 60) + ":" + two(Math.floor(sec) % 60);
	let fpsShown = 0, fpsAt = 0, batAt = 0, hudContentAt = 0;
	const hud = {
		app: "", fps: 0, battery: -1,
		GOOD: "#55ff66", WARN: "#ffd84a", BAD: "#ff5566",
		col: (s: string, hex: string) => "<color=" + hex + ">" + s + "</color>",
		session: () => hms((Date.now() - t0) / 1000),
		clock: () => { const d = new Date(); return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); },
		line: (s: string, c: number[] = [1, 1, 1, 1], size: number = HUD_FONT) => { T(0, hudY, hudWin.W, size + 8, s, c, ALIGN_LEFT, L_FRAME, size); hudY += size + 8; },
		gap: (px: number = 8) => { hudY += px; },
	};
	function notify(s: string, secs: number = 4) {
		notes.push({ s, until: Date.now() + secs * 1000 });
		while (notes.length > 5) notes.shift();
		hudContentAt = 0;
	}

	// Parent the HUD root to the head once; after that it costs nothing per frame. Falls back to
	// following the head from JS if parenting fails. Re-parents when the head changes (new scene).
	let hudHead: any = null, hudRoot: any = null, hudHeadFailed = false, hudScale = 0, hudHeadScale = 1;
	function hudOnHead(head: any): boolean {
		if (hudHeadFailed || !hudWin.rootT || !alive(hudWin.root)) return false;
		try {
			if (hudHead !== head || hudRoot !== hudWin.root) {
				hudWin.rootT.method("SetParent", 2).invoke(head, false);
				// scaled player rigs (common in gorilla-locomotion games) would scale the HUD too - undo that
				const ls = get3(head, "get_lossyScale");
				hudHeadScale = ls && ls[0] > 1e-4 ? ls[0] : 1;
				call(hudWin.rootT, "set_localPosition", v3(HUD_OFFSET[0] / hudHeadScale, HUD_OFFSET[1] / hudHeadScale, HUD_OFFSET[2] / hudHeadScale));
				call(hudWin.rootT, "set_localRotation", qt([0, 0, 0, 1]));
				hudHead = head; hudRoot = hudWin.root; hudScale = 0;
			}
			if (hudScale !== style.scale) {
				const k = style.scale / hudHeadScale;
				call(hudWin.rootT, "set_localScale", v3(k, k, k));
				hudScale = style.scale; hudWin.appliedScale = style.scale;
			}
			return true;
		} catch (e) { hudHeadFailed = true; hudHead = null; log("HUD follows the head from script (" + e + ")"); return false; }
	}
	function updateHud(): boolean {
		const now = Date.now();
		while (notes.length && notes[0].until < now) notes.shift();
		const show = setHud.v || notes.length > 0;
		const content = now - hudContentAt >= 100 || (show !== !!hudWin.shown);
		if (!show) return content;
		const t = headT();
		if (!t) return content;
		if (hudOnHead(t)) {
			hudWin.placed = true; hudWin.visible = true; hudWin.poseDirty = false;
			if (!content) return false;
		} else {
		const p = get3(t, "get_position"), f = get3(t, "get_forward"), u = get3(t, "get_up");
		if (!p || !f || !u) return content;
		const right = norm(cross(u, f));
		const target = add(add(p, mul(f, HUD_OFFSET[2])), add(mul(right, HUD_OFFSET[0]), mul(u, HUD_OFFSET[1])));
		hudP = hudP ? add(hudP, mul(sub(target, hudP), 0.25)) : target;
		hudF = norm(add(hudF, mul(sub(f, hudF), 0.25)));
		faceAt(hudWin, hudP, sub(hudP, hudF));
		hudWin.P = hudP; hudWin.poseDirty = true; hudWin.placed = true; hudWin.visible = true;
		if (!content) return false;
		}
		hudContentAt = now;

		if (now - fpsAt > 500) { fpsAt = now; fpsShown = fps; }
		if (batteryM && now - batAt > 10000) { batAt = now; try { hud.battery = batteryM.invoke() as number; } catch { hud.battery = -1; } }
		hud.app = appId; hud.fps = fpsShown;

		cur = hudWin; hudWin.rc.length = 0; hudWin.tc.length = 0; hudY = 0;
		if (setHud.v) { try { drawHud(hud); } catch (e) { errOnce("drawHud", e); } }
		if (notes.length) {
			hud.gap(10);
			for (const n of notes) hud.line("> " + n.s, C.Accent, HUD_FONT - 2);
		}
		cur = null;
		return true;
	}

	// ══════════════════════════════════════════════════════════════════════════
	//  NCS MODS (NightclubSimulater) - movement for YOUR player only
	//  HurricaneVR.Framework.Core.Player.HVRPlayerController fields:
	//    MoveSpeed, RunSpeed, JumpVelocity, Gravity, MaxFallSpeed, CanJump,
	//    <CharacterController>k__BackingField
	//  The local controller is taken from NCSPlayerOwnModel.get_PlayerController, so only
	//  your own rig is ever touched (never another player's).
	// ══════════════════════════════════════════════════════════════════════════
	const NCS = { speed: ref(1.0), jump: ref(1.0), lowGrav: ref(false), noclip: ref(false) };
	const ncsPCCls = findClassAnywhere("HurricaneVR.Framework.Core.Player.HVRPlayerController");
	const ncsOwnCls = findClassAnywhere("MTFrame.Contents.GamePlayer.NCSPlayerOwnModel");
	const ncs = { pc: null as any, base: null as any, cc: null as any, ccWas: null as boolean | null,
	              nextScan: 0, nextApply: 0, status: "not searched yet", applied: false };

	function ncsGet(pc: any, name: string): any { try { return pc.field(name).value; } catch { return undefined; } }
	function ncsSet(pc: any, name: string, v: any) { try { pc.field(name).value = v; } catch (e) { errOnce("NCS " + name, e); } }

	function ncsController(): any {
		if (ncs.pc && alive(ncs.pc)) return ncs.pc;
		if (ncs.pc) { ncs.pc = null; ncs.base = null; ncs.cc = null; ncs.ccWas = null; ncs.status = "player changed - searching"; }
		const now = Date.now();
		if (now < ncs.nextScan) return null;
		ncs.nextScan = now + 2000;                     // lookups are expensive; retry every 2s
		let pc: any = null;
		const own = ncsOwnCls ? objectOf(ncsOwnCls) : null;
		if (own) { try { const c = own.method("get_PlayerController", 0).invoke(); if (c && !c.isNull()) pc = c; } catch {} }
		if (!pc && ncsPCCls) {                          // fallback: only if there is exactly one controller (= yours)
			const all = objectsOf(ncsPCCls);
			if (all.length === 1) pc = all[0];
		}
		if (!pc) { ncs.status = own ? "player found, controller not ready" : "not in the club yet"; return null; }
		ncs.pc = keep(pc);
		ncs.base = {
			move: ncsGet(pc, "MoveSpeed"), run: ncsGet(pc, "RunSpeed"), jump: ncsGet(pc, "JumpVelocity"),
			grav: ncsGet(pc, "Gravity"), fall: ncsGet(pc, "MaxFallSpeed"),
		};
		ncs.status = "controller found (walk " + Number(ncs.base.move).toFixed(1) + ", jump " + Number(ncs.base.jump).toFixed(1) + ")";
		log("NCS: " + ncs.status);
		return ncs.pc;
	}

	function ncsActive(): boolean {
		return NCS.speed.v !== 1 || NCS.jump.v !== 1 || NCS.lowGrav.v || NCS.noclip.v;
	}

	// Runs every frame from the main tick, but only does work 4x a second, and only while
	// something is switched on (or needs restoring).
	function ncsTick() {
		if (!ncsPCCls) return;
		// multiplayer: movement stays normal no matter what set it (menu, REPL ncs.state)
		if (NET.tripped && ncsActive()) { NCS.speed.v = 1; NCS.jump.v = 1; NCS.lowGrav.v = false; NCS.noclip.v = false; }
		const now = Date.now();
		if (now < ncs.nextApply) return;
		ncs.nextApply = now + 250;
		const active = ncsActive();
		if (!active && !ncs.applied) return;            // nothing on, nothing to put back
		const pc = ncsController();
		if (!pc || !ncs.base) return;
		const b = ncs.base;
		// re-applied every 250ms because the game can reset these (respawn, vehicles, menus)
		if (typeof b.move === "number") ncsSet(pc, "MoveSpeed", b.move * NCS.speed.v);
		if (typeof b.run === "number") ncsSet(pc, "RunSpeed", b.run * NCS.speed.v);
		if (typeof b.jump === "number") ncsSet(pc, "JumpVelocity", b.jump * NCS.jump.v);
		if (typeof b.grav === "number") ncsSet(pc, "Gravity", NCS.lowGrav.v ? b.grav * 0.15 : b.grav);
		if (typeof b.fall === "number") ncsSet(pc, "MaxFallSpeed", NCS.lowGrav.v ? b.fall * 0.3 : b.fall);
		if (NCS.jump.v !== 1) ncsSet(pc, "CanJump", true);
		// noclip = your CharacterController off, so nothing blocks you
		if (!ncs.cc || !alive(ncs.cc)) {
			ncs.cc = null;
			const cc = ncsGet(pc, "<CharacterController>k__BackingField");
			if (cc && !cc.isNull()) ncs.cc = keep(cc);
		}
		if (ncs.cc) {
			if (NCS.noclip.v) {
				if (ncs.ccWas === null) { const was = call(ncs.cc, "get_enabled"); ncs.ccWas = was === null ? true : !!was; }
				call(ncs.cc, "set_enabled", false);
			} else if (ncs.ccWas !== null) {
				call(ncs.cc, "set_enabled", ncs.ccWas);
				ncs.ccWas = null;
			}
		}
		ncs.applied = active;                            // after a full restore, stop touching the controller
	}

	function ncsReset() {
		NCS.speed.v = 1; NCS.jump.v = 1; NCS.lowGrav.v = false; NCS.noclip.v = false;
		ncs.nextApply = 0;                               // restore on the next frame
		notify("Movement reset");
	}

	function ncsMods() {
		if (!ncsPCCls) {
			text("HVRPlayerController not found - this tab is for NightclubSimulater.", [1, 0.45, 0.5, 1]);
			return;
		}
		if (NET.tripped) {
			text("Off in multiplayer - " + NET.reason, NET_WARN);
			text("Movement mods and Fly come back on their own when you're solo.", C.TextDisabled);
			return;
		}
		if (collapsingHeader("Movement", true)) {
			sliderFloat("Walk Speed", NCS.speed, 1, 5, 1);
			sliderFloat("Jump Power", NCS.jump, 1, 5, 1);
			checkbox("Low Gravity", NCS.lowGrav, "floaty jumps, slow falls");
			checkbox("Noclip", NCS.noclip, "walk through walls");
			if (button("Reset Movement")) ncsReset();
			text("Status: " + ncs.status, C.TextDisabled);
		}
		if (collapsingHeader("Fly", true)) flySection();
	}

	// ── Fly: drives your fly.js (global Mods) ──
	const FLY = { on: ref(false), speed: ref(8), noclip: ref(true), gaze: ref(false) };
	function flySection() {
		let M: any = (globalThis as any).Mods;
		if (checkbox("Fly", FLY.on, "left stick moves, right stick Y = up / down")) {
			if (!M && FLY.on.v) { loadBuiltin("fly.js"); M = (globalThis as any).Mods; if (M) { M.speed(FLY.speed.v); M.noclip(FLY.noclip.v); M.gaze(FLY.gaze.v); } }
			if (M) M.fly(FLY.on.v); else if (FLY.on.v) { FLY.on.v = false; notify("fly.js failed to load - see Plugins"); }
		}
		if (!M) { text("fly.js: " + builtinState["fly.js"], C.TextDisabled); return; }
		if (sliderFloat("Fly Speed", FLY.speed, 2, 30, 0)) M.speed(FLY.speed.v);
		if (checkbox("Noclip While Flying", FLY.noclip, "pass through walls in the air")) M.noclip(FLY.noclip.v);
		if (checkbox("Look To Fly", FLY.gaze, "fly where you look instead of level")) M.gaze(FLY.gaze.v);
		if (button("Panic (restore everything)")) { M.panic(); FLY.on.v = false; notify("Fly: restored"); }
	}

	interface Plugin {
		name: string; file: string; builtin: boolean; status: string; logs: string[];
		draw: ((ui: any) => void) | null; frame: (() => void) | null; fails: number;
		enabled?: boolean; code?: string; toggle?: { v: boolean };
		props?: PropDef[]; propRefs?: { [key: string]: any }; propBag?: any;
		attaches?: any[];
		replaced?: any[];
		impls?: { method: any; addr: any }[];
		timers?: { kind: "t" | "i"; id: any }[];
		cleanup?: (() => void)[];
		gen?: number;          // bumped on every (re)load; async work from an older load is dropped
		guardHeld?: boolean;   // switched off by the network guard - comes back on when you're solo
	}

	let hookOwner: Plugin | null = null;
	function withOwner<T>(pl: Plugin | null, fn: () => T): T {
		const prev = hookOwner; hookOwner = pl;
		try { return fn(); } finally { hookOwner = prev; }
	}
	let attachOK = false, replaceOK = false;
	try {
		const realAttach = Interceptor.attach.bind(Interceptor);
		const w = function (target: any, cb: any, data?: any) {
			const l = realAttach(target, cb, data);
			if (hookOwner && hookOwner.attaches) hookOwner.attaches.push(l);
			return l;
		};
		(Interceptor as any).attach = w;
		attachOK = (Interceptor as any).attach === w;
	} catch (e) {  }
	try {
		const realReplace = Interceptor.replace.bind(Interceptor);
		const w = function (target: any, rep: any, data?: any) {
			const r = (realReplace as any)(target, rep, data);
			if (hookOwner && hookOwner.replaced) hookOwner.replaced.push(target);
			return r;
		};
		(Interceptor as any).replace = w;
		replaceOK = (Interceptor as any).replace === w;
	} catch (e) {  }
	let implHookOK = false;
	try {
		let proto = (Il2Cpp as any).Method && (Il2Cpp as any).Method.prototype, desc: any = null;
		while (proto && !(desc = Object.getOwnPropertyDescriptor(proto, "implementation"))) proto = Object.getPrototypeOf(proto);
		if (desc && desc.set && desc.configurable !== false) {
			const origSet = desc.set;
			Object.defineProperty(proto, "implementation", {
				configurable: true, enumerable: desc.enumerable, get: desc.get,
				set(this: any, fn: any) {
					if (hookOwner && hookOwner.impls) {
						let addr: any = null;
						try { addr = this.virtualAddress; } catch {}
						hookOwner.impls.push({ method: this, addr });
					}
					origSet.call(this, fn);
				},
			});
			implHookOK = true;
		}
	} catch (e) { log("plugins: can't wrap method.implementation (" + e + ")"); }
	if (!attachOK || !replaceOK) log("plugins: this Frida won't let me track Interceptor hooks - a plugin that uses Interceptor.attach/replace directly will keep those hooks after you switch it off (restart frida to clear them). method.implementation hooks still untrack fine.");
	log("plugins: hook tracking - Interceptor.attach " + (attachOK ? "yes" : "NO") + ", Interceptor.replace " + (replaceOK ? "yes" : "NO") +
		", method.implementation " + (implHookOK ? "yes" : "NO"));
	const pluginList: Plugin[] = [];
	const BUILTIN_NAMES = ["fly.js"];
	const baseName = (f: string) => f.replace(/^\d+_/, "").toLowerCase();       // "1790..._fly.js" -> "fly.js"
	let pluginDir = "", pluginsScanned = false, pluginScanPending = false;

	function libc(name: string, ret: string, args: string[]): any {
		const p = Module.findGlobalExportByName(name);
		return p ? new NativeFunction(p, ret as any, args as any) : null;
	}
	const c_opendir = libc("opendir", "pointer", ["pointer"]), c_readdir = libc("readdir", "pointer", ["pointer"]);
	const c_closedir = libc("closedir", "int", ["pointer"]), c_mkdir = libc("mkdir", "int", ["pointer", "int"]);
	function listJs(dir: string): string[] | null { return listFiles(dir, /\.js$/i); }
	function listFiles(dir: string, re: RegExp): string[] | null {
		if (!c_opendir || !c_readdir) return null;
		const d = c_opendir(Memory.allocUtf8String(dir));
		if (d.isNull()) return null;
		const out: string[] = [];
		try {
			for (let i = 0; i < 500; i++) {
				const ent = c_readdir(d);
				if (ent.isNull()) break;
				const type = ent.add(18).readU8(), name = ent.add(19).readUtf8String() ?? "";
				if ((type === 8 || type === 0) && re.test(name)) out.push(name);
			}
		} finally { if (c_closedir) c_closedir(d); }
		return out.sort();
	}
	const EXAMPLE_PLUGIN = [
		"// example_plugin.js - every .js file in this folder becomes a plugin in the Plugins tab.",
		"//",
		"// EASIEST WAY - declare your settings with props() and the menu draws the controls for you:",
		"//   type \"bool\"   -> checkbox      type \"float\" -> slider     type \"int\"    -> int slider",
		"//   type \"select\" -> dropdown      type \"text\"  -> text field  type \"button\" -> button",
		"//   type \"label\"  -> a line of text",
		"var p = props([",
		"    { type: \"bool\",   key: \"enabled\", label: \"Enabled\", default: false, desc: \"master switch\" },",
		"    { type: \"float\",  key: \"speed\",   label: \"Speed\",   min: 1, max: 20, default: 5, decimals: 1 },",
		"    { type: \"int\",    key: \"count\",   label: \"Count\",   min: 1, max: 30, default: 10 },",
		"    { type: \"select\", key: \"mode\",    label: \"Mode\",    options: [\"Normal\", \"Fast\", \"Insane\"], default: \"Normal\" },",
		"    { type: \"text\",   key: \"itemId\",  label: \"Item id\", default: \"Weapon_0100\" },",
		"    { type: \"button\", label: \"Do The Thing\", onClick: function () {",
		"        // read any setting as p.<key>:",
		"        notify(\"speed=\" + p.speed + \" mode=\" + p.mode + \" enabled=\" + p.enabled);",
		"    } },",
		"]);",
		"",
		"// read your settings anywhere with p.speed, p.mode, p.enabled, p.count, p.itemId ...",
		"onFrame(function () {",
		"    if (!p.enabled) return;",
		"    // runs every frame on Unity's main thread - keep it light",
		"});",
		"",
		"// You can STILL add your own custom widgets below the auto ones if you want:",
		"// tab(function (ui) { ui.text(\"custom row\"); });",
		"",
		"// undo work when the user switches this plugin off:",
		"onDisable(function () { /* put game values back here */ });",
		"",
		"log(\"example plugin loaded - open its section in the Plugins tab\");",
		"",
	].join("\\n");

	function runPlugin(pl: Plugin, code: string) {
		const push = (m: any) => {
			const line = String(m);
			pl.logs.push(line.length > 90 ? line.slice(0, 90) + "..." : line);
			if (pl.logs.length > 6) pl.logs.shift();
			console.log("[" + pl.name + "] " + line);
		};
		const pconsole = { log: push, warn: push, error: push, info: push };
		pl.code = code; pl.attaches = []; pl.replaced = []; pl.impls = []; pl.timers = []; pl.cleanup = []; pl.fails = 0; pl.props = undefined;
		if (pl.enabled === undefined) pl.enabled = true;
		const api = {
			file: pl.file, name: pl.name,
			tab: (fn: any) => { pl.draw = typeof fn === "function" ? fn : null; },
			onFrame: (fn: any) => { pl.frame = typeof fn === "function" ? fn : null; },
			onDisable: (fn: any) => { if (typeof fn === "function") pl.cleanup!.push(fn); },
			props: (defs: any[]) => makeProps(pl, Array.isArray(defs) ? defs : []),
		};
		// Work a plugin schedules (Il2Cpp.perform blocks, timers) only runs while this exact load is
		// still on - so switching it off (or the network guard doing it) can't be undone by a late
		// callback re-installing hooks.
		const gen = pl.gen = (pl.gen ?? 0) + 1;
		const live = () => pl.enabled !== false && pl.gen === gen;
		const pIl2Cpp = new Proxy(Il2Cpp, { get(t: any, k: any) {
			if (k === "perform") return (block: any, flag?: any) => t.perform(() => { if (live()) return withOwner(pl, block); }, flag);
			return Reflect.get(t, k, t);
		} });
		const pSetTimeout = (fn: any, ms?: number, ...a: any[]) => { const id = setTimeout(() => { if (live()) withOwner(pl, () => fn(...a)); }, ms); pl.timers!.push({ kind: "t", id }); return id; };
		const pSetInterval = (fn: any, ms?: number, ...a: any[]) => { const id = setInterval(() => { if (live()) withOwner(pl, () => fn(...a)); }, ms); pl.timers!.push({ kind: "i", id }); return id; };
		const pMain = (fn: any, ms?: number) => (globalThis as any).__imguiMain(() => { if (live()) withOwner(pl, fn); }, ms);
		// Each plugin gets its own Interceptor that records what it hooks, so Off (and the network
		// guard) can remove Interceptor.attach/replace hooks too - this Frida won't let the global
		// Interceptor be wrapped, which used to leave those hooks behind.
		const pInterceptor = new Proxy({} as any, { get(_t: any, k: any) {
			const I = Interceptor as any;
			if (k === "attach") return (target: any, cb: any, data?: any) => {
				const l = data === undefined ? I.attach(target, cb) : I.attach(target, cb, data);
				if (pl.attaches && !pl.attaches.includes(l)) pl.attaches.push(l);
				return l;
			};
			if (k === "replace" || k === "replaceFast") return (target: any, rep: any, data?: any) => {
				const r = data === undefined ? I[k](target, rep) : I[k](target, rep, data);
				if (pl.replaced) pl.replaced.push(target);
				return r;
			};
			if (k === "detachAll") return () => { for (const l of (pl.attaches ?? []).splice(0)) { try { l.detach(); } catch {} } };
			const v = I[k];
			return typeof v === "function" ? v.bind(I) : v;
		} });
		try {
			const fn = new Function("tab", "onFrame", "onDisable", "props", "log", "notify", "ref", "ui", "plugin", "console", "mainThread",
				"Il2Cpp", "setTimeout", "setInterval", "clearTimeout", "clearInterval", "Interceptor", code);
			withOwner(pl, () => fn(api.tab, api.onFrame, api.onDisable, api.props, push, notify, ref, ui, api, pconsole, pMain,
				pIl2Cpp, pSetTimeout, pSetInterval, clearTimeout, clearInterval, pInterceptor));
			pl.status = "loaded";
		} catch (e) {
			pl.status = "error: " + e;
			push("load failed: " + e);
		}
	}

	function disablePlugin(pl: Plugin) {
		if (pl.enabled === false) return;
		pl.enabled = false;
		for (const fn of pl.cleanup ?? []) { try { withOwner(pl, fn); } catch (e) { errOnce(pl.name + " onDisable", e); } }
		for (const t of pl.timers ?? []) { try { t.kind === "t" ? clearTimeout(t.id) : clearInterval(t.id); } catch {} }
		let n = 0;
		for (const l of (pl.attaches ?? []).slice().reverse()) { try { l.detach(); n++; } catch (e) { errOnce(pl.name + " detach", e); } }
		const done = new Set<string>();
		const targets = [...(pl.impls ?? []).map(r => r.addr), ...(pl.replaced ?? [])].reverse();
		for (const tgt of targets) {
			if (!tgt) continue;
			const key = String(tgt);
			if (done.has(key)) continue;
			done.add(key);
			try { Interceptor.revert(tgt); n++; } catch (e) { errOnce(pl.name + " revert", e); }
		}
		try { Interceptor.flush(); } catch {}
		pl.attaches = []; pl.replaced = []; pl.impls = []; pl.timers = []; pl.cleanup = []; pl.draw = null; pl.frame = null;
		pl.status = "off" + (n ? " (" + n + " hooks removed)" : "");
		log("plugin off: " + pl.file + (n ? " - " + n + " hooks removed" : ""));
	}
	function enablePlugin(pl: Plugin) {
		if (pl.enabled) return;
		pl.enabled = true;
		if (pl.code !== undefined) { runPlugin(pl, pl.code); log("plugin on: " + pl.file + " - " + pl.status); }
	}
	function setPlugin(pl: Plugin, on: boolean) {
		if (!on) pl.guardHeld = false;   // you switched it off yourself - the guard won't bring it back
		(globalThis as any).__imguiMain(() => {
			if (on && NET.tripped) {
				pl.guardHeld = true;
				if (pl.toggle) pl.toggle.v = false;
				notify(pl.name + " stays off in multiplayer - it comes on when you're solo");
				return;
			}
			on ? enablePlugin(pl) : disablePlugin(pl);
			if (pl.toggle) pl.toggle.v = !!pl.enabled;
		});
	}
	// The built-in fly.js loads the first time you switch Fly on (from the menu, on the game thread),
	// so loading the menu itself installs nothing beyond the universal build's hooks.
	const builtinState: { [k: string]: string } = { "fly.js": "not loaded - loads when you turn it on" };
	function loadBuiltin(file: "fly.js"): boolean {
		if (pluginList.some(p => p.builtin && p.file === file)) return true;
		if (NET.tripped) { notify("Fly is off in multiplayer - it works when you're solo"); return false; }
		const pl: Plugin = { name: "Fly", file, builtin: true, status: "loading", logs: [], draw: null, frame: null, fails: 0 };
		pluginList.push(pl);
		log("loading built-in " + file);
		runPlugin(pl, BUILTIN_FLY_SRC);
		builtinState[file] = pl.status;
		return pl.status === "loaded";
	}
	function scanPlugins(): number {
		if (!pluginDir) return 0;
		if (c_mkdir) try { c_mkdir(Memory.allocUtf8String(pluginDir), 0o771); } catch {}
		let files = listJs(pluginDir);
		if (files === null) { log("plugins: can't read " + pluginDir); return 0; }
		if (files.length === 0 && !pluginsScanned) {
			try { (File as any).writeAllText(pluginDir + "/example_plugin.js", EXAMPLE_PLUGIN); files = ["example_plugin.js"]; }
			catch (e) { log("plugins: couldn't write the example: " + e); }
		}
		pluginsScanned = true;
		let added = 0;
		for (const f of files) {
			if (pluginList.some(p => p.file === f)) continue;
			if (BUILTIN_NAMES.includes(baseName(f))) {
				pluginList.push({ name: f, file: f, builtin: false, status: "skipped - already built in", logs: [], draw: null, frame: null, fails: 0 });
				continue;
			}
			let code = "";
			try { code = (File as any).readAllText(pluginDir + "/" + f); }
			catch (e) { pluginList.push({ name: f, file: f, builtin: false, status: "can't read: " + e, logs: [], draw: null, frame: null, fails: 0 }); continue; }
			const pl: Plugin = { name: f.replace(/\.js$/i, "").replace(/^\d+_/, ""), file: f, builtin: false, status: "loading", logs: [], draw: null, frame: null, fails: 0 };
			pluginList.push(pl);
			(globalThis as any).__imguiMain(() => {
				// loaded the menu inside a lobby with other people: keep it parked until you're solo
				if (netBlocking()) {
					pl.code = code; pl.enabled = false; pl.guardHeld = true;
					pl.status = "held - multiplayer session (runs when you're solo)";
					log("plugin held (multiplayer): " + pl.file);
					return;
				}
				runPlugin(pl, code);
			});
			added++;
		}
		log("plugins: " + added + " loaded from " + pluginDir);
		return added;
	}
	function requestScan() {
		if (pluginScanPending || !pluginDir) return;
		pluginScanPending = true;
		setTimeout(() => Il2Cpp.perform(() => { try { scanPlugins(); } finally { pluginScanPending = false; } }), 0);
	}
	function pluginsFrame() {
		if (!pluginDir) {
			let base = "";
			try { base = String(need(asmCore, "UnityEngine.Application").method("get_persistentDataPath", 0).invoke().content); } catch {}
			if (!base && appId) base = "/sdcard/Android/data/" + appId + "/files";
			if (base) { pluginDir = base + "/imgui_plugins"; soundDir = base + "/imgui_sounds"; requestScan(); try { loadSettings(); } catch (e) { errOnce("load settings", e); } }
		}
		for (const pl of pluginList) {
			if (!pl.frame || pl.enabled === false) continue;
			try { pl.frame(); pl.fails = 0; }
			catch (e) { errOnce(pl.name + " onFrame", e); if (++pl.fails >= 3) { pl.frame = null; pl.status = "onFrame switched off: " + e; } }
		}
	}
	interface PropDef {
		type: "bool" | "float" | "int" | "select" | "text" | "button" | "label";
		key?: string; label?: string; desc?: string;
		min?: number; max?: number; decimals?: number;
		default?: any; options?: string[]; values?: string[];
		onClick?: () => void;
	}
	function makeProps(pl: Plugin, defs: PropDef[]): any {
		pl.props = defs.filter(d => d && d.type);
		pl.propRefs = pl.propRefs ?? {};
		const bag: any = {};
		for (const d of pl.props) {
			if (!d.key || d.type === "button" || d.type === "label") continue;
			const def = d.default !== undefined ? d.default
				: d.type === "bool" ? false
				: d.type === "select" ? (d.options?.[0] ?? "")
				: d.type === "text" ? (d.values?.[0] ?? "")
				: (d.min ?? 0);
			const r = pl.propRefs[d.key] ?? (pl.propRefs[d.key] = ref(
				d.type === "select" ? Math.max(0, (d.options ?? []).indexOf(def))
				: d.type === "text" ? Math.max(0, (d.values ?? [def]).indexOf(def))
				: def));
			Object.defineProperty(bag, d.key, {
				enumerable: true,
				get: () => d.type === "select" ? (d.options ?? [])[r.v] ?? ""
					: d.type === "text" ? ((d.values && d.values.length) ? d.values[r.v] ?? "" : (r.strv ?? def))
					: r.v,
				set: (v: any) => {
					if (d.type === "select") { const i = (d.options ?? []).indexOf(v); if (i >= 0) r.v = i; }
					else if (d.type === "text") { if (d.values && d.values.length) { const i = d.values.indexOf(v); if (i >= 0) r.v = i; } else r.strv = v; }
					else r.v = v;
				},
			});
		}
		pl.propBag = bag;
		return bag;
	}
	function drawProps(pl: Plugin) {
		if (!pl.props) return;
		for (const d of pl.props) {
			const r = d.key ? pl.propRefs![d.key] : null;
			try {
				switch (d.type) {
					case "bool":   if (r) checkbox(d.label ?? d.key!, r, d.desc); break;
					case "float":  if (r) sliderFloat(d.label ?? d.key!, r, d.min ?? 0, d.max ?? 1, d.decimals ?? 2); break;
					case "int":    if (r) sliderInt(d.label ?? d.key!, r, d.min ?? 0, d.max ?? 10); break;
					case "select": if (r) combo(d.label ?? d.key!, r, d.options ?? []); break;
					case "text":   drawTextProp(pl, d, r); break;
					case "button": if (button(d.label ?? d.key ?? "Button") && d.onClick) { try { withOwner(pl, d.onClick); } catch (e) { errOnce(pl.name + " " + (d.key ?? "button"), e); } } break;
					case "label":  text(d.label ?? "", C.TextDisabled); break;
				}
			} catch (e) { errOnce(pl.name + " prop " + (d.key ?? d.type), e); }
		}
	}
	function drawTextProp(pl: Plugin, d: PropDef, r: any) {
		const hasList = !!(d.values && d.values.length);
		if (!hasList) {
			// free text: typed on the in-menu keyboard (plugins.set(...) from the REPL still works too)
			const tr = { get v(): string { return String(r.strv ?? d.default ?? ""); }, set v(s: string) { r.strv = s; } };
			inputText((d.label ?? d.key!) + "###prop:" + pl.name + ":" + d.key, tr);
			if (d.desc) { sameLine(); text(d.desc, C.TextDisabled); }
			return;
		}
		if (button((d.label ?? d.key!) + ": " + (d.values![r.v] || "(unset)"))) r.v = (r.v + 1) % d.values!.length;
		if (d.desc) { sameLine(); text(d.desc, C.TextDisabled); }
	}

	function pluginPage(pl: Plugin) {
		if (pl.props && pl.props.length) drawProps(pl);
		if (pl.draw) {
			try { pl.draw(ui); }
			catch (e) { pl.draw = null; pl.status = "tab switched off: " + e; notify(pl.name + ": tab error"); }
		} else if (!(pl.props && pl.props.length)) text(pl.status === "loaded" ? "(this plugin has no tab UI - it just runs)" : pl.status, C.TextDisabled);
		separator();
		text(pl.file + " - " + pl.status, C.TextDisabled);
		for (const l of pl.logs) text(l, C.TextDisabled);
	}
	function pluginsTab() {
		const list = filePlugins();
		text("Folder: " + (pluginDir || "resolving..."), C.TextDisabled);
		if (NET.tripped) {
			text("Multiplayer - plugins are off: " + NET.reason, NET_WARN);
			text("They come back on by themselves once you're solo.", C.TextDisabled);
		}
		if (button("Load New Plugins")) { requestScan(); notify("Scanning plugins folder"); }
		sameLine(); if (button("All On")) for (const pl of list) setPlugin(pl, true);
		sameLine(); if (button("All Off")) for (const pl of list) setPlugin(pl, false);
		if (!list.length) text("No plugins yet - put .js files in the folder above, then Load New Plugins.", C.TextDisabled);
		for (const pl of list) {
			const on = !!pl.enabled;
			const tag = pl.status.startsWith("error") ? "   [ERROR]" : on ? "   [ON]" : "   [OFF]";
			if (!collapsingHeader(pl.name + tag + "###plugin:" + pl.file, false)) continue;
			indent(12);
			const t = pl.toggle ?? (pl.toggle = ref(on));
			if (checkbox("Enabled", t, pl.file + " - " + pl.status)) setPlugin(pl, t.v);
			if (on) {
				const nh = hookCount(pl);
				text("hooks recorded: " + nh + " (Off removes these)", C.TextDisabled);
				if (nh === 0 && /\.implementation\s*=|Interceptor\.(attach|replace)/.test(pl.code ?? ""))
					text("this plugin hooks but none were recorded - Off can't undo them; restart frida instead", [1, 0.6, 0.4, 1]);
			}
			if (on) {
				if (pl.props && pl.props.length) drawProps(pl);
				if (pl.draw) {
					try { pl.draw(ui); }
					catch (e) { pl.draw = null; pl.status = "settings switched off: " + e; notify(pl.name + ": settings error"); }
				} else if (!(pl.props && pl.props.length) && pl.status.startsWith("loaded")) text("(no settings - it just runs)", C.TextDisabled);
			}
			for (const l of pl.logs) text(l, C.TextDisabled);
			unindent(12);
		}
		spacing();
		text("Built in (NCS MODS tab): fly.js: " + (pluginList.some(p => p.builtin && p.file === "fly.js") ? "loaded" : builtinState["fly.js"].split(" - ")[0]), C.TextDisabled);
	}
	function hookCount(pl: Plugin): number {
		const addrs = new Set([...(pl.impls ?? []).map(r => String(r.addr)), ...(pl.replaced ?? []).map(String)]);
		return (pl.attaches?.length ?? 0) + addrs.size;
	}
	function findPlugin(name: string): Plugin | undefined {
		const n = name.toLowerCase().replace(/\.js$/, "");
		return filePlugins().find(p => p.name.toLowerCase() === n || p.file.toLowerCase().replace(/\.js$/, "") === n);
	}
	(globalThis as any).plugins = {
		list: () => filePlugins().map(p => p.file + " - " + (p.enabled ? "on, " + hookCount(p) + " hooks" : "off") + " - " + p.status),
		props: (name: string) => { const p = findPlugin(name); if (!p || !p.props) return "no props"; return p.props.filter(d => d.key).map(d => d.key + " = " + JSON.stringify(p.propBag ? p.propBag[d.key!] : undefined)); },
		set: (name: string, key: string, value: any) => { const p = findPlugin(name); if (!p || !p.propBag) return "no plugin/props"; try { p.propBag[key] = value; return key + " = " + JSON.stringify(p.propBag[key]); } catch (e) { return "" + e; } },
		get: (name: string, key: string) => { const p = findPlugin(name); return p && p.propBag ? p.propBag[key] : undefined; },
		on: (name: string) => { const p = findPlugin(name); if (p) setPlugin(p, true); return p ? "switching on " + p.file : "no plugin " + name; },
		off: (name: string) => { const p = findPlugin(name); if (p) setPlugin(p, false); return p ? "switching off " + p.file : "no plugin " + name; },
	};
	const filePlugins = () => pluginList.filter(p => !p.builtin && !p.status.startsWith("skipped"));
	(globalThis as any).ncs = { state: NCS, reset: ncsReset, load: (f: "fly.js") => loadBuiltin(f) };

	// ══════════════════════════════════════════════════════════════════════════
	//  NETWORK GUARD - plugins + movement mods only run while you're solo.
	//  NCS is networked with Photon Fusion. The moment it starts joining or leaving a session
	//  (NetworkRunner.StartGame / Shutdown) every plugin is switched off on the spot - before the
	//  lobby loads or tears down - and NCS MODS movement + Fly go back to normal. They stay off
	//  while the session has other players in it, and come back by themselves once you've been
	//  solo for a few seconds. The plain menu keeps working the whole time.
	// ══════════════════════════════════════════════════════════════════════════
	const NET_POLL_MS = 1000, NET_POLL_TRIPPED_MS = 2000;
	const NET_FIND_MS = 4000;      // heavy FindObjectsOfType scans run at most this often (main-thread cost)
	const NET_HOLD_MS = 6000;      // a join / leave keeps everything off at least this long
	const NET_RELEASE_MS = 4000;   // then it has to look solo this long before plugins come back
	const NET_WARN = [1, 0.75, 0.35, 1];
	const NET = {
		tripped: false, reason: "not checked yet", seen: "not checked yet",
		holdUntil: 0, soloSince: 0, nextPoll: 0, polled: false, transitions: 0, hooks: [] as string[],
		savedMods: null as null | { speed: number; jump: number; lowGrav: boolean; noclip: boolean }, flyWasOn: false,
		runner: null as any, lastFind: 0, modelCount: -1, modelAt: 0,
	};
	const netRunnerCls = findClassAnywhere("Fusion.NetworkRunner");
	const netGet = (k: any, name: string): any => { try { return k ? (k.tryMethod(name, 0) ?? null) : null; } catch { return null; } };
	const netRM = {
		running: netGet(netRunnerCls, "get_IsRunning"), single: netGet(netRunnerCls, "get_IsSinglePlayer"),
		mode: netGet(netRunnerCls, "get_GameMode"), session: netGet(netRunnerCls, "get_SessionInfo"),
	};
	let netSM: { valid: any; players: any; max: any; name: any } | null = null;
	function netCall(m: any, o: any): any {
		if (!m || !o) return undefined;
		try { const b = bindTo(m, o); return b ? b.invoke() : undefined; } catch { return undefined; }
	}
	function netNum(v: any): number {
		if (typeof v === "number") return v;
		if (typeof v === "boolean") return v ? 1 : 0;
		if (v && typeof v.field === "function") { try { return netNum(v.field("value__").value); } catch {} }
		if (v && v.handle) { try { return v.handle.readS32(); } catch {} }
		return NaN;
	}
	// the Fusion session's own player count (what Photon says is in the room)
	function netSession(r: any): { players: number; max: number; name: string } | null {
		const si = netCall(netRM.session, r);
		if (!si || (typeof si.isNull === "function" && si.isNull())) return null;
		if (!netSM) {
			const k = si.class ?? (si.type ? si.type.class : null);
			netSM = { valid: netGet(k, "get_IsValid"), players: netGet(k, "get_PlayerCount"), max: netGet(k, "get_MaxPlayers"), name: netGet(k, "get_Name") };
		}
		if (netSM.valid && netCall(netSM.valid, si) === false) return null;
		const players = netNum(netCall(netSM.players, si)), max = netNum(netCall(netSM.max, si));
		if (!isFinite(players)) return null;
		let name = "";
		try { const s = netCall(netSM.name, si); if (s && s.content != null) name = String(s.content); } catch {}
		return { players, max: isFinite(max) ? max : -1, name };
	}
	// The running NetworkRunner, cached. While a session is live we reuse it every poll and read its
	// player count directly (cheap). FindObjectsOfType (heavy, main-thread) only runs to FIND a runner
	// when we don't have a live one, and at most every NET_FIND_MS - so a full lobby isn't re-scanned
	// every second, which was adding main-thread load exactly when the game is heaviest.
	function netActiveRunner(): any {
		const r = NET.runner;
		if (r && alive(r) && (!netRM.running || netCall(netRM.running, r) !== false)) return r;
		NET.runner = null;
		const now = Date.now();
		if (now < NET.lastFind) return null;
		NET.lastFind = now + NET_FIND_MS;
		for (const cand of objectsOf(netRunnerCls)) {
			if (netRM.running && netCall(netRM.running, cand) === false) continue;
			NET.runner = keep(cand);
			return NET.runner;
		}
		return null;
	}
	// fallback when the session count can't be read: how many player models are in the scene (throttled)
	let netModelCls: any = undefined;
	function netModelCount(): number {
		if (netModelCls === undefined) {
			let k = findClassAnywhere("MTFrame.Contents.GamePlayer.NCSPlayerGameModel");
			if (!k && asmCS) { try { for (const c of asmCS.classes) if (c.name === "NCSPlayerGameModel") { k = c; break; } } catch {} }
			if (k) { try { if (!k.isSubclassOf(UEObject, false)) k = null; } catch {} }
			netModelCls = k ?? null;
		}
		if (!netModelCls || !findAllM) return -1;
		const now = Date.now();
		if (now < NET.modelAt) return NET.modelCount;
		NET.modelAt = now + NET_FIND_MS;
		try { const arr = findAllM.invoke(netModelCls.type.object); NET.modelCount = arr ? arr.length : -1; }
		catch { NET.modelCount = -1; }
		return NET.modelCount;
	}
	function netDetect(): { mp: boolean; why: string } {
		const seen: string[] = [];
		let mp = false, why = "";
		const flag = (w: string) => { mp = true; if (!why) why = w; };
		if (!netRunnerCls) {
			const n = netModelCount();
			seen.push("no Fusion runner class - " + (n >= 0 ? n + " player model(s)" : "can't count players"));
			if (n > 1) flag(n + " players in the lobby");
		} else {
			const r = netActiveRunner();
			if (!r) {
				seen.push("offline (no running session)");
			} else {
				let single = netRM.single ? netCall(netRM.single, r) : undefined;
				if (typeof single !== "boolean" && netRM.mode) { const m = netNum(netCall(netRM.mode, r)); if (isFinite(m)) single = m === 1; }   // GameMode.Single = 1
				if (single === true) {
					seen.push("single-player session");
				} else {
					const s = netSession(r);
					if (s) {
						seen.push("online session" + (s.name ? " '" + s.name + "'" : "") + " - " + s.players + "/" + (s.max > 0 ? s.max : "?") + " players");
						if (s.players > 1) flag(s.players + " players in the session");
					} else {
						const n = netModelCount();
						seen.push("online session - " + (n >= 0 ? n + " player model(s)" : "player count unknown"));
						if (n > 1) flag(n + " players in the lobby");
						else if (n < 0) flag("online session (can't count players)");
					}
				}
			}
		}
		NET.seen = seen.join("; ");
		return { mp, why: why || "solo" };
	}
	function netTrip(why: string) {
		NET.tripped = true; NET.reason = why; NET.soloSince = 0;
		let n = 0;
		for (const pl of pluginList) {
			if (pl.builtin || pl.status.startsWith("skipped") || !pl.enabled) continue;
			pl.guardHeld = true;
			try { disablePlugin(pl); } catch (e) { errOnce("network guard: " + pl.file, e); }
			pl.status = "off - multiplayer (back on when you're solo)";
			if (pl.toggle) pl.toggle.v = false;
			n++;
		}
		if (ncsActive()) {
			NET.savedMods = { speed: NCS.speed.v, jump: NCS.jump.v, lowGrav: NCS.lowGrav.v, noclip: NCS.noclip.v };
			NCS.speed.v = 1; NCS.jump.v = 1; NCS.lowGrav.v = false; NCS.noclip.v = false; ncs.nextApply = 0;
		}
		if (FLY.on.v) { NET.flyWasOn = true; FLY.on.v = false; }
		const M = (globalThis as any).Mods;
		if (M) { try { M.panic(); } catch (e) { errOnce("network guard: fly", e); } }
		log("network guard: " + why + " - " + n + " plugin(s) off" + (NET.savedMods ? ", movement mods reset" : "") + (NET.flyWasOn ? ", fly off" : ""));
		notify("Multiplayer: plugins off (" + why + ")", 4);
	}
	function netRelease() {
		NET.tripped = false; NET.reason = "solo"; NET.soloSince = 0;
		let n = 0;
		for (const pl of pluginList) {
			if (!pl.guardHeld) continue;
			pl.guardHeld = false;
			try { enablePlugin(pl); n++; } catch (e) { errOnce("network guard: " + pl.file, e); }
			if (pl.toggle) pl.toggle.v = !!pl.enabled;
		}
		if (NET.savedMods) {
			const s = NET.savedMods; NET.savedMods = null;
			NCS.speed.v = s.speed; NCS.jump.v = s.jump; NCS.lowGrav.v = s.lowGrav; NCS.noclip.v = s.noclip; ncs.nextApply = 0;
		}
		if (NET.flyWasOn) {
			NET.flyWasOn = false;
			const M = (globalThis as any).Mods;
			if (M) { try { M.speed(FLY.speed.v); M.noclip(FLY.noclip.v); M.gaze(FLY.gaze.v); M.fly(true); FLY.on.v = true; } catch (e) { errOnce("network guard: fly", e); } }
		}
		log("network guard: solo - " + n + " plugin(s) back on");
		notify("Solo: plugins back on", 3);
	}
	function netPoll() {
		NET.polled = true;
		let d: { mp: boolean; why: string };
		try { d = netDetect(); } catch (e) { errOnce("network guard", e); return; }
		const now = Date.now();
		if (d.mp) { NET.soloSince = 0; if (!NET.tripped) netTrip(d.why); else NET.reason = d.why; return; }
		if (!NET.tripped || now < NET.holdUntil) return;      // not tripped, or still inside a join / leave
		if (!NET.soloSince) { NET.soloSince = now; NET.reason = "solo again - plugins back in a few seconds"; }
		if (now - NET.soloSince >= NET_RELEASE_MS) netRelease();
	}
	function netGuardTick() {
		const now = Date.now();
		if (now < NET.nextPoll) return;
		NET.nextPoll = now + (NET.tripped ? NET_POLL_TRIPPED_MS : NET_POLL_MS);
		netPoll();
	}
	function netBlocking(): boolean {
		if (!NET.polled) netPoll();
		return NET.tripped;
	}
	// A join or leave switches everything off right here, synchronously - on the game's own call,
	// before Fusion loads the lobby or tears it down - instead of waiting for the next menu frame.
	function netTransition(what: string) {
		NET.transitions++;
		NET.holdUntil = Date.now() + NET_HOLD_MS; NET.soloSince = 0;
		if (NET.tripped) { NET.reason = what; return; }
		try { netTrip(what); } catch (e) { errOnce("network guard", e); }
	}
	(function netHookTransitions() {
		if (!netRunnerCls) { log("network guard: Fusion.NetworkRunner not found - only counting player models"); return; }
		const done = new Set<string>();
		for (const m of netRunnerCls.methods) {
			if (m.name !== "StartGame" && m.name !== "Shutdown") continue;
			let va: any = null;
			try { va = m.virtualAddress; } catch {}
			if (!va || va.isNull() || done.has(String(va))) continue;
			done.add(String(va));
			const what = m.name === "StartGame" ? "joining a session" : "leaving a session";
			try {
				Interceptor.attach(va, { onEnter() { netTransition(what); } });
				NET.hooks.push(m.name + "/" + m.parameterCount);
			} catch (e) { log("network guard: can't hook NetworkRunner." + m.name + " (" + e + ")"); }
		}
		log("network guard: watching " + (NET.hooks.length ? "NetworkRunner." + NET.hooks.join(", NetworkRunner.") : "no join/leave calls") +
			" - plugins + movement mods only run while you're solo");
	})();
	(globalThis as any).netguard = () => {
		(globalThis as any).__imguiMain(() => {
			try { netPoll(); } catch {}
			const held = pluginList.filter(p => p.guardHeld).map(p => p.file);
			console.log("[imgui] network guard: " + (NET.tripped ? "MULTIPLAYER - plugins off (" + NET.reason + ")" : "solo - plugins allowed") +
				"\n  sees: " + NET.seen +
				"\n  Fusion: " + (netRunnerCls ? "yes" : "no") + "  hooks: " + (NET.hooks.join(", ") || "none") + "  joins/leaves seen: " + NET.transitions +
				"\n  held plugins: " + (held.join(", ") || "none"));
		});
		return "checking on the next frame...";
	};

	const setSize = ref(MENU_SIZE), setWidth = ref(style.width), setLaser = ref(SHOW_LASER), setHold = ref(MENU_HOLD_X ? 0 : 1);
	const setRounding = ref(style.rounding), setTabH = ref(style.pageMode), setWrist = ref(WRIST_MENU ? 0 : 1);
	const setPageH = ref(style.pageH), setOnTop = ref(ALWAYS_ON_TOP), setStab = ref(STABILIZE), setSpin = ref(SPIRAL_SPIN);
	const setFont = ref(0), setOpacity = ref(1), setTheme = ref(Math.max(0, THEME_NAMES.indexOf(THEME)));
	const setLayout = ref(ROW_LAYOUT ? 0 : 1), setPattern = ref(WINDOW_PATTERN), setHud = ref(HUD_ENABLED);
	function applySize() { setMenuScale(UI_SCALE * setSize.v / 100); style.width = setWidth.v; }
	// Settings persist per menu (file name from the menu title) in the game's data folder
	const settingsPath = () => pluginDir ? pluginDir.replace(/\/imgui_plugins$/, "") + "/imgui_settings_" + MENU_TITLE.replace(/[^A-Za-z0-9]+/g, "_") + ".json" : "";
	function saveSettings(): boolean {
		const path = settingsPath();
		if (!path) { notify("Data folder not resolved yet - try again in a second"); return false; }
		const data = {
			size: setSize.v, width: setWidth.v, opacity: setOpacity.v, rounding: setRounding.v, theme: THEME_NAMES[setTheme.v],
			pattern: setPattern.v, spin: setSpin.v, hud: setHud.v, laser: setLaser.v, onTop: setOnTop.v, stabilize: setStab.v,
			hold: setHold.v, pixelFont: glyphOn.v, layout: setLayout.v, pageMode: setTabH.v, pageH: setPageH.v, wrist: setWrist.v,
		};
		try { (File as any).writeAllText(path, JSON.stringify(data, null, 1)); log("settings saved to " + path); return true; }
		catch (e) { notify("Couldn't save settings: " + e); return false; }
	}
	let settingsLoaded = false;
	function loadSettings() {
		if (settingsLoaded) return;
		const path = settingsPath();
		if (!path) return;
		settingsLoaded = true;
		let d: any;
		try { d = JSON.parse(String((File as any).readAllText(path))); } catch { return; }
		const num = (v: any, fb: number) => typeof v === "number" && isFinite(v) ? v : fb, bool = (v: any, fb: boolean) => typeof v === "boolean" ? v : fb;
		setSize.v = num(d.size, setSize.v); setWidth.v = num(d.width, setWidth.v); applySize();
		setOpacity.v = num(d.opacity, setOpacity.v); style.opacity = setOpacity.v;
		setRounding.v = num(d.rounding, setRounding.v); style.rounding = setRounding.v;
		const ti = THEME_NAMES.indexOf(d.theme); if (ti >= 0) { setTheme.v = ti; applyTheme(d.theme); }
		setPattern.v = bool(d.pattern, setPattern.v); setSpin.v = num(d.spin, setSpin.v); style.spin = setSpin.v;
		setHud.v = bool(d.hud, setHud.v); setLaser.v = bool(d.laser, setLaser.v);
		setOnTop.v = bool(d.onTop, setOnTop.v); style.onTop = setOnTop.v;
		setStab.v = bool(d.stabilize, setStab.v); style.stabilize = setStab.v;
		setHold.v = num(d.hold, setHold.v); glyphOn.v = bool(d.pixelFont, glyphOn.v);
		setLayout.v = num(d.layout, setLayout.v); style.rows = setLayout.v === 0;
		setTabH.v = num(d.pageMode, setTabH.v); style.pageMode = setTabH.v;
		setPageH.v = num(d.pageH, setPageH.v); style.pageH = setPageH.v;
		setWrist.v = num(d.wrist, setWrist.v); style.wrist = setWrist.v === 0;
		for (const w of wins.values()) w.placed = false;
		log("settings loaded from " + path);
	}
	function settings() {
		// Size and width only apply on Save: resizing while dragging moved the slider out from under the pointer
		sliderInt("Menu Size %", setSize, 40, 300);
		sliderInt("Menu Width", setWidth, 600, 1400);
		const sizePending = setSize.v !== Math.round(style.scale / UI_SCALE * 100) || setWidth.v !== style.width;
		if (button(sizePending ? "Save Size (not applied yet)" : "Save Size")) { applySize(); saveSettings(); }
		if (sizePending) { sameLine(); if (button("Undo##size")) { setSize.v = Math.round(style.scale / UI_SCALE * 100); setWidth.v = style.width; } }
		if (combo("Menu Position", setWrist, ["Wrist (hold X)", "Floating"])) { style.wrist = setWrist.v === 0; for (const w of wins.values()) place(w); }
		if (combo("Tab Height", setTabH, ["Fixed (scrolls)", "Match Settings", "Fit Content"])) style.pageMode = setTabH.v;
		if (style.pageMode === 0 && sliderInt("Page Height", setPageH, 120, 900)) style.pageH = setPageH.v;
		if (checkbox("Always On Top", setOnTop, "hands never hide the menu")) style.onTop = setOnTop.v;
		if (checkbox("Stabilize", setStab, "no wrist / pointer shake")) style.stabilize = setStab.v;
		if (sliderFloat("Menu Opacity", setOpacity, 0.2, 1)) style.opacity = setOpacity.v;
		if (sliderInt("Rounding", setRounding, 0, 14)) style.rounding = setRounding.v;
		if (combo("Theme", setTheme, THEME_NAMES)) applyTheme(THEME_NAMES[setTheme.v]);
		if (combo("Layout", setLayout, ["Rows", "Compact"])) style.rows = setLayout.v === 0;
		checkbox("Pixel Font", glyphOn, "ProggyClean drawn by the menu (off = game font)");
		checkbox("Background Pattern", setPattern, "spiral rings behind the menu");
		if (setPattern.v && sliderInt("Spiral Spin", setSpin, -120, 120)) style.spin = setSpin.v;
		checkbox("HUD", setHud, "app, FPS, battery, timer");
		checkbox("Laser", setLaser, "pointer beam from your right hand");
		combo("Open With", setHold, ["Hold X", "Toggle X"]);
		const names = loadedFonts.map(f => f.name);
		if (names.length && combo("Font", setFont, names)) selectFont(setFont.v);
		if (button("Save Settings")) { applySize(); if (saveSettings()) notify("Settings saved - they load automatically next time"); }
		if (button("Send Test Notification")) notify("Test notification");
		sameLine();
		if (button("Recenter")) for (const w of wins.values()) place(w);
		if (DISCORD_URL) sameLine();
		if (DISCORD_URL && button("Join Discord")) confirm("Open Discord?", ["This opens " + DISCORD_URL.replace("https://", "") + " in your browser.", "The game will go to the background."],
			"Open", () => { if (!openUrl(DISCORD_URL)) notify("Couldn't open a browser here - " + DISCORD_URL.replace("https://", ""), 10); });
	}
	function info() {
		const bad = [1, 0.45, 0.5, 1];
		text("FPS: " + fps.toFixed(0) + "   |   script cost: " + (perfStats.tickMs + perfStats.lateMs).toFixed(1) + " ms/frame, UI passes " + perfStats.fullPerSec.toFixed(0) + "/s");
		text("App: " + appId);
		text("Frame hook: " + driverSrc + " | head: " + (rig.headSrc || "not found"), rig.head ? C.Text : bad);
		text("Hands: " + (rig.left ? rig.handSrc : "not found (retrying)"), rig.left ? C.Text : bad);
		text("Open: " + openSrc + " | pointer: " + pointerMode, C.Text);
		text("Background: " + (patternTex ? "pattern ok" : patternTried ? "pattern unavailable" : "-"), C.TextDisabled);
		text("Renderer: canvas " + rectMode + (roundOK ? ", rounded (" + meshCache.size + " meshes, " + meshMode + ")" : "") + (topMat ? ", on-top ok" : ""), C.TextDisabled);
		text("Stabilizer: " + (lateActive() ? "render-time anchoring" : "update-time anchoring") + (style.stabilize ? " + jitter filter" : ""), C.TextDisabled);
	}

	let patternTex: any = null, patternTried = false;
	function pickOverload(obj: any, klass: any, name: string, count: number, ok: (ps: any[]) => boolean): any {
		try { const m = obj.method(name, count); if (ok(m.parameters)) return m; } catch {}
		for (const m of klass.methods) {
			if (m.name !== name || m.parameterCount !== count || !ok(m.parameters)) continue;
			const b = bindTo(m, obj);
			if (b) return b;
		}
		throw new Error(name + "/" + count + " overload not found");
	}
	function pickOverloadOrNull(obj: any, klass: any, name: string, count: number, ok: (ps: any[]) => boolean): any {
		try { return pickOverload(obj, klass, name, count, ok); } catch { return null; }
	}
	function uploadTexture(bytes: Uint8Array, n: number): any {
		const Tex2D = asmCore.tryClass("UnityEngine.Texture2D");
		if (!Tex2D) throw new Error("Texture2D stripped");
		const tex = Tex2D.alloc();
		pickOverload(tex, Tex2D, ".ctor", 4, ps => ps[2].type.name.endsWith("TextureFormat") && ps[3].type.name === "System.Boolean")
			.invoke(n, n, 4 , false);
		let uploaded = false;
		try {
			const buf = Memory.alloc(bytes.length);
			buf.writeByteArray(bytes.buffer as ArrayBuffer);
			const m = pickOverloadOrNull(tex, Tex2D, "LoadRawTextureData", 2, ps => ps[0].type.name === "System.IntPtr");
			if (m) { m.invoke(buf, bytes.length); uploaded = true; }
		} catch {}
		if (!uploaded) try {
			const ByteCls = asmCore.tryClass("System.Byte") ?? Il2Cpp.corlib.class("System.Byte");
			const m = pickOverloadOrNull(tex, Tex2D, "LoadRawTextureData", 1, ps => /Byte\[\]$/.test(ps[0].type.name));
			if (m && ByteCls) { m.invoke(rawArray(ByteCls, bytes.length, bytes.buffer as ArrayBuffer)); uploaded = true; }
		} catch {}
		if (!uploaded) try {
			const C32 = asmCore.tryClass("UnityEngine.Color32");
			const m = pickOverloadOrNull(tex, Tex2D, "SetPixels32", 1, ps => /Color32\[\]$/.test(ps[0].type.name));
			if (m && C32) { m.invoke(rawArray(C32, bytes.length / 4, bytes.buffer as ArrayBuffer)); uploaded = true; }
		} catch {}
		if (!uploaded) throw new Error("no usable texture-upload method (LoadRawTextureData / SetPixels32)");
		let applied = false;
		for (const k of [2, 1, 0]) {
			try { const m = tex.method("Apply", k); k === 2 ? m.invoke(false, true) : k === 1 ? m.invoke(false) : m.invoke(); applied = true; break; } catch {}
		}
		if (!applied) throw new Error("Texture2D.Apply stripped");
		try { tex.method("set_wrapMode", 1).invoke(1); } catch {}
		return protectAsset(tex);
	}
	function getPatternTex(): any {
		if (patternTried || !setPattern.v) return patternTex;
		if (!patternStep(2)) return null;
		patternTried = true;
		try { patternTex = uploadTexture(patternBytes!, PAT_N); log("background pattern ready"); }
		catch (e) { log("background pattern off: " + e); }
		patternBytes = null;
		return patternTex;
	}

	const MeshCls = asmCore.tryClass("UnityEngine.Mesh");
	const CanvasRendererCls = asmUIM.tryClass("UnityEngine.CanvasRenderer");
	const UIImage = asmUI.tryClass("UnityEngine.UI.Image");
	const VertexHelper = asmUI.tryClass("UnityEngine.UI.VertexHelper");
	const Color32Cls = asmCore.tryClass("UnityEngine.Color32");
	const Vector4Cls = asmCore.tryClass("UnityEngine.Vector4");
	const RectTransformCls = asmCore.tryClass("UnityEngine.RectTransform");

	const B_BG = 0, B_PATTERN = 1, B_ROW = 2, B_FRAME = 3, B_FILL = 4, B_TEXT = 5, B_POPUP = 6, B_POPUPROW = 7,
	      B_POPUPTEXT = 8, B_MODAL = 9, B_MODALTEXT = 10, B_CURSOR = 11, NBUCKETS = 12;
	const RECT_BUCKET = [B_BG, B_ROW, B_FRAME, B_FILL, B_POPUP, B_POPUPROW, B_MODAL, B_CURSOR];
	const textBucket = (l: number) => l >= L_MODAL ? B_MODALTEXT : l >= L_POPUP ? B_POPUPTEXT : B_TEXT;

	let shapesTried = false, rectMode: "mesh" | "image" | "none" = "none", roundOK = false;
	let circleTex: any = null, ringTex: any = null, triTex: any = null, glyphTex: any = null, unitMesh: any = null, quadMesh: any = null, uiMat: any = null, topMat: any = null;
	let meshMode: "" | "arrays" | "vh" = "";
	const meshCache = new Map<string, any>();

	function rawArray(klass: any, count: number, data: ArrayBuffer): any {
		const arr = Il2Cpp.array(klass, count);
		let base: any = null;
		try { base = arr.elements.handle; } catch {}
		if (!base) base = arr.handle.add(Process.pointerSize * 4);
		base.writeByteArray(data);
		return arr;
	}
	function buildMeshArrays(verts: number[], uvs: number[], tris: number[]): any {
		const mesh = protectAsset(MeshCls.new());
		const n = verts.length / 3;
		mesh.method("set_vertices", 1).invoke(rawArray(Vector3, n, new Float32Array(verts).buffer as ArrayBuffer));
		mesh.method("set_uv", 1).invoke(rawArray(Vector2, n, new Float32Array(uvs).buffer as ArrayBuffer));
		let coloured = false;
		if (Color32Cls) try { mesh.method("set_colors32", 1).invoke(rawArray(Color32Cls, n, new Uint8Array(n * 4).fill(255).buffer as ArrayBuffer)); coloured = true; } catch {}
		if (!coloured) mesh.method("set_colors", 1).invoke(rawArray(ColorCls, n, new Float32Array(n * 4).fill(1).buffer as ArrayBuffer));
		const ia = rawArray(Il2Cpp.corlib.class("System.Int32"), tris.length, new Int32Array(tris).buffer as ArrayBuffer);
		const attempts: (() => void)[] = [
			() => mesh.method("set_triangles", 1).invoke(ia),
			() => mesh.method("SetTriangles", 2).invoke(ia, 0),
			() => mesh.method("SetIndices", 3).invoke(ia, 0 , 0),
		];
		for (let i = 0; i < attempts.length; i++) {
			try { attempts[i](); return mesh; } catch (e) { if (i === attempts.length - 1) throw e; }
		}
		return mesh;
	}
	let vhAddVert: { v4: boolean } | null = null;
	function buildMeshVH(verts: number[], uvs: number[], tris: number[]): any {
		if (!VertexHelper || !Color32Cls) throw new Error("VertexHelper unavailable");
		const vh = VertexHelper.new();
		const add = pickOverload(vh, VertexHelper, "AddVert", 3, ps => ps[1].type.name.endsWith("Color32") && /Vector[24]$/.test(ps[2].type.name));
		if (!vhAddVert) vhAddVert = { v4: add.parameters ? String(add.parameters[2].type.name).endsWith("Vector4") : false };
		const white = (() => { const p = Memory.alloc(4); p.writeU32(0xffffffff); return new Il2Cpp.ValueType(p, Color32Cls.type); })();
		for (let i = 0; i < verts.length / 3; i++) {
			const uv = vhAddVert.v4 ? vt(Vector4Cls, [uvs[i * 2], uvs[i * 2 + 1], 0, 0]) : v2(uvs[i * 2], uvs[i * 2 + 1]);
			add.invoke(v3(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]), white, uv);
		}
		const tri = vh.method("AddTriangle", 3);
		for (let i = 0; i < tris.length; i += 3) tri.invoke(tris[i], tris[i + 1], tris[i + 2]);
		const mesh = protectAsset(MeshCls.new());
		vh.method("FillMesh", 1).invoke(mesh);
		try { vh.method("Dispose", 0).invoke(); } catch {}
		return mesh;
	}
	function buildMesh(verts: number[], uvs: number[], tris: number[]): any {
		if (meshMode !== "vh") {
			try { const m = buildMeshArrays(verts, uvs, tris); meshMode = "arrays"; return m; }
			catch (e) { if (meshMode === "arrays") throw e; log("mesh arrays unavailable (" + e + ") - using VertexHelper"); meshMode = "vh"; }
		}
		return buildMeshVH(verts, uvs, tris);
	}
	function cached(key: string, make: () => any): { mesh: any; owned: boolean } {
		const hit = meshCache.get(key);
		if (hit) return { mesh: hit, owned: false };
		const mesh = make();
		if (meshCache.size < 800) { meshCache.set(key, mesh); return { mesh, owned: false }; }
		return { mesh, owned: true };
	}

	const meshKey = (w: number, h: number, r: number, corners: number) => w + "x" + h + "r" + r + "c" + corners;
	function roundedMesh(w: number, h: number, r: number, corners: number = ALL_CORNERS) {
		w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); r = Math.round(r * 2) / 2;
		return cached(meshKey(w, h, r, corners), () => {
			const xs = [-w / 2, -w / 2 + r, w / 2 - r, w / 2], ys = [h / 2, h / 2 - r, -h / 2 + r, -h / 2];
			const us = [0, 0.5, 0.5, 1], vs = [1, 0.5, 0.5, 0];
			const cornerBit: { [k: string]: number } = { "0,0": 1, "2,0": 2, "2,2": 4, "0,2": 8 };
			const verts: number[] = [], uvs: number[] = [], tris: number[] = [];
			for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
				const bit = cornerBit[i + "," + j];
				const square = bit !== undefined && !(corners & bit);
				const base = verts.length / 3;
				for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
					verts.push(xs[i + di], ys[j + dj], 0);
					uvs.push(square ? 0.5 : us[i + di], square ? 0.5 : vs[j + dj]);
				}
				tris.push(base, base + 1, base + 3, base, base + 3, base + 2);
			}
			return buildMesh(verts, uvs, tris);
		});
	}
	function roundedPolyPoints(w: number, h: number, r: number): number[][] {
		r = Math.max(0, Math.min(r, w / 2, h / 2));
		const seg = 8, pts: number[][] = [[0, 0]];
		const cs = [[-w / 2 + r, h / 2 - r, 180], [w / 2 - r, h / 2 - r, 90], [w / 2 - r, -h / 2 + r, 0], [-w / 2 + r, -h / 2 + r, -90]];
		for (const [cx, cy, a0] of cs) for (let k = 0; k <= seg; k++) {
			const a = (a0 - 90 * k / seg) * Math.PI / 180;
			pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
		}
		return pts;
	}
	const PAT_GX = 28, PAT_GY = 18, LENS_R = 150, LENS_A = 0.55;
	function patternGrid(w: number, h: number, r: number): { pts: number[][]; tris: number[] } {
		r = Math.max(0, Math.min(r, w / 2, h / 2));
		const pts: number[][] = [], tris: number[] = [];
		for (let j = 0; j <= PAT_GY; j++) for (let i = 0; i <= PAT_GX; i++) {
			let x = -w / 2 + w * i / PAT_GX, y = h / 2 - h * j / PAT_GY;
			const ex = w / 2 - r, ey = h / 2 - r;
			if (r > 0 && Math.abs(x) > ex && Math.abs(y) > ey) {
				const cx = Math.sign(x) * ex, cy = Math.sign(y) * ey, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
				if (d > r) { x = cx + dx / d * r; y = cy + dy / d * r; }
			}
			pts.push([x, y]);
		}
		for (let j = 0; j < PAT_GY; j++) for (let i = 0; i < PAT_GX; i++) {
			const a = j * (PAT_GX + 1) + i, b = a + PAT_GX + 1;
			tris.push(a, a + 1, b + 1, a, b + 1, b);
		}
		return { pts, tris };
	}
	// lens: { x, y } in the same centred, y-up space as the points; s = 0..1 strength
	function spiralUVs(pts: number[][], w: number, h: number, angleDeg: number, lens?: { x: number; y: number; s: number }): number[] {
		const cx = w * SPIRAL_CENTER;
		const R = Math.max(Math.hypot(w / 2 + Math.abs(cx), h / 2), 1);
		const k = 0.5 / R, a = -angleDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
		const uvs: number[] = [];
		const ls = lens && lens.s > 0.01 ? lens.s * LENS_A : 0;
		for (const p of pts) {
			let x = p[0], y = p[1];
			if (ls) {
				const lx = x - lens!.x, ly = y - lens!.y, d = Math.hypot(lx, ly);
				if (d < LENS_R) { const f = (1 - d / LENS_R) * (1 - d / LENS_R) * ls; x -= lx * f; y -= ly * f; }
			}
			const dx = (x - cx) * k, dy = y * k;
			uvs.push(0.5 + dx * ca - dy * sa, 0.5 + dx * sa + dy * ca);
		}
		return uvs;
	}
	const same4 = (a: number[] | undefined, b: number[]) => !!a && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
	function setMeshUVs(e: any, uvs: number[]): boolean {
		try {
			const m = M(e.pmesh, "set_uv", 1);
			if (!m || paused(m)) return false;
			const n = uvs.length / 2;
			const arr = Il2Cpp.array(Vector2, n);
			let base: any = null;
			try { base = arr.elements.handle; } catch {}
			(base ?? arr.handle.add(Process.pointerSize * 4)).writeByteArray(new Float32Array(uvs).buffer as ArrayBuffer);
			m.invoke(arr);
			return true;
		} catch (err) { errOnce("spiral uv", err); return false; }
	}

	function assetsAlive(): boolean {
		if (rectMode === "image") return true;
		if (rectMode !== "mesh") return false;
		if (!alive(unitMesh)) return false;
		if (roundOK && (!alive(circleTex) || !alive(ringTex))) return false;
		if ((triTex && !alive(triTex)) || (quadMesh && !alive(quadMesh)) || (glyphTex && !alive(glyphTex))) return false;
		if (topMat && !alive(topMat)) return false;
		return true;
	}
	let lastAssetCheck = 0;
	function rebuildShapes() {
		log("menu assets were freed (scene load) - rebuilding");
		shapesTried = false; roundOK = false; meshMode = "";
		circleTex = ringTex = triTex = glyphTex = unitMesh = quadMesh = uiMat = topMat = null;
		glyphMeshes.clear();
		meshCache.clear();
		for (const w of wins.values()) {
			if (w.root) { try { destroy(w.root); } catch {} }
			w.root = w.rootT = w.canvas = w.canvasT = w.pattern = null;
			w.buckets = []; w.rpool = []; w.tpool = []; w.gpool = []; w.rootOn = false; w.poseDirty = true; w.pattern = null;
			w.cursorEl = undefined; (w as any).haloEl = undefined;
		}
		initShapes();
	}
	function makeShapeMaterial(): any {
		const MatCls = asmCore.tryClass("UnityEngine.Material");
		if (!MatCls || !menuShader) return null;
		const hasShaderCtor = MatCls.methods.some((m: any) => m.name === ".ctor" && m.parameterCount === 1 && m.parameters[0].type.name === "UnityEngine.Shader");
		if (!hasShaderCtor) return null;
		try {
			const m = MatCls.alloc();
			pickOverload(m, MatCls, ".ctor", 1, ps => ps[0].type.name === "UnityEngine.Shader").invoke(menuShader);
			return protectAsset(m);
		} catch (e) { errOnce("make shape material", e); return null; }
	}
	function initShapes() {
		if (shapesTried) return;
		shapesTried = true;
		uiMat = makeShapeMaterial();
		if (uiMat) log("shape material: built on " + menuShaderName);
		if (!uiMat) {
			try { uiMat = keep(Canvas.method("GetDefaultCanvasMaterial", 0).invoke()); if (uiMat) log("shape material: default canvas material"); }
			catch (e) { errOnce("default UI material", e); }
			if (uiMat && menuShader) { try { call(uiMat, "set_shader", menuShader); } catch {} }
		}
		if (uiMat) try {
			const MatCls = need(asmCore, "UnityEngine.Material");
			const m = MatCls.alloc();
			pickOverload(m, MatCls, ".ctor", 1, ps => ps[0].type.name === "UnityEngine.Material").invoke(uiMat);
			if (menuShader) { try { call(m, "set_shader", menuShader); } catch {} }
			let ok = false;
			for (const name of ["SetInt", "SetFloat"]) {
				try {
					pickOverload(m, MatCls, name, 2, ps => ps[0].type.name === "System.String").invoke(Il2Cpp.string("unity_GUIZTestMode"), name === "SetInt" ? 8 : 8.0);
					ok = true; break;
				} catch {}
			}
			if (ok) topMat = protectAsset(m);
		} catch (e) { log("always-on-top unavailable: " + e); }
		try {
			if ((SHAPES as string) === "image") throw new Error("SHAPES = \"image\"");
			if (!MeshCls || !CanvasRendererCls) throw new Error("Mesh/CanvasRenderer stripped");
			unitMesh = buildMesh([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], [0, 1, 3, 0, 3, 2]);
			rectMode = "mesh";
			try { circleTex = uploadTexture(circleBytes, CIRC_N); ringTex = uploadTexture(ringBytes, CIRC_N); roundOK = true; }
			catch (e) { log("rounded corners off (square shapes): " + e); }
			if (roundOK) try {
				quadMesh = buildMesh([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0], [0, 1, 1, 1, 0, 0, 1, 0], [0, 1, 3, 0, 3, 2]);
				triTex = uploadTexture(triBytes, CIRC_N);
			} catch (e) { quadMesh = triTex = null; log("arrow texture off (stepped arrows): " + e); }
			if (PIXEL_FONT) try {
				glyphTex = uploadTexture(glyphAtlasBytes(), GLYPH_TEX);
				try { glyphTex.method("set_filterMode", 1).invoke(0); } catch {}
				log("text: ProggyClean pixel font (drawn by the menu)");
			} catch (e) { glyphTex = null; log("pixel font off, using a Unity font: " + e); }
		} catch (e) {
			rectMode = UIImage ? "image" : "none";
			log("canvas meshes unavailable (" + e + ") - " + (UIImage ? "using square UI.Image shapes" : "no shapes"));
		}
		log("canvas renderer: " + rectMode + (roundOK ? ", rounded corners on" : "") + (meshMode ? " (" + meshMode + ")" : "") +
			(topMat ? ", always-on-top ready" : ""));
	}
	const matFor = () => (style.onTop && topMat) ? topMat : uiMat;

	function ensureWinObjects(w: Win): boolean {
		if (w.root && !alive(w.root)) {
			for (const pool of w.gpool) for (const e of pool) if (e && !e.k.empty) releaseGlyphMesh(e.k.s);
			w.root = w.rootT = w.canvas = w.canvasT = w.pattern = null;
			w.buckets = []; w.rpool = []; w.tpool = []; w.gpool = []; w.rootOn = false; w.poseDirty = true;
		}
		if (w.root) return true;
		if (budget < 4) return false;
		budget -= 4;
		initShapes();
		try {
			const root = newGO("imgui_" + w.title);
			persist(root);
			const rootT = keep(root.method("get_transform").invoke());
			probeStructArrays(rootT);
			const cgo = newGO("imgui_canvas");
			const canvas = keep(addComp(cgo, Canvas));
			const canvasT = keep(cgo.method("get_transform").invoke());
			call(canvasT, "SetParent", rootT, false);
			call(canvasT, "set_localPosition", v3(0, 0, 0));
			call(canvasT, "set_localRotation", qt([0, 0, 0, 1]));
			call(canvasT, "set_localScale", v3(1, 1, 1));
			if (canvas) call(canvas, "set_renderMode", 2);
			const scaler = addComp(cgo, CanvasScaler);
			if (scaler) call(scaler, "set_dynamicPixelsPerUnit", 3.0);
			const buckets: any[] = [];
			for (let b = 0; b < NBUCKETS; b++) {
				const g = newGO("imgui_layer" + b);
				if (b === B_PATTERN || b === B_CURSOR) addComp(g, Canvas);
				const t = keep(g.method("get_transform").invoke());
				call(t, "SetParent", canvasT, false);
				buckets.push(t);
			}
			w.root = root; w.rootT = rootT; w.canvas = canvas; w.canvasT = canvasT; w.buckets = buckets;
			w.rpool = buckets.map(() => []); w.tpool = buckets.map(() => []); w.gpool = buckets.map(() => []);
			w.rootOn = true; w.poseDirty = true;
			return true;
		} catch (e) { errOnce("window objects", e); return false; }
	}

	function makeRect(parentT: any): any {
		const go = newGO("imgui_rect");
		if (RectTransformCls) try { addComp(go, RectTransformCls); } catch {}
		let cr: any = null, img: any = null;
		if (rectMode === "mesh") {
			cr = keep(addComp(go, CanvasRendererCls));
			if (cr) {
				call(cr, "set_materialCount", 1);
				pickOverload(cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(matFor(), 0);
				call(cr, "SetMesh", unitMesh);
				if (circleTex) call(cr, "SetTexture", circleTex);
			}
		} else if (rectMode === "image") {
			img = keep(addComp(go, UIImage));
			if (img) { try { img.method("set_raycastTarget", 1).invoke(false); } catch {} if (topMat && style.onTop) call(img, "set_material", topMat); }
		}
		const tr = keep(go.method("get_transform").invoke());
		call(tr, "SetParent", parentT, false);
		call(tr, "set_localRotation", qt([0, 0, 0, 1]));
		call(tr, "set_localScale", v3(1, 1, 1));
		return { go, tr, cr, img, k: { mk: "unit", tex: TEX_FILL, mat: matFor() } as any };
	}
	function makeText(w: Win, parentT: any): any {
		const go = newGO("imgui_text");
		const txt = keep(addComp(go, UIText));
		const tr = keep(go.method("get_transform").invoke());
		call(tr, "SetParent", parentT, false);
		call(tr, "set_localRotation", qt([0, 0, 0, 1]));
		call(tr, "set_localScale", v3(1, 1, 1));
		let cr: any = null;
		if (txt) {
			call(txt, "set_horizontalOverflow", 1);
			call(txt, "set_verticalOverflow", 1);
			try { txt.method("set_raycastTarget", 1).invoke(false); } catch {}
			if (CanvasRendererCls) cr = keep(getComp(go, CanvasRendererCls));
		}
		if (w.hud && OutlineCls) addComp(go, OutlineCls);
		return { go, tr, txt, cr, k: {} as any };
	}
	function setCull(e: any, on: boolean) {
		if (e.k.cull === on) return;
		if (e.cr && !e.solo) call(e.cr, "set_cull", on);
		else call(e.go, "SetActive", !on);
		e.k.cull = on;
	}
	function hideFrom(list: any[], from: number) {
		for (let j = from; j < list.length; j++) if (list[j]) setCull(list[j], true);
	}

	function syncRect(w: Win, b: number, i: number, c: RCmd) {
		const pool = w.rpool[b];
		let e = pool[i];
		if (!e) {
			if (budget <= 0 || rectMode === "none") return;
			budget--;
			try { e = pool[i] = makeRect(w.buckets[b]); } catch (err) { errOnce("rect", err); return; }
		}
		const k = e.k;
		setCull(e, false);
		const px = c.x + c.w / 2, py = -(c.y + c.h / 2);
		if (k.px !== px || k.py !== py) { call(e.tr, "set_localPosition", v3(px, py, 0)); k.px = px; k.py = py; }
		const rot = c.rot ?? 0;
		if (k.rot !== rot) {
			const half = -rot * Math.PI / 360;
			call(e.tr, "set_localRotation", qt([0, 0, Math.sin(half), Math.cos(half)]));
			k.rot = rot;
		}
		if (e.img) {
			if (k.w !== c.w || k.h !== c.h) { call(e.tr, "set_sizeDelta", v2(c.w, c.h)); k.w = c.w; k.h = c.h; }
			if (!same4(k.col, c.c)) { call(e.img, "set_color", col(c.c)); k.col = c.c.slice(); }
			return;
		}
		if (!e.cr) return;
		const m = matFor();
		if (k.mat !== m) { pickOverload(e.cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(m, 0); k.mat = m; }
		const tex = c.tex ?? TEX_FILL;
		if (roundOK && k.tex !== tex) { call(e.cr, "SetTexture", tex === TEX_RING ? ringTex : tex === TEX_TRI && triTex ? triTex : circleTex); k.tex = tex; }
		const rad = roundOK ? Math.min(c.rad ?? 0, c.w / 2, c.h / 2) : 0;
		let sx = c.w, sy = c.h;
		if (tex === TEX_TRI && quadMesh) {
			if (k.mk !== "tri") {
				call(e.cr, "SetMesh", quadMesh);
				if (e.owned) { destroy(e.owned); e.owned = null; }
				k.mk = "tri"; k.mw = -1;
			}
		} else if (rad >= 1) {
			const corners = c.corners ?? ALL_CORNERS;
			const mw = Math.max(1, Math.round(c.w)), mh = Math.max(1, Math.round(c.h)), mr = Math.round(rad * 2) / 2;
			if (k.mw !== mw || k.mh !== mh || k.mr !== mr || k.mc !== corners || k.mk !== "round") {
				try {
					const got = roundedMesh(c.w, c.h, rad, corners);
					call(e.cr, "SetMesh", got.mesh);
					if (e.owned) destroy(e.owned);
					e.owned = got.owned ? got.mesh : null;
					k.mw = mw; k.mh = mh; k.mr = mr; k.mc = corners; k.mk = "round";
				} catch (err) { errOnce("rounded mesh", err); }
			}
			if (k.mk === "round") { sx = 1; sy = 1; }
		} else if (k.mk !== "unit") {
			call(e.cr, "SetMesh", unitMesh);
			if (e.owned) { destroy(e.owned); e.owned = null; }
			k.mk = "unit"; k.mw = -1;
		}
		if (k.w !== sx || k.h !== sy) { call(e.tr, "set_localScale", v3(sx, sy, 1)); k.w = sx; k.h = sy; }
		if (!same4(k.col, c.c)) { call(e.cr, "SetColor", col(c.c)); k.col = c.c.slice(); }
	}
	function syncText(w: Win, b: number, i: number, c: TCmd) {
		const pool = w.tpool[b];
		let e = pool[i];
		if (!e) {
			if (budget <= 0) return;
			budget -= 2;
			try { e = pool[i] = makeText(w, w.buckets[b]); } catch (err) { errOnce("text", err); return; }
		}
		const k = e.k, t = e.txt;
		setCull(e, false);
		const px = c.x + c.w / 2, py = -(c.y + c.h / 2);
		if (k.px !== px || k.py !== py) { call(e.tr, "set_localPosition", v3(px, py, 0)); k.px = px; k.py = py; }
		if (k.w !== c.w || k.h !== c.h) { call(e.tr, "set_sizeDelta", v2(c.w, c.h)); k.w = c.w; k.h = c.h; }
		if (!t) return;
		const m = style.onTop && topMat ? topMat : null;
		if (k.mat !== m && (m || k.mat)) { call(t, "set_material", m ?? uiMat); k.mat = m; }
		const fs = c.fs ?? style.fontSize;
		if (k.fv !== fontVer && font) { call(t, "set_font", font); k.fv = fontVer; }
		if (k.fs !== fs) { call(t, "set_fontSize", fs); k.fs = fs; }
		if (k.a !== c.a) { call(t, "set_alignment", c.a); k.a = c.a; }
		if (k.s !== c.s) { call(t, "set_text", Il2Cpp.string(c.s)); k.s = c.s; }
		if (!same4(k.col, c.c)) { call(t, "set_color", col(c.c)); k.col = c.c.slice(); }
	}
	const glyphMeshes = new Map<string, { mesh: any; refs: number }>();
	function acquireGlyphMesh(str: string): any {
		const hit = glyphMeshes.get(str);
		if (hit) { hit.refs++; return hit.mesh; }
		const q = glyphQuads(str);
		const mesh = buildMesh(q.verts, q.uvs, q.tris);
		glyphMeshes.set(str, { mesh, refs: 1 });
		if (glyphMeshes.size > 400) {
			for (const [key, g] of glyphMeshes) {
				if (glyphMeshes.size <= 300) break;
				if (g.refs <= 0) { destroy(g.mesh); glyphMeshes.delete(key); }
			}
		}
		return mesh;
	}
	function releaseGlyphMesh(str: string | undefined) {
		const g = str !== undefined ? glyphMeshes.get(str) : undefined;
		if (g) g.refs--;
	}
	function syncGlyphText(w: Win, b: number, i: number, c: TCmd) {
		const pool = w.gpool[b];
		let e = pool[i];
		if (!e) {
			if (budget <= 0) return;
			budget--;
			try {
				e = pool[i] = makeRect(w.buckets[b]);
				if (e.cr) call(e.cr, "SetTexture", glyphTex);
			} catch (err) { errOnce("glyph text", err); return; }
		}
		const k = e.k;
		if (!e.cr) return;
		const str = plainText(c.s);
		if (k.s !== str) {
			if (!/[^ ]/.test(str)) { releaseGlyphMesh(k.s); k.s = str; k.empty = true; }
			else try {
				const mesh = acquireGlyphMesh(str);
				call(e.cr, "SetMesh", mesh);
				releaseGlyphMesh(k.s);
				k.s = str; k.empty = false;
			} catch (err) { errOnce("glyph mesh", err); return; }
		}
		if (k.empty) { setCull(e, true); return; }
		setCull(e, false);
		const m = matFor();
		if (k.mat !== m) { pickOverload(e.cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(m, 0); k.mat = m; }
		const sc = (c.fs ?? style.fontSize) / GLYPH_EM;
		let n = 0; for (const _ of str) n++;
		const tw = n * GLYPH_ADV * sc, al = c.a % 3;
		const px = al === 0 ? c.x : al === 1 ? c.x + (c.w - tw) / 2 : c.x + c.w - tw, py = -(c.y + c.h / 2);
		if (k.px !== px || k.py !== py) { call(e.tr, "set_localPosition", v3(px, py, 0)); k.px = px; k.py = py; }
		if (k.w !== sc) { call(e.tr, "set_localScale", v3(sc, sc, 1)); k.w = sc; }
		if (!same4(k.col, c.c)) { call(e.cr, "SetColor", col(c.c)); k.col = c.c.slice(); }
	}
	function syncPattern(w: Win) {
		const want = setPattern.v && !w.hud && !(w.flags && w.flags.noBackground) && rectMode === "mesh" && !!getPatternTex();
		if (!want) { if (w.pattern) setCull(w.pattern, true); return; }
		if (!w.pattern) {
			if (budget <= 0) return;
			budget--;
			try {
				w.pattern = makeRect(w.buckets[B_PATTERN]);
				w.pattern.solo = true;
				if (w.pattern.cr) call(w.pattern.cr, "SetTexture", patternTex);
			} catch (e) { errOnce("pattern", e); return; }
		}
		const e = w.pattern, k = e.k;
		if (!e.cr) return;
		setCull(e, false);
		const m = matFor();
		if (k.mat !== m) { pickOverload(e.cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(m, 0); k.mat = m; }
		const wr = winRadius(), geo = w.W + "x" + w.H + "r" + wr, now = Date.now();
		const angle = style.spin ? ((now - t0) / 1000 * style.spin) % 360 : 0;
		// pointer lens: follows the pointer over this window, eases out where it left
		const over = mouseWin === w && mouseX >= 0 && rt.cursor.v;
		if (over) { k.lx = mouseX - w.W / 2; k.ly = w.H / 2 - mouseY; }
		const target = over ? 1 : 0, ls = k.ls ?? 0;
		const lensS = Math.abs(target - ls) < 0.02 ? target : ls + (target - ls) * 0.22;
		const lens = lensS > 0.01 ? { x: k.lx, y: k.ly, s: lensS } : undefined;
		const lensMoved = lensS !== ls || (lens && (k.ulx !== k.lx || k.uly !== k.ly));
		if (k.geo !== geo || !e.pmesh) {
			const grid = patternGrid(w.W, w.H, wr), pts = grid.pts, tris = grid.tris;
			try {
				const mesh = buildMesh(pts.flatMap(p => [p[0], p[1], 0]), spiralUVs(pts, w.W, w.H, angle, lens), tris);
				if (e.pmesh) destroy(e.pmesh);
				e.pmesh = mesh; e.ppts = pts; e.ptris = tris;
				call(e.cr, "SetMesh", mesh);
				call(e.tr, "set_localPosition", v3(w.W / 2, -w.H / 2, 0));
				call(e.tr, "set_localScale", v3(1, 1, 1));
				k.geo = geo; k.angle = angle; k.at = now; k.ls = lensS; k.ulx = k.lx; k.uly = k.ly;
			} catch (err) { errOnce("pattern mesh", err); }
		} else if (((style.spin && k.angle !== angle) || lensMoved) && now - k.at >= (meshMode === "arrays" ? 33 : 120)) {
			const uvs = spiralUVs(e.ppts, w.W, w.H, angle, lens);
			let ok = meshMode === "arrays" && setMeshUVs(e, uvs);
			if (!ok) {
				try { const m = buildMesh(e.ppts.flatMap((p: number[]) => [p[0], p[1], 0]), uvs, e.ptris); destroy(e.pmesh); e.pmesh = m; ok = true; }
				catch (err) { errOnce("spiral rebuild", err); }
			}
			if (ok) { call(e.cr, "SetMesh", e.pmesh); k.angle = angle; k.at = now; k.ls = lensS; k.ulx = k.lx; k.uly = k.ly; }
		}
		const c = fade(C.Pattern, style.opacity);
		if (!same4(k.col, c)) { call(e.cr, "SetColor", col(c)); k.col = c; }
	}

	function syncWindow(w: Win) {
		if (rectMode !== "none") {
			const now = Date.now();
			if (now - lastAssetCheck > 1000) { lastAssetCheck = now; if (!assetsAlive()) { rebuildShapes(); return; } }
		}
		const show = w.visible && w.placed;
		if (!show) {
			if (w.canvas && w.rootOn && alive(w.root)) { call(w.canvas, "set_enabled", false); w.rootOn = false; }
			return;
		}
		if (!ensureWinObjects(w)) return;
		if (!w.rootOn) { call(w.canvas, "set_enabled", true); w.rootOn = true; }
		if (w.poseDirty || w.appliedScale !== style.scale) pushPose(w);

		const rb = w.rb ?? (w.rb = Array.from({ length: NBUCKETS }, () => [] as RCmd[]));
		const tb = w.tb ?? (w.tb = Array.from({ length: NBUCKETS }, () => [] as TCmd[]));
		for (let b = 0; b < NBUCKETS; b++) { rb[b].length = 0; tb[b].length = 0; }
		for (const c of w.rc) rb[RECT_BUCKET[c.l] ?? B_FRAME].push(c);
		for (const c of w.tc) tb[textBucket(c.l)].push(c);
		for (let b = 0; b < NBUCKETS; b++) {
			const rl = rb[b], tl = tb[b];
			for (let i = 0; i < rl.length; i++) syncRect(w, b, i, rl[i]);
			hideFrom(w.rpool[b], rl.length);
			const glyphs = !w.hud && glyphText();
			for (let i = 0; i < tl.length; i++) glyphs ? syncGlyphText(w, b, i, tl[i]) : syncText(w, b, i, tl[i]);
			hideFrom(w.tpool[b], glyphs ? 0 : tl.length);
			hideFrom(w.gpool[b] ?? [], glyphs ? tl.length : 0);
		}
		syncPattern(w);
		syncCursor(w);
	}
	// soft ring around the pointer while it's over the spiral; fades with the spiral's lens
	const HALO_D = 56;
	function syncHalo(w: Win, show: boolean) {
		const pk = w.pattern ? w.pattern.k : null;
		const s2 = pk && pk.ls ? pk.ls : 0;
		let e = (w as any).haloEl;
		const visible = show && s2 > 0.02 && roundOK && !!ringTex && setPattern.v && !(w.flags && w.flags.noBackground);
		if (!visible) { if (e) setCull(e, true); return; }
		if (!e) {
			try {
				e = (w as any).haloEl = makeRect(w.buckets[B_CURSOR]); e.solo = true;
				call(e.cr, "SetMesh", roundedMesh(HALO_D, HALO_D, HALO_D / 2).mesh);
				call(e.cr, "SetTexture", ringTex);
			} catch (err) { errOnce("halo", err); return; }
		}
		setCull(e, false);
		const k = e.k, m = matFor();
		if (e.cr && k.mat !== m) { pickOverload(e.cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(m, 0); k.mat = m; }
		const c = fade(C.Accent, 0.6 * s2);
		if (!same4(k.col, c)) { call(e.cr, "SetColor", col(c)); k.col = c; }
		const x = Math.round(mouseX * 2) / 2, y = Math.round(mouseY * 2) / 2;
		if (k.px !== x || k.py !== y) { call(e.tr, "set_localPosition", v3(x, -y, 0)); k.px = x; k.py = y; }
		const sc = Math.round((0.85 + 0.15 * s2) * 100) / 100;
		if (k.w !== sc) { call(e.tr, "set_localScale", v3(sc, sc, 1)); k.w = sc; }
	}
	function syncCursor(w: Win) {
		if (!w.root || !w.rootOn) return;
		const show = rt.cursor.v && mouseWin === w && mouseX >= 0;
		syncHalo(w, show);
		let e = w.cursorEl;
		if (!show) { if (e) setCull(e, true); return; }
		if (!e) {
			try { e = w.cursorEl = makeRect(w.buckets[B_CURSOR]); e.solo = true; } catch (err) { errOnce("cursor", err); return; }
			if (e.cr && roundOK) { try { call(e.cr, "SetMesh", roundedMesh(10, 10, 5).mesh); } catch {} }
			else call(e.tr, "set_localScale", v3(10, 10, 1));
		}
		setCull(e, false);
		const k = e.k;
		const m = matFor();
		if (e.cr && k.mat !== m) { pickOverload(e.cr, CanvasRendererCls, "SetMaterial", 2, ps => ps[1].type.name === "System.Int32").invoke(m, 0); k.mat = m; }
		if (!same4(k.col, C.Cursor)) { call(e.cr ?? e.img, e.cr ? "SetColor" : "set_color", col(C.Cursor)); k.col = C.Cursor; }
		const x = Math.round(mouseX * 2) / 2, y = Math.round(mouseY * 2) / 2;
		if (k.px !== x || k.py !== y) { call(e.tr, "set_localPosition", v3(x, -y, 0)); k.px = x; k.py = y; }
	}
	function pushPose(w: Win) {
		if (!w.rootT) return;
		const lp = w.lastP, lq = w.lastQ, P = w.P, q = w.q;
		const moved = !lp || !lq || Math.abs(P[0] - lp[0]) > 1e-4 || Math.abs(P[1] - lp[1]) > 1e-4 || Math.abs(P[2] - lp[2]) > 1e-4 ||
			Math.abs(q[0] - lq[0]) > 5e-5 || Math.abs(q[1] - lq[1]) > 5e-5 || Math.abs(q[2] - lq[2]) > 5e-5 || Math.abs(q[3] - lq[3]) > 5e-5;
		if (moved) {
			call(w.rootT, "set_position", v3(P[0], P[1], P[2]));
			call(w.rootT, "set_rotation", qt(q));
			w.lastP = P.slice(); w.lastQ = q.slice();
		}
		if (w.appliedScale !== style.scale) call(w.rootT, "set_localScale", v3(style.scale, style.scale, style.scale));
		w.poseDirty = false; w.appliedScale = style.scale;
	}

	function makeQuad(name: string, primitive: number): any {
		const go = keep(GameObject.method("CreatePrimitive", 1).invoke(primitive));
		try { go.method("set_name", 1).invoke(Il2Cpp.string(name)); } catch {}
		if (Collider) destroy(getComp(go, Collider));
		const tr = keep(go.method("get_transform").invoke());
		let mat: any = null;
		const ren = getComp(go, Renderer);
		if (ren) {
			mat = keep(call(ren, "get_material"));
			if (mat && menuShader) call(mat, "set_shader", menuShader);
		}
		return { go, tr, mat, k: {} as any };
	}

	let laser: any = null, laserOn = false;
	function syncLaser() {
		const show = setLaser.v && io.open && io.hasRay && pointerMode === "ray";
		if (!show) {
			if (laser && laserOn && alive(laser.go)) { call(laser.go, "SetActive", false); laserOn = false; }
			return;
		}
		if (laser && !alive(laser.go)) laser = null;
		if (!laser) {
			if (budget <= 0) return;
			budget--;
			try {
				laser = makeQuad("imgui_laser", 3);
				persist(laser.go);
				if (laser.mat) call(laser.mat, "set_renderQueue", Q_LASER);
			} catch (e) { errOnce("laser", e); return; }
		}
		if (!laserOn) { call(laser.go, "SetActive", true); laserOn = true; laser.k.o = null; }
		if (laser.mat && !same4(laser.k.col, C.Laser)) { call(laser.mat, "set_color", col(C.Laser)); laser.k.col = C.Laser; }
		const L = mouseWin ? mouseT : 1.5;
		const o = io.rayO, d = io.rayD, lk = laser.k;
		if (lk.o && Math.abs(o[0] - lk.o[0]) < 1e-4 && Math.abs(o[1] - lk.o[1]) < 1e-4 && Math.abs(o[2] - lk.o[2]) < 1e-4 &&
		    Math.abs(d[0] - lk.d[0]) < 1e-4 && Math.abs(d[1] - lk.d[1]) < 1e-4 && Math.abs(d[2] - lk.d[2]) < 1e-4 && Math.abs(L - lk.L) < 1e-3) return;
		lk.o = o.slice(); lk.d = d.slice(); lk.L = L;
		const mid = add(o, mul(d, L / 2));
		const b = basisFacing(d);
		call(laser.tr, "set_position", v3(mid[0], mid[1], mid[2]));
		call(laser.tr, "set_rotation", qt(quatFromBasis(b.r, b.u, b.f)));
		call(laser.tr, "set_localScale", v3(0.003, 0.003, L));
	}

	let budgetHit = false;
	function render(hudContent: boolean) {
		budget = CREATE_BUDGET;
		if (io.pressed && activeId === "") activeId = "##void";
		for (const w of wins.values()) {
			syncWindow(w);
			w.wasVisible = w.visible;
			w.visible = false;
		}
		renderHud(hudContent);
		syncLaser();
		budgetHit = budget <= 0;
		if (!io.down) { activeId = ""; activeWin = null; dragWin = null; }
	}
	function renderLight(hudContent: boolean) {
		budget = CREATE_BUDGET;
		for (const w of wins.values()) {
			if (!w.wasVisible || !w.root || !w.rootOn) continue;
			if (w.poseDirty || w.appliedScale !== style.scale) pushPose(w);
			syncPattern(w);
			syncCursor(w);
		}
		renderHud(hudContent);
		syncLaser();
	}
	function renderHud(content: boolean) {
		if (content) { syncWindow(hudWin); hudWin.shown = hudWin.visible; hudWin.visible = false; }
		else if (hudWin.shown && hudWin.rootT && hudWin.poseDirty) pushPose(hudWin);
	}

	let dbgAsmList: string[] | null = null, dbgClassCount = -1;
	// ══ SOUNDBOARD ══════════════════════════════════════════════════════════════
	// Plays .mp3 / .ogg / .wav files from <game data>/files/imgui_sounds through the menu's own 2D
	// AudioSource, so you hear them wherever you are (local only - it doesn't go into voice chat).
	// Compressed files load through Unity's UnityWebRequest audio loader (the game decodes them);
	// if a game stripped that loader, .wav still works via a small decoder here. Clips are cached.
	let soundDir = "";
	const SB = { files: [] as string[], sel: ref(0), volume: ref(1.0), loop: ref(false), scanned: false,
		status: "", playing: "", mkdir: false, mic: ref(false), hearSelf: ref(true) };
	const sbClips = new Map<string, any>();
	let sbPending: { file: string; req: any; dh: any; started: number } | null = null;
	let sbSrc: any = null, sbGo: any = null;
	const AudioSourceCls = findClassAnywhere("UnityEngine.AudioSource");
	const AudioClipCls = findClassAnywhere("UnityEngine.AudioClip");
	const UWRCls = findClassAnywhere("UnityEngine.Networking.UnityWebRequest");
	const UWRMediaCls = findClassAnywhere("UnityEngine.Networking.UnityWebRequestMultimedia");
	const DHAudioCls = findClassAnywhere("UnityEngine.Networking.DownloadHandlerAudioClip");
	const AUDIO_TYPE: { [ext: string]: number } = { mp3: 13, ogg: 14, wav: 20 };

	// ── Mic mode: Photon Voice's Recorder can take an AudioClip as its source instead of the
	// microphone, so the sound goes out over voice chat. Games on other voice systems (Vivox,
	// Normcore, custom) don't have this and mic mode says so. Your real mic comes back when the
	// sound ends, on Stop, or when mic mode is switched off.
	const RecorderCls = findClassAnywhere("Photon.Voice.Unity.Recorder");
	const mic = { recs: [] as any[], at: 0, live: false, until: 0, vad: new Map<any, any>() };
	function micRecorders(): any[] {
		const now = Date.now();
		if (now - mic.at < 3000 && mic.recs.every(r => alive(r))) return mic.recs;
		mic.at = now;
		mic.recs = objectsOf(RecorderCls).filter(r => !isRemote(r)).map(keep);
		return mic.recs;
	}
	function micRestart(r: any) {
		if (call(r, "RestartRecording") === null) call(r, "RestartRecording", true);
	}
	function micFeed(clip: any, len: number): number {
		if (!RecorderCls) return 0;
		const recs = micRecorders();
		for (const r of recs) {
			if (!mic.vad.has(r)) mic.vad.set(r, call(r, "get_VoiceDetection"));
			call(r, "set_SourceType", 1);                 // 1 = AudioClip
			call(r, "set_AudioClip", clip);
			call(r, "set_LoopAudioClip", SB.loop.v);
			call(r, "set_VoiceDetection", false);         // don't gate quiet parts of the sound
			call(r, "set_TransmitEnabled", true);
			call(r, "set_RecordingEnabled", true);
			micRestart(r);
		}
		mic.live = recs.length > 0;
		mic.until = mic.live && !SB.loop.v && len > 0 ? Date.now() + len * 1000 + 250 : 0;
		return recs.length;
	}
	function micRestore() {
		if (!mic.live) return;
		mic.live = false; mic.until = 0;
		for (const r of mic.recs) {
			if (!alive(r)) continue;
			call(r, "set_SourceType", 0);                 // 0 = Microphone
			call(r, "set_AudioClip", null);
			call(r, "set_LoopAudioClip", false);
			const vad = mic.vad.get(r);
			if (vad !== undefined && vad !== null) call(r, "set_VoiceDetection", !!vad);
			micRestart(r);
		}
		mic.vad.clear();
	}

	function sbScan() {
		SB.scanned = true;
		if (!soundDir) { SB.status = "resolving the game's data folder..."; SB.scanned = false; return; }
		if (!SB.mkdir && c_mkdir) { SB.mkdir = true; try { c_mkdir(Memory.allocUtf8String(soundDir), 0o771); } catch {} }
		const files = listFiles(soundDir, /\.(mp3|ogg|wav)$/i);
		SB.files = files ?? [];
		SB.sel.v = Math.min(SB.sel.v, Math.max(0, SB.files.length - 1));
		SB.status = files === null ? "can't read " + soundDir : SB.files.length + " sound" + (SB.files.length === 1 ? "" : "s");
	}
	function sbSource(): any {
		if (sbSrc && alive(sbSrc)) return sbSrc;
		sbSrc = null;
		if (!AudioSourceCls) return null;
		try {
			if (!sbGo || !alive(sbGo)) { sbGo = newGO("imgui_soundboard"); persist(sbGo); }
			const src = addComp(sbGo, AudioSourceCls);
			if (!src) return null;
			sbSrc = keep(src);
			call(sbSrc, "set_playOnAwake", false);
			call(sbSrc, "set_spatialBlend", 0);     // 2D: same volume wherever you stand
			call(sbSrc, "set_priority", 0);
			return sbSrc;
		} catch (e) { errOnce("soundboard source", e); return null; }
	}
	function sbPlayClip(file: string, clip: any) {
		let len = 0;
		try { len = Number(clip.method("get_length", 0).invoke()); } catch {}
		const src = sbSource();
		if (src) call(src, "Stop");
		const local = !SB.mic.v || SB.hearSelf.v;
		if (local) {
			if (!src) { SB.status = "no AudioSource in this game"; return; }
			call(src, "set_clip", clip);
			call(src, "set_volume", SB.volume.v);
			call(src, "set_loop", SB.loop.v);
			call(src, "Play");
		}
		let where = "";
		if (SB.mic.v) {
			const n = micFeed(clip, len);
			where = n ? " - on voice chat" : " - no voice recorder found (not in a lobby?), local only";
		} else micRestore();
		SB.playing = file;
		SB.status = "playing " + file + (len > 0 ? " (" + len.toFixed(1) + "s)" : "") + where;
	}
	function sbStop() {
		if (sbSrc && alive(sbSrc)) call(sbSrc, "Stop");
		micRestore();
		sbPending = null; SB.playing = ""; SB.status = "stopped";
	}
	function sbPlay(file: string) {
		const cached = sbClips.get(file);
		if (cached && alive(cached)) { sbPlayClip(file, cached); return; }
		sbClips.delete(file);
		const ext = (file.split(".").pop() ?? "").toLowerCase(), path = soundDir + "/" + file;
		if (sbLoadWeb(file, path, AUDIO_TYPE[ext] ?? 13)) return;
		if (ext === "wav") { const clip = sbLoadWav(file, path); if (clip) { sbClips.set(file, clip); sbPlayClip(file, clip); } return; }
		SB.status = "this game has no audio file loader for ." + ext + " - use .wav files";
	}
	// UnityWebRequestMultimedia.GetAudioClip(url, type) when available, else the constructors directly
	function sbLoadWeb(file: string, path: string, type: number): boolean {
		if (!UWRCls || !DHAudioCls) return false;
		const url = Il2Cpp.string("file://" + path);
		let req: any = null, dh: any = null;
		try {
			const get = UWRMediaCls ? UWRMediaCls.methods.find((m: any) => m.name === "GetAudioClip" && m.parameterCount === 2 && m.parameters[0].type.name === "System.String") : null;
			if (get) { req = get.invoke(url, type); dh = req.method("get_downloadHandler", 0).invoke(); }
		} catch (e) { errOnce("GetAudioClip", e); req = null; }
		if (!req) try {
			dh = DHAudioCls.alloc();
			pickOverload(dh, DHAudioCls, ".ctor", 2, ps => ps[0].type.name === "System.String").invoke(url, type);
			req = UWRCls.alloc();
			pickOverload(req, UWRCls, ".ctor", 4, ps => ps[0].type.name === "System.String" && ps[1].type.name === "System.String")
				.invoke(url, Il2Cpp.string("GET"), dh, null);
		} catch (e) { errOnce("audio loader", e); return false; }
		try { req.method("SendWebRequest", 0).invoke(); }
		catch (e) { errOnce("SendWebRequest", e); return false; }
		sbPending = { file, req: keep(req), dh: keep(dh), started: Date.now() };
		SB.status = "loading " + file + "...";
		return true;
	}
	// runs every frame, only while a load is in flight
	function sbPoll() {
		const p = sbPending;
		if (!p) return;
		let done = false;
		try { done = !!p.req.method("get_isDone", 0).invoke(); } catch (e) { errOnce("soundboard poll", e); sbPending = null; return; }
		if (!done) { if (Date.now() - p.started > 15000) { sbPending = null; SB.status = "loading " + p.file + " timed out"; } return; }
		sbPending = null;
		let clip: any = null, err = "";
		try { clip = p.dh.method("get_audioClip", 0).invoke(); } catch {}
		if (!clip || clip.isNull()) { try { err = String(p.req.method("get_error", 0).invoke().content ?? ""); } catch {} }
		try { p.req.method("Dispose", 0).invoke(); } catch {}
		if (clip && !clip.isNull()) {
			try { clip.method("set_hideFlags", 1).invoke(61); } catch {}   // keep it through scene changes
			sbClips.set(p.file, keep(clip));
			sbPlayClip(p.file, clip);
		} else {
			if (/\.wav$/i.test(p.file)) { const c = sbLoadWav(p.file, soundDir + "/" + p.file); if (c) { sbClips.set(p.file, c); sbPlayClip(p.file, c); return; } }
			SB.status = "couldn't load " + p.file + (err ? " (" + err + ")" : "");
			log("soundboard: " + SB.status);
		}
	}
	// 8/16/24-bit PCM and 32-bit float .wav -> AudioClip.Create + SetData
	function sbLoadWav(file: string, path: string): any {
		if (!AudioClipCls) { SB.status = "AudioClip missing"; return null; }
		try {
			const buf: ArrayBuffer = (File as any).readAllBytes(path);
			const raw = new Uint8Array(buf), dv = new DataView(buf);
			const tag = (o: number) => String.fromCharCode(raw[o], raw[o + 1], raw[o + 2], raw[o + 3]);
			if (raw.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") { SB.status = file + " isn't a wav"; return null; }
			let ch = 1, rate = 44100, bits = 16, fmt = 1, off = -1, size = 0;
			for (let pos = 12; pos + 8 <= raw.length;) {
				const id = tag(pos), sz = dv.getUint32(pos + 4, true);
				if (id === "fmt ") { fmt = dv.getUint16(pos + 8, true); ch = Math.max(1, dv.getUint16(pos + 10, true)); rate = dv.getUint32(pos + 12, true); bits = dv.getUint16(pos + 22, true); if (fmt === 0xfffe) fmt = bits === 32 ? 3 : 1; }
				else if (id === "data") { off = pos + 8; size = Math.min(sz, raw.length - off); break; }
				pos += 8 + sz + (sz & 1);
			}
			if (off < 0 || (fmt !== 1 && fmt !== 3)) { SB.status = file + ": unsupported wav encoding"; return null; }
			const bps = bits / 8, frames = Math.floor(size / (bps * ch)), n = frames * ch, out = new Float32Array(n);
			for (let i = 0, o = off; i < n; i++, o += bps) {
				out[i] = fmt === 3 ? dv.getFloat32(o, true)
					: bits === 8 ? (raw[o] - 128) / 128
					: bits === 16 ? dv.getInt16(o, true) / 32768
					: bits === 24 ? ((raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16)) << 8 >> 8) / 8388608
					: dv.getInt32(o, true) / 2147483648;
			}
			const create = AudioClipCls.methods.find((m: any) => m.name === "Create" && m.parameterCount === 5);
			const clip = create.invoke(Il2Cpp.string("sb_" + file), frames, ch, rate, false);
			clip.method("SetData", 2).invoke(rawArray(Il2Cpp.corlib.class("System.Single"), n, out.buffer as ArrayBuffer), 0);
			try { clip.method("set_hideFlags", 1).invoke(61); } catch {}
			return keep(clip);
		} catch (e) { SB.status = "wav load failed: " + e; errOnce("wav", e); return null; }
	}
	function soundboardTab() {
		if (!SB.scanned) sbScan();
		text("Folder: " + (soundDir || "(resolving...)"), C.TextDisabled);
		if (button("Refresh")) sbScan();
		sameLine();
		if (button("Stop")) sbStop();
		sameLine();
		if (button("Play Selected") && SB.files.length) sbPlay(SB.files[SB.sel.v]);
		if (sliderFloat("Volume", SB.volume, 0, 1, 2) && sbSrc && alive(sbSrc)) call(sbSrc, "set_volume", SB.volume.v);
		if (checkbox("Loop", SB.loop) && sbSrc && alive(sbSrc)) call(sbSrc, "set_loop", SB.loop.v);
		if (RecorderCls) {
			if (checkbox("Mic Mode", SB.mic, "others hear it over voice chat") && !SB.mic.v) micRestore();
			if (SB.mic.v) checkbox("Hear It Yourself", SB.hearSelf);
		} else text("Mic Mode: this game doesn't use Photon Voice, so sounds are local only.", C.TextDisabled);
		if (SB.files.length) { if (listBox("##sounds", SB.sel, SB.files, 8)) sbPlay(SB.files[SB.sel.v]); }
		else text("No sounds yet - copy .mp3 files into the folder above, then Refresh.", C.TextDisabled);
		if (SB.status) text(SB.status, C.TextDisabled);
		if (!AudioSourceCls) text("This game has no AudioSource class - the soundboard can't play here.", [1, 0.45, 0.5, 1]);
	}
	(globalThis as any).sb = { play: (f: string) => sbPlay(f), stop: sbStop, mic: (on: boolean = !SB.mic.v) => { SB.mic.v = on; if (!on) micRestore(); return on; }, list: () => { sbScan(); return SB.files; }, dir: () => soundDir };

	function debugTab() {
		if (collapsingHeader("Runtime", true)) {
			text("frame hook: " + driverSrc, C.TextDisabled);
			text("late anchor: " + lateSrc, C.TextDisabled);
			text("pointer: " + pointerMode + "   input: " + openSrc, C.TextDisabled);
			text("script cost: " + (perfStats.tickMs + perfStats.lateMs).toFixed(2) + " ms/frame, " + perfStats.fullPerSec.toFixed(0) + " UI passes/s", C.TextDisabled);
			text("head: " + (rig.head ? "ok" : "-") + "   hands: " + (rig.left && rig.right ? rig.handSrc : "-"), C.TextDisabled);
		}
		if (collapsingHeader("Game", false)) {
			if (dbgClassCount < 0) {
				try {
					let n = 0; const names: string[] = [];
					for (const a of Il2Cpp.domain.assemblies) { try { names.push(a.name); const c = a.image.classCount; if (typeof c === "number") n += c; } catch {} }
					dbgAsmList = names.sort(); dbgClassCount = n;
				} catch { dbgAsmList = []; dbgClassCount = 0; }
			}
			text("app: " + appId, C.TextDisabled);
			text("assemblies: " + (dbgAsmList ? dbgAsmList.length : 0) + "   classes: ~" + dbgClassCount, C.TextDisabled);
			text("il2cpp module @ " + (Il2Cpp.module ? Il2Cpp.module.base : "?"), C.TextDisabled);
			if (button("Log assembly list")) { log("assemblies: " + (dbgAsmList || []).join(", ")); notify("assembly list -> console"); }
		}
		if (collapsingHeader("Visualize", false)) {
			checkbox("Show Bones (demo)", S.showBones);
			checkbox("Show Colliders (demo)", S.showColliders);
			checkbox("Log Hooks (demo)", S.logHooks);
		}
		if (collapsingHeader("Plugins folder", false)) {
			text(pluginDir || "(resolving...)", C.TextDisabled);
			if (button("Open folder path -> console")) { log("plugins folder: " + pluginDir); notify(pluginDir || "not resolved yet"); }
			if (button("Reload plugins")) { requestScan(); notify("scanning plugins"); }
		}
	}
	function filePath(): string {
		const dir = pluginDir || ".../files/imgui_plugins";
		return dir + "/" + DEMO_ITEMS[S.itemPath.v];
	}
	function pluginDirStr(): string { return pluginDir || "(resolving...)"; }

	const ui = {
		begin, end, text, textColored: (c: number[], s: string) => text(s, c), textDisabled: (s: string) => text(s, C.TextDisabled),
		button, checkbox, sliderFloat, sliderInt, combo, collapsingHeader, separator, spacing, sameLine, indent, unindent,
		canvas, selectTab, config: rt, saveSettings: () => { applySize(); if (saveSettings()) notify("Settings saved"); }, laser: () => setLaser, onTop: () => setOnTop,
		setOnTop: (on: boolean) => { setOnTop.v = on; style.onTop = on; },
		logs: () => logLines, clearLogs: () => { logLines.length = 0; },
		dataDir: () => (pluginDir ? pluginDir.replace(/\/imgui_plugins$/, "") : ""),
		readFile: (path: string): string | null => { try { return String((File as any).readAllText(path)); } catch { return null; } },
		writeFile: (path: string, text: string): boolean => { try { (File as any).writeAllText(path, text); return true; } catch (e) { errOnce("write " + path, e); return false; } },
		close: () => { menuForced = false; menuOpen = false; },
		section, endSection,
		progressBar, beginTabBar, tabItem, endTabBar, notice, beginScrollArea, endScrollArea, menuBar, bulletText, textWrapped, radioButton, helpMarker, tooltip, table,
		io: () => ({ mouseX, mouseY, dx: mouseX >= 0 && lastMouse.x >= 0 ? mouseX - lastMouse.x : 0, dy: mouseY >= 0 && lastMouse.y >= 0 ? mouseY - lastMouse.y : 0,
			hovering: !!mouseWin, down: io.down, pressed: io.pressed, released: io.released, scroll: io.scroll, clicks: clickCount, open: io.open, pointer: pointerMode, fps }), treeNode, treePop, inputText, listBox, settings, info, notify, confirm, openUrl, style, ref,
		ncsMods, pluginsTab, plugins: () => filePlugins(), pluginPage, debugTab, soundboardTab, filePath, pluginDir: pluginDirStr,
		theme: (name: string) => applyTheme(name), themes: () => THEME_NAMES.slice(),
		fonts: () => loadedFonts.map(f => f.name),
		recenter: () => { for (const w of wins.values()) place(w); },
		windows: () => [...wins.values()].map(w => ({ title: w.title, visible: w.wasVisible, W: w.W, H: w.H, scroll: w.scroll, collapsed: w.collapsed })),
	};
	(globalThis as any).ui = ui;
	(globalThis as any).pixelfont = (on: boolean = !glyphOn.v) => { glyphOn.v = on; return on ? "pixel font on" : "pixel font off (Unity font)"; };

	let menuOpen = false, menuForced = false, xPrev = false, greeted = false, wasOpen = false, lastTickMs = Date.now();
	let driverSrc = "none", openSrc = "-", pointerMode = "-", triggerSeen = false;
	(globalThis as any).menu = () => { menuForced = !menuForced; menuOpen = menuForced; return menuForced; };

	let gestureOn = false, gestureT = 0;
	function wristGesture(dt: number): boolean {
		const hp = headPose(), lp = leftT ? posOf(leftT) : null;
		if (!hp || !lp) { gestureOn = false; gestureT = 0; return false; }
		const d = sub(lp, hp.p), dist = len(d), c = dot(norm(d), norm(hp.f));
		if (!gestureOn) { gestureT = c > 0.9 && dist < 0.65 ? gestureT + dt : 0; if (gestureT > 0.35) { gestureOn = true; gestureT = 0; } }
		else { gestureT = c < 0.45 || dist > 0.9 ? gestureT + dt : 0; if (gestureT > 0.5) { gestureOn = false; gestureT = 0; } }
		return gestureOn;
	}
	function readXButton(): { pressed: boolean; srcs: string[] } {
		const srcs: string[] = [];
		let pressed = false;
		if (xrReady) { srcs.push("XR"); if (xrButton(4, usagePrimBtn) || xrButton(4, usageSecBtn)) pressed = true; }
		if (ovr.btn) { srcs.push("OVRInput"); if (ovrX()) pressed = true; }
		if (hvrReady()) { srcs.push("HurricaneVR"); if (hvrX()) pressed = true; }
		if (legacyOK !== false && legacyGetKey) {
			const x = legacyKey(KEY_X);
			if (legacyOK) { srcs.push("Unity X"); if (x) pressed = true; }
		}
		return { pressed, srcs };
	}

	function choosePointer(): string {
		if (POINTER_MODE !== "auto") return POINTER_MODE;
		if (rightT) return "ray";
		return "gaze";
	}
	// Until you've clicked once every input source is polled (about 20 game calls a frame with the
	// menu open); after that only the source(s) that actually produced a click are.
	const clickSrc = new Set<string>();
	const clickFrom = (src: string) => { if (!clickSrc.has(src)) { clickSrc.add(src); log("click input: " + src); } return true; };
	function anyClick(): boolean {
		const any = clickSrc.size === 0, use = (src: string) => any || clickSrc.has(src);
		if (xrReady && use("xr") && (xrButton(5, usageTrigBtn) || xrButton(5, usagePrimBtn) || xrButton(4, usagePrimBtn))) return clickFrom("xr");
		if (ovr.axis && use("ovr") && ovrRightTrigger() > TRIG_THRESH) return clickFrom("ovr");
		if (hvr.inputs && use("hvr") && hvrTrigger() > TRIG_THRESH) return clickFrom("hvr");
		if (legacyGetAxis && use("axis") && legacyTrigger() > TRIG_THRESH) return clickFrom("axis");
		if (legacyOK !== false && legacyGetKey && use("keys")) {
			if (legacyKey(KEY_A) || legacyKey(0) || legacyKey(14) || legacyKey(15) || legacyKey(4) || legacyKey(5)) return clickFrom("keys");
		}
		return false;
	}
	let stickSrc = "";
	let dwell = { x: -1, y: -1, t: 0, fired: false };
	function pokeRay(): { o: number[]; d: number[]; down: boolean } | null {
		let tip = get3(rightT, "get_position");
		const fwd = get3(rightT, "get_forward");
		if (!tip || !fwd) return null;
		tip = add(tip, mul(fwd, POKE_REACH));
		let best: Win | null = null, bestD = 1e9;
		for (const w of wins.values()) {
			if (!w.wasVisible || !w.placed) continue;
			const d = dot(sub(tip, w.P), w.f);
			if (Math.abs(d) < Math.abs(bestD)) { bestD = d; best = w; }
		}
		if (!best) return null;
		return { o: sub(tip, mul(best.f, 0.2)), d: best.f, down: bestD > -0.025 && bestD < 0.05 };
	}

	const mainQueue: { at: number; fn: () => void }[] = [];
	(globalThis as any).__imguiMain = (fn: () => void, ms: number = 0) => {
		if (typeof fn === "function") mainQueue.push({ at: Date.now() + (+ms || 0), fn });
	};
	function runMainQueue() {
		if (!mainQueue.length) return;
		const now = Date.now();
		for (let i = 0; i < mainQueue.length;) {
			if (mainQueue[i].at > now) { i++; continue; }
			const job = mainQueue.splice(i, 1)[0];
			try { job.fn(); } catch (e) { errOnce("main-thread task", e); }
		}
	}

	function tick() {
		updateRig();
		runMainQueue();
		initResources();
		if (setPattern.v && !patternTried) patternStep(2);
		if (!greeted) { greeted = true; notify(MENU_TITLE + " loaded"); }
		try { onUpdate(); } catch (e) { errOnce("onUpdate", e); }
		try { netGuardTick(); } catch (e) { errOnce("network guard", e); }
		try { ncsTick(); } catch (e) { errOnce("NCS mods", e); }
		if (sbPending) { try { sbPoll(); } catch (e) { errOnce("soundboard", e); sbPending = null; } }
		if (mic.until && Date.now() > mic.until) { try { micRestore(); } catch (e) { errOnce("mic restore", e); } }
		try { pluginsFrame(); } catch (e) { errOnce("plugins", e); }

		const now = Date.now(), dt = Math.min(0.1, Math.max(0.001, (now - lastTickMs) / 1000));
		lastTickMs = now;
		const xb = readXButton();
		const haveButton = xb.srcs.length > 0;
		const gestureAvail = OPEN_GESTURE && !!leftT && !haveButton;
		const gestureOpen = gestureAvail ? wristGesture(dt) : false;
		openSrc = haveButton ? xb.srcs.join(" / ") : gestureAvail ? "wrist gesture" : "menu() in the REPL";
		if (haveButton) {
			if (setHold.v === 1) {
				if (xb.pressed && !xPrev) { menuOpen = !menuOpen; menuForced = menuOpen; }
				else menuOpen = menuForced;
			} else {
				menuOpen = xb.pressed;
				menuForced = false;
			}
			xPrev = xb.pressed;
		} else if (gestureAvail) {
			menuOpen = gestureOpen || menuForced;
		}
		if (menuOpen && !wasOpen) { wristPosF.reset(); wristDirF.reset(); rayPosF.reset(); rayDirF.reset(); }
		wasOpen = menuOpen;

		pointerMode = choosePointer();
		let rayO: number[] | null = null, rayD: number[] | null = null, down = false;
		if (menuOpen) {
			try {
				if (pointerMode === "ray" && rightT) {
					rayO = get3(rightT, "get_position");
					rayD = get3(rightT, "get_forward");
					if (rayD && RAY_PITCH_DEG !== 0) {
						const up = get3(rightT, "get_up") ?? [0, 1, 0], a = RAY_PITCH_DEG * Math.PI / 180;
						rayD = add(mul(rayD, Math.cos(a)), mul(up, -Math.sin(a)));
					}
					down = anyClick();
					if (down) triggerSeen = true;
					if (!triggerSeen && rightT) { const pr = pokeRay(); if (pr && pr.down) down = true; }
				} else if (pointerMode === "poke" && rightT) {
					const pr = pokeRay();
					if (pr) { rayO = pr.o; rayD = pr.d; down = pr.down; }
				} else if (pointerMode === "gaze") {
					const hp = headPose();
					if (hp) { rayO = hp.p; rayD = hp.f; }
				}
				if (rayO && rayD && style.stabilize && pointerMode !== "poke") { rayO = rayPosF.filter(rayO, now); rayD = norm(rayDirF.filter(rayD, now)); }
			} catch { rayO = rayD = null; }
		}
		let scroll = 0;
		if (menuOpen && rt.stickScroll.v) {
			let y = 0;
			if (ovr.stick && (!stickSrc || stickSrc === "ovr")) { y = ovrRightStickY(); if (Math.abs(y) > 0.2) stickSrc = "ovr"; }
			if (Math.abs(y) < 0.2 && hvr.inputs && (!stickSrc || stickSrc === "hvr")) { y = hvrStickY(); if (Math.abs(y) > 0.2) stickSrc = "hvr"; }
			if (Math.abs(y) < 0.2 && (!stickSrc || stickSrc === "axis")) { y = legacyStickY(); if (Math.abs(y) > 0.2) stickSrc = "axis"; }
			if (Math.abs(y) > 0.2) scroll = -y * SCROLL_SPEED * dt;
		}

		if (menuOpen && !lateActive()) for (const w of wins.values()) if (isWrist(w) && !(activeWin === w && activeId.endsWith("##resize"))) anchorWrist(w);
		for (const w of wins.values()) if (w.follow && w.wasVisible) followWin(w);
		newFrame({ rayO, rayD, down, open: menuOpen, scroll });
		if (pointerMode === "gaze" && menuOpen && mouseWin) {
			if (Math.hypot(mouseX - dwell.x, mouseY - dwell.y) > 8) dwell = { x: mouseX, y: mouseY, t: 0, fired: false };
			else dwell.t += dt;
			if (!dwell.fired && dwell.t > 0.8) { dwell.fired = true; io.pressed = true; io.down = true; }
			else if (dwell.fired && io.down) { io.down = false; io.released = true; io.pressed = false; }
		}
		let animating = false;
		for (const w of wins.values()) if (Math.abs(w.scroll - w.scrollTarget) > 0.5) animating = true;
		idleFrames++;
		const moved = mouseWin !== lastFull.win || Math.abs(mouseX - lastFull.x) >= 1 || Math.abs(mouseY - lastFull.y) >= 1;
		if (io.pressed || io.released) followUp = 2;
		const full = menuOpen !== lastRenderedOpen || budgetHit || animating || followUp > 0 ||
			(menuOpen && (io.pressed || io.released || io.down || io.scroll !== 0 || idleFrames >= (moved && mouseWin ? UI_IDLE_RATE : UI_STILL_RATE)));
		if (followUp > 0 && !io.pressed && !io.released) followUp--;
		const hudContent = updateHud();
		if (full) {
			idleFrames = 0; fullPasses++;
			lastFull.win = mouseWin; lastFull.x = mouseX; lastFull.y = mouseY;
			lastRenderedOpen = menuOpen;
			if (menuOpen) {
				try { drawMenu(ui); } catch (e) { errOnce("drawMenu", e); }
				if (cur) { log("begin() without end() in drawMenu"); cur = null; }
				if (MENU_KEYBOARD) { try { drawKeyboard(); } catch (e) { errOnce("keyboard", e); if (cur) end(); } }
			}
			render(hudContent);
		} else renderLight(hudContent);
		if (pointerMode !== "ray" && laser && laserOn) { call(laser.go, "SetActive", false); laserOn = false; }
	}
	let idleFrames = 0, fullPasses = 0, lastRenderedOpen = false, followUp = 0;
	const lastFull = { win: null as Win | null, x: -1, y: -1 };

	const perfStats = { tickMs: 0, lateMs: 0, frames: 0, fullPerSec: 0, at: Date.now(), acc: 0, lateAcc: 0, n: 0, fulls: 0 };
	function perfSample() {
		const now = Date.now();
		if (now - perfStats.at >= 1000 && perfStats.n > 0) {
			perfStats.tickMs = perfStats.acc / perfStats.n; perfStats.lateMs = perfStats.lateAcc / perfStats.n;
			perfStats.fullPerSec = (fullPasses - perfStats.fulls) * 1000 / (now - perfStats.at);
			perfStats.fulls = fullPasses; perfStats.acc = perfStats.lateAcc = 0; perfStats.n = 0; perfStats.at = now;
		}
	}
	(globalThis as any).perf = () => {
		const s = "script " + (perfStats.tickMs + perfStats.lateMs).toFixed(2) + " ms/frame (tick " + perfStats.tickMs.toFixed(2) +
			" + render-time " + perfStats.lateMs.toFixed(2) + "), full UI passes " + perfStats.fullPerSec.toFixed(0) + "/s, fps " + fps.toFixed(0);
		log(s); return s;
	};

	const Time = asmCore.tryClass("UnityEngine.Time");
	const frameCountM = Time ? Time.tryMethod("get_frameCount", 0) : null;
	let lastFrame = -1, lastTickAt = 0, ticks = 0;
	let multiDriver = false;
	let inTick = false, sceneQuietUntil = 0, tickErrs = 0, tickPauseUntil = 0, tickPauses = 0;
	function tickOnce(src: string) {
		if (inTick) return;
		const nowT = Date.now();
		if (nowT < tickPauseUntil || nowT < sceneQuietUntil) return;
		let f = -1;
		if (multiDriver && frameCountM) { try { f = frameCountM.invoke() as number; } catch {} }
		if (f >= 0) { if (f === lastFrame) return; lastFrame = f; }
		else { const n = Date.now(); if (n - lastTickAt < 4) return; }
		lastTickAt = Date.now();
		if (driverSrc !== src) { driverSrc = src; log("frame hook: " + src); }
		ticks++;
		const t0p = Date.now();
		inTick = true;
		try { tick(); tickErrs = 0; }
		catch (e) {
			errOnce("tick", e);
			if (++tickErrs >= 5) {
				tickErrs = 0; tickPauses++;
				tickPauseUntil = Date.now() + Math.min(30000, 2000 * tickPauses);
				log("frame keeps failing - pausing the menu " + Math.round((tickPauseUntil - Date.now()) / 1000) + "s (" + e + ")");
			}
		}
		finally { inTick = false; }
		perfStats.acc += Date.now() - t0p; perfStats.n++;
		perfSample();
	}
	const origCache = new Map<string, any>();
	function callOriginal(self: any, name: string): any {
		const key = name + "@" + self.handle;
		let m = origCache.get(key);
		if (!m) { m = self.method(name, 0); origCache.set(key, m); }
		return m.invoke();
	}
	function hookStatic(klass: any, name: string, before: boolean, fn: () => void): boolean {
		const m = klass ? klass.tryMethod(name, 0) : null;
		if (!m) return false;
		m.implementation = function (this: any) {
			if (before) fn();
			let r: any;
			try { r = callOriginal(this, name); } catch {}
			if (!before) fn();
			return r;
		};
		return true;
	}

	// Frame drivers. All are Interceptor.attach listeners (the game's own code runs untouched; the old
	// method.implementation replacement pushed every call through JS and back). Several are installed so
	// one always fires, then after ~2 s only the steadiest is kept - each extra listener cost a JS entry
	// plus a Time.frameCount call every frame, menu open or not. If the kept one goes quiet, all come back.
	const driverHooks: { label: string; va: any; enter: boolean; pri: number; l: any; hits: number }[] = [];
	const addDriver = (label: string, va: any, enter: boolean, pri: number) => {
		if (!va || (typeof va.isNull === "function" && va.isNull())) return false;
		driverHooks.push({ label, va, enter, pri, l: null, hits: 0 });
		return true;
	};
	function attachDriver(d: { label: string; va: any; enter: boolean; l: any; hits: number }) {
		if (d.l) return;
		try {
			const fn = () => { d.hits++; tickOnce(d.label); };
			d.l = Interceptor.attach(d.va, d.enter ? { onEnter: fn } : { onLeave: fn });
		} catch (e) { log("frame hook " + d.label + " failed: " + e); }
	}
	let canvasHooked = false;
	try {
		const swrc = Canvas.tryMethod ? Canvas.tryMethod("SendWillRenderCanvases", 0) : Canvas.method("SendWillRenderCanvases", 0);
		// lowest priority: it only fires while some canvas renders, and the menu's own canvases are off when closed
		canvasHooked = !!swrc && addDriver("Canvas.SendWillRenderCanvases", swrc.virtualAddress, true, 0);
	} catch (e) { log("canvas frame hook unavailable: " + e); }
	const ovrUpdate = OVRRigCls ? hookMethodOf(OVRRigCls) : null;
	if (ovrUpdate) addDriver("OVRCameraRig." + ovrUpdate.name, ovrUpdate.virtualAddress, false, 2);
	let backupSrc = "";
	for (const name of EXTRA_FRAME_HOOKS) {
		const k = findClassAnywhere(name);
		const m = k ? hookMethodOf(k) : null;
		if (!m) continue;
		if (addDriver(k.name + "." + m.name, m.virtualAddress, false, 1)) { backupSrc = k.name + "." + m.name; break; }
	}
	for (const d of driverHooks) attachDriver(d);
	multiDriver = driverHooks.filter(d => d.l).length > 1;
	let driverKept = "";
	function electDriver() {
		const live = driverHooks.filter(d => d.l && d.hits > 20);
		if (live.length < 2) return;
		const maxHits = Math.max(...live.map(d => d.hits));
		// steady = fired on most frames; among those prefer the rig / Update hooks over the canvas one
		const keep = live.filter(d => d.hits >= maxHits * 0.8).sort((a, b) => b.pri - a.pri)[0];
		for (const d of driverHooks) if (d !== keep && d.l) { try { d.l.detach(); } catch {} d.l = null; }
		multiDriver = false; driverKept = keep.label;
		log("frame hook: keeping " + keep.label + " only");
	}
	function restoreDrivers() {
		for (const d of driverHooks) { d.hits = 0; attachDriver(d); }
		multiDriver = driverHooks.filter(d => d.l).length > 1;
		driverKept = "";
	}
	setTimeout(() => Il2Cpp.perform(() => { try { electDriver(); } catch (e) { log("frame hook election: " + e); } }), 2500);
	function installFallbackDriver() {
		multiDriver = true;
		if (PlayerCls) {
			const hm = hookMethodOf(PlayerCls);
			if (hm) {
				const hn: string = hm.name;
				hm.implementation = function (this: any) {
					let r: any;
					try { r = this.method(hn, 0).invoke(); } catch {}
					tickOnce(PlayerCls.name + "." + hn);
					return r;
				};
				return log("fallback frame hook: " + PlayerCls.name + "." + hn);
			}
		}
		log("no frame hook fired - is this a Unity IL2CPP game with UI?");
	}
	if (!canvasHooked && !ovrUpdate && !backupSrc) installFallbackDriver();
	setTimeout(() => { if (ticks === 0) Il2Cpp.perform(() => installFallbackDriver()); }, 4000);
	let tickWarned = false;
	setInterval(() => {
		const idle = Date.now() - lastTickAt;
		if (driverKept && idle > 1500) { log("frame hook " + driverKept + " went quiet - re-adding the others"); Il2Cpp.perform(() => { restoreDrivers(); setTimeout(() => Il2Cpp.perform(() => electDriver()), 2500); }); }
		if (ticks > 0 && idle > 5000 && !tickWarned) { tickWarned = true; log("no frame for " + Math.round(idle / 1000) + "s (game paused or loading?) - last hook: " + driverSrc); }
		else if (idle < 1000) tickWarned = false;
	}, 2000);

	function lateAnchor() {
		const t0p = Date.now();
		try {
			if (!menuOpen || !style.wrist || inTick || t0p < sceneQuietUntil || t0p < tickPauseUntil) return;
			lateAt = Date.now();
			for (const w of wins.values()) {
				if (!isWrist(w) || !w.rootT || !w.rootOn) continue;
				if (activeWin === w && activeId.endsWith("##resize")) continue;
				if (anchorWrist(w)) pushPose(w);
			}
		} catch (e) { errOnce("late anchor", e); }
		finally { perfStats.lateAcc += Date.now() - t0p; }
	}
	const lateSrc = (OVRRigCls && OVRRigCls.tryMethod("OnBeforeRenderCallback", 0)) ? (() => {
			try {
				Interceptor.attach(OVRRigCls.tryMethod("OnBeforeRenderCallback", 0).virtualAddress, { onLeave() { if (menuOpen) lateAnchor(); } });
				return "OVRCameraRig.OnBeforeRenderCallback";
			} catch (e) { return "none (" + e + ")"; }
		})() : "none (anchored every frame instead)";

	log("frame hooks: " + driverHooks.filter(d => d.l).map(d => d.label).join(" + ") + " | late anchoring: " + lateSrc);
	log("input: " + (ovr.btn ? "OVRInput X" : legacyGetKey ? "Unity input (X = joystick button 2) / wrist gesture" : "wrist gesture / menu()") +
		(ovr.axis ? " + trigger" : "") + (ovr.stick ? " + stick scroll" : "") + " | pointer: " + POINTER_MODE + " (auto picks ray / poke / gaze)");
	log("ready - rig is detected on the first frames; hold X (or look at your left wrist) to open");

	function compatReport(): string {
		const has = (asm: string, cls: string) => { try { const a = Il2Cpp.domain.tryAssembly(asm); return !!(a && a.image.tryClass(cls)); } catch { return false; } };
		const anyClass = (n: string) => !!findClassAnywhere(n);
		const lines: string[] = [];
		lines.push("=== imgui compatibility ===");
		lines.push("uGUI (required): Canvas=" + has("UnityEngine.UIModule", "UnityEngine.Canvas") +
			" Text=" + has("UnityEngine.UI", "UnityEngine.UI.Text") + " CanvasScaler=" + has("UnityEngine.UI", "UnityEngine.UI.CanvasScaler"));
		lines.push("render: shader=" + (menuShader ? menuShaderName || "ok" : "MISSING") + " material=" + (uiMat ? "ok" : "MISSING") + " font=" + (font ? "ok" : "MISSING") +
			" mesh=" + (asmCore.tryClass("UnityEngine.Mesh") ? "ok" : "no") + " canvasRenderer=" + (asmUIM.tryClass("UnityEngine.CanvasRenderer") ? "ok" : "no"));
		lines.push("frame hook: " + driverSrc);
		lines.push("head: " + (rig.head ? "ok" : "MISSING") + "  hands: " + (rig.left && rig.right ? "ok (" + (rig.handSrc || "?") + ")" : "MISSING - pointer=" + pointerMode));
		lines.push("input: OVRInput=" + (ovr.btn ? "yes" : "no") + " HVR=" + (hvr.inputs ? "yes" : "no") +
			" legacy=" + (legacyGetKey ? "yes" : "no") + " XR-InputDevices=" + (xrReady ? "yes" : "no") + " XRIT=" + anyClass("UnityEngine.XR.Interaction.Toolkit.ActionBasedController"));
		lines.push("VR stack: OVR=" + !!OVRRigCls + " HVR=" + anyClass("HurricaneVR.Framework.Core.Player.HVRPlayerController") +
			" XRIT=" + anyClass("UnityEngine.XR.Interaction.Toolkit.XRController") + " SteamVR=" + anyClass("Valve.VR.SteamVR_Behaviour_Pose"));
		const verdict = (font && menuShader) ? (rig.left && rig.right ? "SHOULD WORK (ray/poke pointer)" : "loads, but no hands yet - uses gaze until hands appear")
			: "MAY NOT RENDER - missing " + (!font ? "font " : "") + (!menuShader ? "shader" : "");
		lines.push("verdict: " + verdict);
		return lines.join("\n");
	}
	(globalThis as any).diag = () => { const r = compatReport(); console.log("[imgui]\n" + r); return r; };
	setTimeout(() => { try { Il2Cpp.perform(() => log("\n" + compatReport())); } catch {} }, 2500);
	} catch (e) {
		const msg = String((e && (e as any).message) || e).replace("[imgui] ", "");
		if (msg.indexOf("UnityEngine.UI") >= 0 || msg.indexOf("stripped") >= 0 || msg.indexOf("not in this game") >= 0)
			console.log("[imgui] LOAD FAILED - this game doesn't ship Unity's legacy UI (uGUI); the menu is built on it and can't render here. (" + msg + ")");
		else
			console.log("[imgui] LOAD FAILED during init: " + msg);
	}
});
