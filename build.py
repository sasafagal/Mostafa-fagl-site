import base64
import pathlib

# The original 31 production photos are stored as .b64 text files because they
# were uploaded to GitHub through a text-only route. On the first Cloudflare
# build they are decoded into assets/images/.
# Decode ONLY when the image file is missing: if Mostafa later replaces an
# image from the Pages CMS dashboard (same file name), his new image must win
# and never be overwritten by the old .b64 copy on the next build.
src = pathlib.Path("assets/images-b64")
dst = pathlib.Path("assets/images")
dst.mkdir(parents=True, exist_ok=True)

decoded = 0
kept = 0
for p in sorted(src.glob("*.b64")):
    target = dst / p.name[:-4]
    if target.exists():
        kept += 1
        continue
    target.write_bytes(base64.b64decode(p.read_text()))
    decoded += 1

print(f"decoded {decoded}, kept existing {kept}")

vsrc = pathlib.Path("assets/videos-b64")
vdst = pathlib.Path("assets/videos")
vdst.mkdir(parents=True, exist_ok=True)
for p in sorted(vsrc.glob("*.b64")):
    target = vdst / p.name[:-4]
    if not target.exists():
        target.write_bytes(base64.b64decode(p.read_text()))
