// AstraeusMenu - BepInEx (Mono) port of the imgui menu for PC Unity games (e.g. Steam Gorilla Tag).
//
// The VR/IL2CPP build (fridaimgui.ts) draws its own meshes through frida-il2cpp-bridge, which does
// not exist on a Mono game. This plugin rebuilds the same menu on Unity's immediate-mode GUI (OnGUI),
// which every Mono Unity game ships and which handles the mouse/keyboard for us. It is styled dark /
// purple to resemble the original; it is not a pixel-perfect copy of the spiral menu.
//
// Every control works as UI but is a PLACEHOLDER - nothing here is wired to a game mod, matching the
// universal build's behaviour. Add your own logic in the TODO spots.
//
// Toggle with Insert or F1. Drag the title bar to move it.

using System;
using System.Collections.Generic;
using BepInEx;
using BepInEx.Configuration;
using UnityEngine;

namespace AstraeusMenu
{
    [BepInPlugin(Guid, Name, Version)]
    public class AstraeusPlugin : BaseUnityPlugin
    {
        public const string Guid = "com.astraeus.imgui";
        public const string Name = "astraeus debug imgui";
        public const string Version = "1.0.0";

        // ---- config ----
        private ConfigEntry<KeyboardShortcut> _toggleKey;
        private ConfigEntry<KeyboardShortcut> _altToggleKey;
        private ConfigEntry<float> _scaleCfg;

        // ---- window / ui state ----
        private bool _open = true;
        private Rect _window = new Rect(60, 60, 560, 520);
        private int _tab;
        private Vector2 _scroll;
        private readonly string[] _tabs = { "Player", "Items", "Spawning", "Other Players", "Settings", "About" };
        private string _status = "";
        private float _uiScale = 1f;

        // cursor restore
        private bool _prevVisible;
        private CursorLockMode _prevLock;
        private bool _cursorSaved;

        // ---- placeholder control state ----
        private readonly bool[] _toggles = new bool[8];
        private float _speed = 1f, _flySpeed = 1f, _volume = 1f, _amount = 1f;
        private int _hand, _mode, _players, _selItem, _spawnAmount = 1;
        private string _search = "";
        private readonly List<string> _items = new List<string>();
        private readonly string[] _hands = { "Both", "Left", "Right" };
        private readonly string[] _modes = { "Normal", "Fast", "Chaos" };
        private readonly string[] _playerNames = new string[10];
        private readonly HashSet<string> _warned = new HashSet<string>();

        // ---- style ----
        private GUISkin _skin;
        private Texture2D _winBg, _frameBg, _accentTex, _panelBg;
        private bool _styleReady;

        private void Awake()
        {
            _toggleKey = Config.Bind("General", "ToggleKey", new KeyboardShortcut(KeyCode.Insert), "Show / hide the menu.");
            _altToggleKey = Config.Bind("General", "AltToggleKey", new KeyboardShortcut(KeyCode.F1), "Second show / hide key.");
            _scaleCfg = Config.Bind("General", "Scale", 1.0f, "UI scale (0.6 - 2.0).");
            _uiScale = Mathf.Clamp(_scaleCfg.Value, 0.6f, 2f);

            for (int i = 1; i <= 24; i++) _items.Add("Placeholder Item " + i.ToString("00"));
            for (int i = 0; i < _playerNames.Length; i++) _playerNames[i] = "Placeholder Player " + (i + 1);

            Logger.LogInfo(Name + " " + Version + " loaded - press Insert or F1 to open.");
        }

        private void Update()
        {
            if (_toggleKey.Value.IsDown() || _altToggleKey.Value.IsDown())
                SetOpen(!_open);
        }

        private void SetOpen(bool open)
        {
            _open = open;
            if (open)
            {
                if (!_cursorSaved) { _prevVisible = Cursor.visible; _prevLock = Cursor.lockState; _cursorSaved = true; }
                Cursor.visible = true;
                Cursor.lockState = CursorLockMode.None;
            }
            else if (_cursorSaved)
            {
                Cursor.visible = _prevVisible;
                Cursor.lockState = _prevLock;
                _cursorSaved = false;
            }
        }

        private void LateUpdate()
        {
            // some games relock/hide the cursor every frame; keep it free while open
            if (_open)
            {
                Cursor.visible = true;
                Cursor.lockState = CursorLockMode.None;
            }
        }

        // ---------- colours (Skire theme) ----------
        private static Color Rgba(float r, float g, float b, float a) => new Color(r, g, b, a);
        private static readonly Color CText = Rgba(0.92f, 0.91f, 0.95f, 1f);
        private static readonly Color CTextDim = Rgba(0.60f, 0.57f, 0.68f, 1f);
        private static readonly Color CAccent = Rgba(0.80f, 0.70f, 1f, 1f);
        private static readonly Color CWindow = Rgba(0.055f, 0.045f, 0.085f, 0.97f);
        private static readonly Color CPanel = Rgba(0.10f, 0.08f, 0.15f, 0.97f);
        private static readonly Color CFrame = Rgba(0.30f, 0.26f, 0.42f, 0.95f);
        private static readonly Color CButton = Rgba(0.40f, 0.35f, 0.55f, 0.95f);

        private static Texture2D Solid(Color c)
        {
            var t = new Texture2D(1, 1, TextureFormat.ARGB32, false);
            t.SetPixel(0, 0, c);
            t.wrapMode = TextureWrapMode.Clamp;
            t.Apply();
            return t;
        }

        private void BuildStyle()
        {
            _winBg = Solid(CWindow);
            _panelBg = Solid(CPanel);
            _frameBg = Solid(CFrame);
            _accentTex = Solid(CButton);

            _skin = ScriptableObject.CreateInstance<GUISkin>();
            _skin.box = new GUIStyle();
            _skin.label = new GUIStyle();
            _skin.button = new GUIStyle();
            _skin.toggle = new GUIStyle();
            _skin.textField = new GUIStyle();
            _skin.horizontalSlider = new GUIStyle();
            _skin.horizontalSliderThumb = new GUIStyle();
            _skin.window = new GUIStyle();
            _skin.verticalScrollbar = new GUIStyle();
            _skin.verticalScrollbarThumb = new GUIStyle();

            var font = GUI.skin.font;

            _skin.window.normal.background = _winBg;
            _skin.window.onNormal.background = _winBg;
            _skin.window.border = new RectOffset(8, 8, 8, 8);
            _skin.window.padding = new RectOffset(12, 12, 28, 12);
            _skin.window.normal.textColor = CText;
            _skin.window.onNormal.textColor = CText;
            _skin.window.font = font;
            _skin.window.fontStyle = FontStyle.Bold;
            _skin.window.alignment = TextAnchor.UpperCenter;
            _skin.window.contentOffset = new Vector2(0, 6);

            _skin.label.normal.textColor = CText;
            _skin.label.font = font;
            _skin.label.wordWrap = true;

            _skin.box.normal.background = _panelBg;
            _skin.box.normal.textColor = CText;
            _skin.box.border = new RectOffset(6, 6, 6, 6);
            _skin.box.padding = new RectOffset(10, 10, 8, 8);
            _skin.box.font = font;

            _skin.button.normal.background = _frameBg;
            _skin.button.hover.background = _accentTex;
            _skin.button.active.background = _accentTex;
            _skin.button.onNormal.background = _accentTex;
            _skin.button.normal.textColor = CText;
            _skin.button.hover.textColor = Color.white;
            _skin.button.active.textColor = Color.white;
            _skin.button.onNormal.textColor = Color.white;
            _skin.button.border = new RectOffset(6, 6, 6, 6);
            _skin.button.padding = new RectOffset(10, 10, 6, 6);
            _skin.button.margin = new RectOffset(4, 4, 3, 3);
            _skin.button.font = font;
            _skin.button.alignment = TextAnchor.MiddleCenter;

            _skin.toggle.normal.background = _frameBg;
            _skin.toggle.onNormal.background = _accentTex;
            _skin.toggle.hover.background = _accentTex;
            _skin.toggle.onHover.background = _accentTex;
            _skin.toggle.normal.textColor = CText;
            _skin.toggle.onNormal.textColor = Color.white;
            _skin.toggle.border = new RectOffset(4, 4, 4, 4);
            _skin.toggle.padding = new RectOffset(22, 6, 4, 4);
            _skin.toggle.margin = new RectOffset(4, 4, 3, 3);
            _skin.toggle.font = font;
            _skin.toggle.alignment = TextAnchor.MiddleLeft;

            _skin.textField.normal.background = _frameBg;
            _skin.textField.focused.background = _accentTex;
            _skin.textField.normal.textColor = CText;
            _skin.textField.focused.textColor = Color.white;
            _skin.textField.border = new RectOffset(4, 4, 4, 4);
            _skin.textField.padding = new RectOffset(8, 8, 4, 4);
            _skin.textField.font = font;

            _skin.horizontalSlider.normal.background = _panelBg;
            _skin.horizontalSlider.border = new RectOffset(4, 4, 4, 4);
            _skin.horizontalSlider.fixedHeight = 14;
            _skin.horizontalSliderThumb.normal.background = _accentTex;
            _skin.horizontalSliderThumb.border = new RectOffset(4, 4, 4, 4);
            _skin.horizontalSliderThumb.fixedWidth = 14;
            _skin.horizontalSliderThumb.fixedHeight = 14;

            _skin.verticalScrollbar.normal.background = _panelBg;
            _skin.verticalScrollbarThumb.normal.background = _frameBg;
            _skin.verticalScrollbarThumb.fixedWidth = 10;

            if (_skin.settings != null)
            {
                _skin.settings.selectionColor = CButton;
                _skin.settings.cursorColor = CAccent;
            }

            _styleReady = true;
        }

        private void OnGUI()
        {
            if (!_open) return;
            if (!_styleReady) BuildStyle();

            var prevSkin = GUI.skin;
            var prevMatrix = GUI.matrix;
            GUI.skin = _skin;
            GUI.matrix = Matrix4x4.TRS(Vector3.zero, Quaternion.identity, new Vector3(_uiScale, _uiScale, 1f));

            _window = GUI.Window(0xA57A, _window, DrawWindow, Name);

            GUI.matrix = prevMatrix;
            GUI.skin = prevSkin;
        }

        private void DrawWindow(int id)
        {
            GUILayout.Space(2);
            GUILayout.BeginHorizontal();
            var fps = 1f / Mathf.Max(Time.unscaledDeltaTime, 0.0001f);
            var c = GUI.contentColor; GUI.contentColor = CTextDim;
            GUILayout.Label("FPS: " + fps.ToString("0"), GUILayout.Width(90));
            GUILayout.FlexibleSpace();
            GUILayout.Label("v" + Version, GUILayout.Width(60));
            GUI.contentColor = c;
            GUILayout.EndHorizontal();

            _tab = GUILayout.Toolbar(_tab, _tabs);
            GUILayout.Space(6);

            _scroll = GUILayout.BeginScrollView(_scroll, GUILayout.ExpandHeight(true));
            switch (_tab)
            {
                case 0: TabPlayer(); break;
                case 1: TabItems(); break;
                case 2: TabSpawning(); break;
                case 3: TabOtherPlayers(); break;
                case 4: TabSettings(); break;
                default: TabAbout(); break;
            }
            GUILayout.EndScrollView();

            if (!string.IsNullOrEmpty(_status))
            {
                var cc = GUI.contentColor; GUI.contentColor = CTextDim;
                GUILayout.Label(_status);
                GUI.contentColor = cc;
            }

            GUI.DragWindow(new Rect(0, 0, 100000, 24));
        }

        // ---------- tabs ----------
        private bool Gate(string tab)
        {
            if (_warned.Contains(tab)) return true;
            GUILayout.BeginVertical("box");
            var cc = GUI.contentColor; GUI.contentColor = CAccent;
            GUILayout.Label("Placeholder");
            GUI.contentColor = cc;
            GUILayout.Label("Nothing in this tab is connected to a game mod, so it won't change anything in-game. " +
                            "The controls still work - they just don't run any script.");
            if (GUILayout.Button("Continue", GUILayout.Width(120))) _warned.Add(tab);
            GUILayout.EndVertical();
            return false;
        }

        private void Click(string what) => _status = what + " clicked (placeholder - no script attached)";

        private void Header(string t)
        {
            GUILayout.Space(4);
            var cc = GUI.contentColor; GUI.contentColor = CAccent;
            GUILayout.Label(t);
            GUI.contentColor = cc;
        }

        private float Slider(string label, float v, float min, float max)
        {
            GUILayout.BeginHorizontal();
            GUILayout.Label(label, GUILayout.Width(170));
            v = GUILayout.HorizontalSlider(v, min, max, GUILayout.ExpandWidth(true));
            GUILayout.Label(v.ToString("0.00"), GUILayout.Width(48));
            GUILayout.EndHorizontal();
            return v;
        }

        private int Combo(string label, int idx, string[] opts)
        {
            GUILayout.BeginHorizontal();
            GUILayout.Label(label, GUILayout.Width(170));
            idx = GUILayout.SelectionGrid(idx, opts, opts.Length);
            GUILayout.EndHorizontal();
            return idx;
        }

        private void TabPlayer()
        {
            if (!Gate("Player")) return;
            Header("Movement");
            _toggles[0] = GUILayout.Toggle(_toggles[0], " Placeholder Toggle 1");
            _toggles[1] = GUILayout.Toggle(_toggles[1], " Placeholder Toggle 2");
            _speed = Slider("Placeholder Speed", _speed, 1f, 10f);
            _hand = Combo("Placeholder Hand", _hand, _hands);
            Header("Fly");
            _toggles[2] = GUILayout.Toggle(_toggles[2], " Placeholder Fly");
            _flySpeed = Slider("Fly Speed", _flySpeed, 1f, 20f);
            Header("Actions");
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Placeholder Button 1")) Click("Placeholder Button 1");
            if (GUILayout.Button("Placeholder Button 2")) Click("Placeholder Button 2");
            GUILayout.EndHorizontal();
        }

        private void TabItems()
        {
            if (!Gate("Items")) return;
            GUILayout.BeginHorizontal();
            GUILayout.Label("Search", GUILayout.Width(60));
            _search = GUILayout.TextField(_search ?? "");
            GUILayout.EndHorizontal();
            GUILayout.BeginVertical("box");
            for (int i = 0; i < _items.Count; i++)
            {
                if (!string.IsNullOrEmpty(_search) &&
                    _items[i].IndexOf(_search, StringComparison.OrdinalIgnoreCase) < 0) continue;
                bool sel = _selItem == i;
                bool now = GUILayout.Toggle(sel, " " + _items[i]);
                if (now && !sel) _selItem = i;
            }
            GUILayout.EndVertical();
            GUILayout.Label("Selected: " + _items[Mathf.Clamp(_selItem, 0, _items.Count - 1)]);
            if (GUILayout.Button("Use Selected Item", GUILayout.Width(180))) Click("Use Selected Item");
        }

        private void TabSpawning()
        {
            if (!Gate("Spawning")) return;
            _mode = Combo("Placeholder Mode", _mode, _modes);
            _spawnAmount = Mathf.RoundToInt(Slider("Placeholder Amount", _spawnAmount, 1f, 20f));
            _toggles[3] = GUILayout.Toggle(_toggles[3], " Placeholder Toggle");
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Spawn Placeholder")) Click("Spawn Placeholder");
            if (GUILayout.Button("Clear Placeholders")) Click("Clear Placeholders");
            GUILayout.EndHorizontal();
        }

        private void TabOtherPlayers()
        {
            if (!Gate("Other Players")) return;
            _players = Combo("Target", _players, _playerNames);
            _toggles[4] = GUILayout.Toggle(_toggles[4], " Placeholder Toggle A");
            _toggles[5] = GUILayout.Toggle(_toggles[5], " Placeholder Toggle B");
            if (GUILayout.Button("Placeholder Action", GUILayout.Width(180)))
                Click("Placeholder Action on " + _playerNames[_players]);
        }

        private void TabSettings()
        {
            Header("Interface");
            GUILayout.BeginHorizontal();
            GUILayout.Label("UI Scale", GUILayout.Width(170));
            _uiScale = GUILayout.HorizontalSlider(_uiScale, 0.6f, 2f, GUILayout.ExpandWidth(true));
            GUILayout.Label(_uiScale.ToString("0.00"), GUILayout.Width(48));
            GUILayout.EndHorizontal();
            _volume = Slider("Volume", _volume, 0f, 1f);
            Header("Toggle keys");
            GUILayout.Label("Open / close: " + _toggleKey.Value + "  or  " + _altToggleKey.Value);
            GUILayout.Label("(change them in BepInEx/config/" + Guid + ".cfg)");
            GUILayout.Space(6);
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Save Settings", GUILayout.Width(160)))
            {
                _scaleCfg.Value = _uiScale;
                Config.Save();
                _status = "Settings saved";
            }
            if (GUILayout.Button("Close Menu", GUILayout.Width(140))) SetOpen(false);
            GUILayout.EndHorizontal();
        }

        private void TabAbout()
        {
            var cc = GUI.contentColor; GUI.contentColor = CAccent;
            GUILayout.Label(Name);
            GUI.contentColor = cc;
            GUILayout.Label("BepInEx (Mono) build - running on Unity IMGUI.");
            GUILayout.Label("This is the PC port of the imgui menu for Mono Unity games.");
            GUILayout.Label("Controls work as UI; wire your own mods into the TODO spots in Plugin.cs.");
        }
    }
}
