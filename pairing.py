from functools import lru_cache
import numpy as np
from PIL import Image
from relief import geometry


def silhouette(alpha):
    cropped = alpha.crop(alpha.getbbox())
    width, height = cropped.size
    cropped.thumbnail((40, 40), Image.Resampling.NEAREST)
    square = Image.new("L", (40, 40))
    square.paste(cropped, ((40-cropped.width)//2, (40-cropped.height)//2))
    return np.asarray(square) >= 128, np.log(width / height)


def shape_score(reference, candidate):
    a, aspect_a = reference
    b, aspect_b = candidate
    overlap = max(np.count_nonzero(a & variant) / max(1, np.count_nonzero(a | variant))
                  for variant in (b, b[:, ::-1]))
    return .85 * overlap + .15 * np.exp(-abs(aspect_a-aspect_b))


@lru_cache(maxsize=16)
def candidate_cutout(key):
    from server import ROWS, LOCK, mask, photo
    row = ROWS[key]
    with LOCK:
        image, alpha = mask(dict(row, filename=str(photo(row))), .5, .48)
    if alpha.histogram()[255] >= image.width * image.height * .85:
        raise ValueError("Candidate mask contains most of the image.")
    return image, alpha

def counterpart(encoded, target_side="western"):
    if target_side not in ("western", "buddhist"):
        raise ValueError("Choose a Buddhist or Western target collection.")
    import base64
    import io
    from server import ROWS, embeddings, clip, vectors, LOCK
    with Image.open(io.BytesIO(base64.b64decode(encoded, validate=True))) as source:
        if source.format != "PNG" or max(source.size) > 2048:
            raise ValueError("Choose a PNG no larger than 2048 px per side.")
        fragment = source.convert("RGBA")
    alpha = fragment.getchannel("A")
    if not alpha.getbbox() or alpha.getextrema() == (255, 255):
        raise ValueError("Use a cutout PNG with a transparent background.")
    fragment = fragment.crop(alpha.getbbox())
    reference = silhouette(fragment.getchannel("A"))
    white = Image.new("RGBA", fragment.size, "white")
    white.alpha_composite(fragment)
    ids, matrix = embeddings(target_side)
    with LOCK:
        target = vectors(*clip(), images=[white.convert("RGB")])[0]
    scores = matrix @ target
    best = None
    for index in scores.argsort()[-5:][::-1]:
        key = target_side + "/" + ids[index]
        try:
            image, alpha = candidate_cutout(key)
        except (OSError, ValueError, RuntimeError):
            continue
        fit = shape_score(reference, silhouette(alpha))
        rank = .8 * fit + .2 * float(scores[index])
        if best is None or rank > best[0]:
            best = rank, key, fit, image, alpha
    if best is None:
        raise ValueError("No clean counterpart could be isolated. Try a different fragment.")
    _, key, fit, image, alpha = best
    vertices, faces = geometry(image, alpha, .32)
    rgba = image.convert("RGBA")
    rgba.putalpha(alpha)
    png = io.BytesIO()
    rgba.crop(alpha.getbbox()).save(png, format="PNG")
    row = ROWS[key]
    return {"key":key, "title":row["title"], "source":row["source_url"],
            "fit":round(float(fit)*100), "png":base64.b64encode(png.getvalue()).decode(),
            "mesh":{"vertices":vertices,"faces":faces}}
