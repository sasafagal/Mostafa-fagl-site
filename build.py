import base64, pathlib
src=pathlib.Path('assets/images-b64'); dst=pathlib.Path('assets/images'); dst.mkdir(parents=True,exist_ok=True)
for p in src.glob('*.b64'):
    (dst/p.name[:-4]).write_bytes(base64.b64decode(p.read_text()))
print('decoded', len(list(src.glob("*.b64"))))
