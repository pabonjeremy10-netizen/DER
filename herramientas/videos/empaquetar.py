# Une los cuadros en un video H.264 (+ imagen fija).  python3 empaquetar.py portada [crf]
import json, os, subprocess, sys, glob
nombre = sys.argv[1]; crf = sys.argv[2] if len(sys.argv) > 2 else "24"
carpeta = {"portada": "fr-trailer"}[nombre]
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "cine") + os.sep
info = json.load(open(f"{carpeta}/info.json"))
cuadros = sorted(glob.glob(f"{carpeta}/f*.jpg"))
n = len(cuadros); fps = info["fps"]
subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", f"{fps:.6f}", "-i", f"{carpeta}/f%04d.jpg", "-frames:v", str(n),
  "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-pix_fmt", "yuv420p", "-profile:v", "high", "-tune", "film",
  "-g", "48", "-movflags", "+faststart", "-an", dest + nombre + ".mp4"], check=True)
poster = int(n * 0.92)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", cuadros[poster], "-q:v", "4", dest + nombre + ".jpg"], check=True)
print(nombre, n, "cuadros", os.path.getsize(dest + nombre + ".mp4") // 1024, "KB")
