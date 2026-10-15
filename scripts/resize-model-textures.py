"""Prepare existing model textures for glTF; keep alpha, fix UV origin, limit size."""
import json
import sys
from PIL import Image

for job in json.load(open(sys.argv[1], encoding="utf-8")):
    image = Image.open(job["input"])
    original = image.size
    image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    if job["flipY"]:
        image = image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    image.save(job["output"], format="PNG", optimize=True)
    print(f"Texture {job['output']}: {original} -> {image.size}")
