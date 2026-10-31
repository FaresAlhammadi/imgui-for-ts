# astraeus imgui — BepInEx (PC / Mono) build

The VR menu (`fridaimgui.ts`) is built on **frida-il2cpp-bridge**, which only works on
IL2CPP games. Steam Gorilla Tag (and most moddable PC Unity games) are **Mono** builds —
there is no `GameAssembly.dll`, so the Frida menu can't attach. This folder is the menu
rebuilt as a normal **BepInEx 5 plugin** on Unity's immediate-mode GUI (`OnGUI`).

It is styled dark/purple to resemble the original, but it is **not** a pixel-perfect copy of
the spiral menu — the spiral/pixel-font renderer can't be reused on Mono. Every control works
as UI but is a **placeholder** (wired to nothing), same as the universal build. Add your own
logic where the `TODO`/`Click(...)` spots are in `Plugin.cs`.

## 1. Confirm your game is Mono + has BepInEx

- Mono: `<Game>\<Game>_Data\Managed\Assembly-CSharp.dll` exists and there is **no**
  `GameAssembly.dll` next to the .exe. (Gorilla Tag is Mono.)
- Install **BepInEx 5.4.x (x64, Mono)** into the game folder and run the game once so it
  creates `BepInEx\plugins\`. https://github.com/BepInEx/BepInEx/releases

## 2. Build the plugin

Install the .NET SDK (8.0 is fine): https://dotnet.microsoft.com/download

```powershell
cd bepinex_pc
dotnet build -c Release -p:GameDir="C:\Program Files (x86)\Steam\steamapps\common\Gorilla Tag"
```

- `GameDir` must be the folder that holds the game `.exe` **and** the `BepInEx` folder.
- The build reads `UnityEngine*.dll` from `<GameDir>\<Game>_Data\Managed` and `BepInEx.dll`
  from `<GameDir>\BepInEx\core`, so it always matches your game's versions.
- If the game isn't Gorilla Tag, also pass `-p:ManagedDir="<GameDir>\<Game>_Data\Managed"`.

Output: `bin\Release\net46\AstraeusMenu.dll`.

## 3. Install

Copy `AstraeusMenu.dll` into `<GameDir>\BepInEx\plugins\`, then launch the game.

## 4. Use

- **Insert** or **F1** toggles the menu (change the keys in
  `BepInEx\config\com.astraeus.imgui.cfg` after the first run).
- Drag the title bar to move it. Mouse + keyboard work normally; the cursor is freed while
  the menu is open and restored when you close it.

## No .NET / prefer not to build?

Any BepInEx dev tool works — open the folder in Visual Studio / Rider and build, or compile
`Plugin.cs` against your game's `UnityEngine*.dll` + `BepInEx.dll`. The only external types used
are `UnityEngine` (`OnGUI`, `GUI`, `GUILayout`, `Input`, `KeyCode`) and `BepInEx`
(`BaseUnityPlugin`, `ConfigFile`, `KeyboardShortcut`).
