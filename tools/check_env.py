"""Sanskriti Vision environment check (Windows-safe, standard library only; uses psutil if installed).

Run from the repository root:
    python tools/check_env.py
Writes docs/env_report.md and prints the same report. It only detects; it installs nothing.
"""
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OPENMVS_BINARIES = ["InterfaceCOLMAP", "DensifyPointCloud", "ReconstructMesh", "RefineMesh", "TextureMesh"]
IS_WINDOWS = os.name == "nt"


def run(cmd, timeout=20):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, shell=False,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) if IS_WINDOWS else 0)
        return (p.stdout or "") + (p.stderr or ""), p.returncode
    except FileNotFoundError:
        return None, None
    except Exception as exc:  # noqa: BLE001
        return f"error: {exc}", -1


def which(name, extra_dirs=()):
    for d in extra_dirs:
        if not d:
            continue
        for cand in (Path(d) / name, Path(d) / f"{name}.exe", Path(d) / f"{name}.bat"):
            if cand.exists():
                return str(cand)
    return shutil.which(name)


def first_line(text):
    return (text or "").strip().splitlines()[0] if (text or "").strip() else ""


def ram_info():
    try:
        import psutil

        vm = psutil.virtual_memory()
        return round(vm.total / 2**30, 1), round(vm.available / 2**30, 1)
    except ImportError:
        pass
    if IS_WINDOWS:
        import ctypes

        class MEMSTAT(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]

        m = MEMSTAT()
        m.dwLength = ctypes.sizeof(MEMSTAT)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        return round(m.ullTotalPhys / 2**30, 1), round(m.ullAvailPhys / 2**30, 1)
    try:
        info = Path("/proc/meminfo").read_text()
        tot = int(re.search(r"MemTotal:\s+(\d+)", info).group(1)) / 2**20
        av = int(re.search(r"MemAvailable:\s+(\d+)", info).group(1)) / 2**20
        return round(tot, 1), round(av, 1)
    except Exception:  # noqa: BLE001
        return None, None


def cpu_model():
    if IS_WINDOWS:
        out, _ = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"])
        if out and out.strip():
            return out.strip().splitlines()[0]
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    except Exception:  # noqa: BLE001
        pass
    return platform.processor() or "unknown"


def gpu_info():
    out, code = run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"])
    if code == 0 and out:
        return f"NVIDIA: {out.strip()}"
    if IS_WINDOWS:
        out, _ = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_VideoController).Name"])
        if out and out.strip():
            return "No NVIDIA/CUDA detected. Display adapters: " + ", ".join(out.split())
    return "No NVIDIA GPU / CUDA detected (nvidia-smi not found)"


def colmap_info(path_hint):
    exe = which("colmap", [path_hint, os.environ.get("COLMAP_PATH", "")]) or (
        path_hint if path_hint and Path(path_hint).exists() else None)
    if not exe:
        return {"found": False}
    out, _ = run([exe, "help"])
    ver = ""
    m = re.search(r"COLMAP\s+([\d.]+[^\s]*)", out or "")
    if m:
        ver = m.group(1)
    cuda = None
    if out:
        if re.search(r"without CUDA", out, re.I):
            cuda = False
        elif re.search(r"with CUDA", out, re.I):
            cuda = True
    return {"found": True, "path": exe, "version": ver or first_line(out),
            "cuda_build": {True: "yes (CUDA build — GPU flags will still be forced off)",
                           False: "no (CPU-only build)", None: "unknown"}[cuda]}


def openmvs_info():
    bin_dir = os.environ.get("OPENMVS_BIN_DIR", "")
    extra = [bin_dir, r"C:\Program Files\OpenMVS", r"C:\OpenMVS\bin", "/usr/local/bin/OpenMVS", "/usr/bin/OpenMVS"]
    return {b: which(b, extra) for b in OPENMVS_BINARIES}


def wsl_info():
    if not IS_WINDOWS:
        return "not applicable (not Windows)"
    out, code = run(["wsl", "-l", "-v"])
    if out is None:
        return "WSL not installed"
    text = out.replace("\x00", "").strip()
    return text if text else f"wsl returned code {code}"


def disk_free(path):
    try:
        u = shutil.disk_usage(path)
        return round(u.free / 2**30, 1), round(u.total / 2**30, 1)
    except Exception:  # noqa: BLE001
        return None, None


def pip_packages():
    out, code = run([sys.executable, "-m", "pip", "list", "--format=json"], timeout=60)
    if code != 0 or not out:
        return []
    try:
        start = out.index("[")
        return json.loads(out[start: out.rindex("]") + 1])
    except Exception:  # noqa: BLE001
        return []


def npm_packages():
    pkg = ROOT / "frontend" / "package.json"
    if not pkg.exists():
        return None
    data = json.loads(pkg.read_text(encoding="utf-8"))
    return {**data.get("dependencies", {}), **data.get("devDependencies", {})}


def version_of(cmd):
    exe = shutil.which(cmd[0])
    if not exe:
        return "not found"
    out, _ = run([exe] + cmd[1:])
    return first_line(out) or "found (no version output)"


def main():
    total, avail = ram_info()
    free, disk_total = disk_free(ROOT)
    colmap = colmap_info(os.environ.get("COLMAP_PATH", ""))
    mvs = openmvs_info()
    gltfpack = which("gltfpack", [os.environ.get("GLTFPACK_PATH", "")])
    rows = [
        ("Generated", datetime.now().isoformat(timespec="seconds")),
        ("OS", f"{platform.system()} {platform.release()} ({platform.version()})"),
        ("Machine", platform.machine()),
        ("CPU", cpu_model()),
        ("Logical cores", os.cpu_count()),
        ("RAM total / available (GB)", f"{total} / {avail}"),
        ("GPU", gpu_info()),
        ("Free disk at repo (GB)", f"{free} of {disk_total}"),
        ("Python", f"{platform.python_version()} ({sys.executable})"),
        ("Node", version_of(["node", "--version"])),
        ("npm", version_of(["npm.cmd" if IS_WINDOWS else "npm", "--version"])),
        ("Git", version_of(["git", "--version"])),
        ("Docker", version_of(["docker", "--version"])),
        ("WSL2", wsl_info()),
        ("Redis", version_of(["redis-server", "--version"])),
        ("COLMAP", json.dumps(colmap)),
        ("gltfpack", gltfpack or "not found"),
    ]
    lines = ["# Environment report", "", "Generated by `tools/check_env.py`. Real detection on the machine it was run on.", "",
             "| Item | Value |", "|---|---|"]
    lines += [f"| {k} | {str(v).replace('|', '/')} |" for k, v in rows]
    lines += ["", "## OpenMVS binaries", "", "| Binary | Path |", "|---|---|"]
    lines += [f"| {b} | {p or 'not found'} |" for b, p in mvs.items()]
    rec = []
    if total is not None and total < 16:
        rec.append(f"RAM is {total} GB: use the Preview/Standard profiles; High is blocked unless overridden.")
    if not colmap.get("found"):
        rec.append("COLMAP not found: reconstruction will report 'tool missing'. Install COLMAP (CPU build is fine) or set COLMAP_PATH.")
    if not all(mvs.values()):
        missing = [b for b, p in mvs.items() if not p]
        rec.append(f"OpenMVS binaries missing: {', '.join(missing)}. Dense/mesh stages will be skipped; sparse-only results are kept.")
    lines += ["", "## Implications", ""] + [f"- {r}" for r in rec or ["All reconstruction tools detected."]]
    pkgs = pip_packages()
    lines += ["", f"## Python packages ({len(pkgs)})", "", ", ".join(f"{p['name']}=={p['version']}" for p in pkgs) or "pip list unavailable"]
    npm = npm_packages()
    lines += ["", "## Frontend packages (package.json)", "",
              ", ".join(f"{k}@{v}" for k, v in sorted(npm.items())) if npm else "frontend/package.json not found"]
    report = "\n".join(lines) + "\n"
    out = ROOT / "docs" / "env_report.md"
    out.parent.mkdir(exist_ok=True)
    out.write_text(report, encoding="utf-8")
    print(report)
    print(f"Saved to {out}")


if __name__ == "__main__":
    main()
