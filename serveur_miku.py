import http.server
import socketserver
import json
import os
import subprocess
import unicodedata
import urllib.request
import urllib.error
import urllib.parse

try:
    from wakeonlan import wake
except ImportError:
    wake = None

try:
    from samsungtvws import SamsungTVWS
except ImportError:
    SamsungTVWS = None

PORT = 8080
MEMORY_FILE = "memoire_miku.json"
HUE_CONFIG_FILE = "hue_config.json"
WHITELIST_FILE = "whitelist.json"
HUE_BRIDGE_IP = "ADD YOUR HUE BRIDGE IP HERE (ex:192.168.1.11)"

TV_IP = "ADD YOUR SAMSUNG TV IP HERE (ex:192.168.1.11)"
TV_MAC = "ADD YOUR SAMSUNG TV MAC ADRESS HERE"
TV_TOKEN_FILE = "tv_token.txt"
PS5_HOST_ID = "ADD YOUR PS5 ID HERE"

DEFAULT_WHITELIST = {
    "steam": {
        "name": "Steam",
        "keywords": ["steam"],
        "process": "steam.exe"
    },
    "discord": {
        "name": "Discord",
        "keywords": ["discord"],
        "launch": [os.path.expandvars(r"%LOCALAPPDATA%\Discord\Update.exe"), "--processStart", "Discord.exe"],
        "process": "Discord.exe"
    },
    "calculatrice": {
        "name": "la Calculatrice",
        "keywords": ["calculatrice", "calculator"],
        "launch": "calc.exe",
        "process": "CalculatorApp.exe"
    },
    "gestionnaire de taches": {
        "name": "le Gestionnaire des taches",
        "keywords": ["gestionnaire des taches", "taskmgr"],
        "launch": "taskmgr.exe",
        "process": "Taskmgr.exe"
    },
    "word": {
        "name": "Microsoft Word",
        "keywords": ["word"],
        "process": "WINWORD.EXE"
    },
    "excel": {
        "name": "Microsoft Excel",
        "keywords": ["excel"],
        "process": "EXCEL.EXE"
    }
}

DEFAULT_DATA = {
    "facts": [],
    "long_term_summary": "",
    "recent_history": [],
    "all_interactions": []
}

def normalize_txt(s):
    s = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn").strip()

def load_or_create_whitelist():
    if not os.path.exists(WHITELIST_FILE):
        with open(WHITELIST_FILE, "w", encoding="utf-8") as f:
            json.dump(DEFAULT_WHITELIST, f, ensure_ascii=False, indent=2)
        return dict(DEFAULT_WHITELIST)
    try:
        with open(WHITELIST_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return dict(DEFAULT_WHITELIST)

def scan_start_menu_shortcuts():
    start_dirs = [
        os.path.expandvars(r"%APPDATA%\Microsoft\Windows\Start Menu\Programs"),
        os.path.expandvars(r"%PROGRAMDATA%\Microsoft\Windows\Start Menu\Programs")
    ]
    found = {}
    for base in start_dirs:
        if not os.path.exists(base):
            continue
        for root, _, files in os.walk(base):
            for fn in files:
                if fn.lower().endswith(".lnk"):
                    clean_name = normalize_txt(os.path.splitext(fn)[0])
                    if clean_name not in found:
                        found[clean_name] = os.path.join(root, fn)
    return found

def build_authorized_apps():
    whitelist = load_or_create_whitelist()
    shortcuts = scan_start_menu_shortcuts()
    resolved = {}

    for key, info in whitelist.items():
        norm_key = normalize_txt(key)
        entry = {
            "key": norm_key,
            "name": info.get("name", key),
            "process": info.get("process", f"{norm_key}.exe"),
            "launch": info.get("launch", None)
        }

        if not entry["launch"]:
            keywords = [normalize_txt(k) for k in info.get("keywords", [norm_key])]
            matched_lnk = None
            for kw in keywords:
                if kw in shortcuts:
                    matched_lnk = shortcuts[kw]
                    break
            if not matched_lnk:
                for sc_name, sc_path in shortcuts.items():
                    if any(kw in sc_name for kw in keywords):
                        matched_lnk = sc_path
                        break
            if matched_lnk:
                entry["launch"] = matched_lnk

        if entry["launch"]:
            resolved[norm_key] = entry
        else:
            print(f"[Whitelist] Logiciel non trouve sur ce PC (ignore) : {entry['name']}")

    print(f"[Whitelist] Logiciels actifs ({len(resolved)}) : {', '.join(resolved.keys())}")
    return resolved

AUTHORIZED_APPS = build_authorized_apps()

def load_memory():
    if not os.path.exists(MEMORY_FILE):
        return dict(DEFAULT_DATA)
    try:
        with open(MEMORY_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            for k, v in DEFAULT_DATA.items():
                if k not in data:
                    data[k] = list(v) if isinstance(v, list) else v
            return data
    except Exception:
        return dict(DEFAULT_DATA)

def save_memory(data):
    tmp_file = MEMORY_FILE + ".tmp"
    with open(tmp_file, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp_file, MEMORY_FILE)

def load_hue_config():
    if os.path.exists(HUE_CONFIG_FILE):
        try:
            with open(HUE_CONFIG_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"ip": HUE_BRIDGE_IP, "username": ""}

def save_hue_config(cfg):
    with open(HUE_CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)

def hue_request(method, endpoint, payload=None, ip_override=None):
    cfg = load_hue_config()
    ip = ip_override or cfg.get("ip") or HUE_BRIDGE_IP
    url = f"http://{ip}{endpoint}"
    data_bytes = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data_bytes, method=method)
    if data_bytes is not None:
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))

def send_tv_key(key_name, repeat=1):
    if SamsungTVWS is None:
        raise RuntimeError("Module samsungtvws non installe (tapez: pip install samsungtvws wakeonlan)")
    tv = SamsungTVWS(host=TV_IP, port=8002, token_file=TV_TOKEN_FILE, name="Capsule Miku")
    for _ in range(repeat):
        tv.send_key(key_name)

class MikuRequestHandler(http.server.SimpleHTTPRequestHandler):
    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/audio-proxy":
            target_url = (qs.get("url") or [""])[0].strip()
            if not target_url.startswith(("http://", "https://")):
                self.send_error(400, "URL invalide")
                return
            try:
                headers = {"User-Agent": "Mozilla/5.0"}
                if "Range" in self.headers:
                    headers["Range"] = self.headers["Range"]
                req = urllib.request.Request(target_url, headers=headers)
                with urllib.request.urlopen(req, timeout=15) as upstream:
                    self.send_response(upstream.status)
                    self.send_header("Content-Type", upstream.headers.get("Content-Type", "audio/mpeg"))
                    for h in ("Content-Length", "Content-Range", "Accept-Ranges"):
                        if upstream.headers.get(h):
                            self.send_header(h, upstream.headers.get(h))
                    self.end_headers()
                    while True:
                        chunk = upstream.read(16384)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
            except Exception:
                pass
            return

        elif path == "/api/yt-audio":
            vid = (qs.get("id") or [""])[0].strip()
            if not vid:
                self.send_error(400, "ID manquant")
                return
            try:
                import sys
                yt_url = "https://www.youtube.com/watch?v=" + vid
                cmd = [sys.executable, "-m", "yt_dlp", "-f", "bestaudio[ext=m4a]/bestaudio", "--no-playlist", "-g", yt_url]

                res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
                stream_url = res.stdout.strip().splitlines()[0] if res.returncode == 0 and res.stdout.strip() else ""
                if not stream_url:
                    print("[YT-Audio] Echec yt-dlp :", res.stderr.strip()[:200])
                    self.send_error(502, "Flux YouTube indisponible")
                    return
                headers = {"User-Agent": "Mozilla/5.0"}
                if "Range" in self.headers:
                    headers["Range"] = self.headers["Range"]
                req = urllib.request.Request(stream_url, headers=headers)
                with urllib.request.urlopen(req, timeout=15) as upstream:
                    self.send_response(upstream.status)
                    self.send_header("Content-Type", upstream.headers.get("Content-Type", "audio/mp4"))
                    for h in ("Content-Length", "Content-Range", "Accept-Ranges"):
                        if upstream.headers.get(h):
                            self.send_header(h, upstream.headers.get(h))
                    self.end_headers()
                    while True:
                        chunk = upstream.read(16384)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
            except Exception as e:
                print("[YT-Audio] Exception :", e)
            return

        elif path == "/api/memory":
            self.send_json(200, load_memory())
        elif path == "/api/apps":
            apps_list = [{"key": k, "name": v["name"]} for k, v in AUTHORIZED_APPS.items()]
            self.send_json(200, {"ok": True, "apps": apps_list})
        elif path == "/api/hue/status":
            cfg = load_hue_config()
            if not cfg.get("username"):
                self.send_json(200, {"paired": False, "ip": cfg.get("ip")})
                return
            try:
                user = cfg["username"]
                groups = hue_request("GET", f"/api/{user}/groups")
                lights = hue_request("GET", f"/api/{user}/lights")
                self.send_json(200, {"paired": True, "ip": cfg.get("ip"), "groups": groups, "lights": lights})
            except Exception as e:
                self.send_json(500, {"paired": False, "error": str(e)})
        else:
            super().do_GET()


    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"

        if self.path == "/api/memory":
            try:
                incoming = json.loads(raw)
                save_memory(incoming)
                self.send_json(200, {"ok": True, "total": len(incoming.get("all_interactions", []))})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})

        elif self.path == "/api/hue/pair":
            try:
                incoming = json.loads(raw)
                ip = incoming.get("ip") or HUE_BRIDGE_IP
                res = hue_request("POST", "/api", {"devicetype": "miku_capsule#pc"}, ip_override=ip)
                if isinstance(res, list) and len(res) > 0:
                    if "success" in res[0]:
                        username = res[0]["success"]["username"]
                        save_hue_config({"ip": ip, "username": username})
                        self.send_json(200, {"ok": True, "username": username})
                        return
                    elif "error" in res[0]:
                        self.send_json(400, {"ok": False, "error": res[0]["error"].get("description", "Appuyez sur le bouton du pont Hue")})
                        return
                self.send_json(500, {"ok": False, "error": "Reponse inattendue du pont Hue"})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})

        elif self.path == "/api/hue":
            try:
                cfg = load_hue_config()
                user = cfg.get("username")
                if not user:
                    self.send_json(401, {"ok": False, "error": "Pont Hue non appaire"})
                    return

                cmd = json.loads(raw)
                target = (cmd.get("target") or "all").lower().strip()
                state = {"transitiontime": 4}

                if "on" in cmd:
                    state["on"] = bool(cmd["on"])
                if "bri" in cmd:
                    state["bri"] = max(1, min(254, int(cmd["bri"])))
                if "hue" in cmd:
                    state["hue"] = int(cmd["hue"])
                    state["sat"] = max(0, min(254, int(cmd.get("sat", 254))))
                elif "ct" in cmd:
                    state["ct"] = max(153, min(500, int(cmd["ct"])))

                groups = hue_request("GET", f"/api/{user}/groups")
                if target in ("all", "tout", "toutes", "maison"):
                    res = hue_request("PUT", f"/api/{user}/groups/0/action", state)
                    self.send_json(200, {"ok": True, "target": "Toutes les lumieres", "result": res})
                    return

                for gid, ginfo in groups.items():
                    if target in ginfo.get("name", "").lower():
                        res = hue_request("PUT", f"/api/{user}/groups/{gid}/action", state)
                        self.send_json(200, {"ok": True, "target": ginfo["name"], "result": res})
                        return

                lights = hue_request("GET", f"/api/{user}/lights")
                for lid, linfo in lights.items():
                    if target in linfo.get("name", "").lower():
                        res = hue_request("PUT", f"/api/{user}/lights/{lid}/state", state)
                        self.send_json(200, {"ok": True, "target": linfo["name"], "result": res})
                        return

                res = hue_request("PUT", f"/api/{user}/groups/0/action", state)
                self.send_json(200, {"ok": True, "target": "Toutes les lumieres", "result": res})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})

        elif self.path == "/api/app":
            try:
                cmd = json.loads(raw)
                action = normalize_txt(cmd.get("action") or "open")
                app_key = normalize_txt(cmd.get("app") or "")

                if app_key not in AUTHORIZED_APPS:
                    self.send_json(403, {"ok": False, "error": "Logiciel non autorise dans la liste blanche"})
                    return

                app_info = AUTHORIZED_APPS[app_key]
                launch_target = app_info["launch"]

                if action == "open":
                    if isinstance(launch_target, list):
                        subprocess.Popen(launch_target, shell=False)
                    elif os.path.exists(str(launch_target)):
                        os.startfile(launch_target)
                    else:
                        subprocess.Popen(launch_target, shell=False)
                    self.send_json(200, {"ok": True, "action": "open", "name": app_info["name"]})

                elif action == "close":
                    res = subprocess.run(
                        ["taskkill", "/F", "/IM", app_info["process"]],
                        capture_output=True, text=True
                    )
                    if res.returncode == 0:
                        self.send_json(200, {"ok": True, "action": "close", "name": app_info["name"]})
                    else:
                        self.send_json(400, {"ok": False, "error": f"{app_info['name']} n'etait pas ouvert"})
                else:
                    self.send_json(400, {"ok": False, "error": "Action invalide"})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})

        elif self.path == "/api/media_device":
            try:
                cmd = json.loads(raw)
                device = normalize_txt(cmd.get("device") or "")
                action = normalize_txt(cmd.get("action") or "")

                if device == "tv":
                    if action == "on":
                        import socket
                        mac_bytes = bytes.fromhex(TV_MAC.replace(":", "").replace("-", ""))
                        magic_packet = b"\xff" * 6 + mac_bytes * 16
                        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
                            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
                            sock.sendto(magic_packet, ("192.168.1.255", 9))
                            sock.sendto(magic_packet, ("255.255.255.255", 9))
                        self.send_json(200, {"ok": True, "message": "J'allume la tele Samsung."})
                    elif action == "off":
                        send_tv_key("KEY_POWER")
                        self.send_json(200, {"ok": True, "message": "J'eteins la tele Samsung."})
                    elif action == "vol_up":
                        send_tv_key("KEY_VOLUP", repeat=3)
                        self.send_json(200, {"ok": True, "message": "Je monte le son de la tele."})
                    elif action == "vol_down":
                        send_tv_key("KEY_VOLDOWN", repeat=3)
                        self.send_json(200, {"ok": True, "message": "Je baisse le son de la tele."})
                    elif action == "mute":
                        send_tv_key("KEY_MUTE")
                        self.send_json(200, {"ok": True, "message": "Je coupe le son de la tele."})
                    else:
                        self.send_json(400, {"ok": False, "error": "Action TV inconnue"})

                elif device == "ps5":
                    if action == "on":
                        res = subprocess.run(
                            f"playactor wake --host-id {PS5_HOST_ID}",
                            shell=True, capture_output=True, text=True, timeout=15
                        )
                        out_low = (res.stdout + " " + res.stderr).lower()
                        if res.returncode == 0 or "waking" in out_low or "awake" in out_low:
                            self.send_json(200, {"ok": True, "message": "J'allume la PS5."})
                        else:
                            self.send_json(500, {"ok": False, "error": "Je n'arrive pas a joindre la PS5. Verifiez qu'elle est en mode repos."})
                    elif action == "off":
                        res = subprocess.run(
                            f"playactor standby --host-id {PS5_HOST_ID}",
                            shell=True, capture_output=True, text=True, timeout=15
                        )
                        out_low = (res.stdout + " " + res.stderr).lower()
                        if res.returncode == 0 or "standby" in out_low:
                            self.send_json(200, {"ok": True, "message": "Je mets la PS5 en veille."})
                        else:
                            self.send_json(500, {"ok": False, "error": "Impossible de mettre la PS5 en veille pour le moment."})
                    else:
                        self.send_json(400, {"ok": False, "error": "Action PS5 inconnue"})
                else:
                    self.send_json(400, {"ok": False, "error": "Appareil inconnu"})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})

        else:
            self.send_error(404)

class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True

if __name__ == "__main__":
    try:
        print(f"Serveur Miku actif sur le port {PORT} (Hue: {HUE_BRIDGE_IP} | TV: {TV_IP} | PS5: {PS5_HOST_ID})")
        with ReusableTCPServer(("0.0.0.0", PORT), MikuRequestHandler) as httpd:
            httpd.serve_forever()
    except Exception as e:
        print("ERREUR AU DEMARRAGE :", e)
        input("Appuyez sur Entree pour fermer...")
