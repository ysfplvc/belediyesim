import bpy
import os
import math
import numpy as np


# ==============================================================================
# TILEABLE NOISE & NORMAL MAP HELPERS (PURE NUMPY)
# ==============================================================================
def tileable_value_noise(size_h, size_w, freq_y, freq_x, seed=0):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)

    u = np.linspace(0.0, freq_x, size_w, endpoint=False, dtype=np.float32)
    v = np.linspace(0.0, freq_y, size_h, endpoint=False, dtype=np.float32)
    ix0 = np.floor(u).astype(np.int32) % freq_x
    iy0 = np.floor(v).astype(np.int32) % freq_y
    ix1 = (ix0 + 1) % freq_x
    iy1 = (iy0 + 1) % freq_y
    fx = u - np.floor(u)
    fy = v - np.floor(v)
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)

    c00 = grid[np.ix_(iy0, ix0)]
    c10 = grid[np.ix_(iy0, ix1)]
    c01 = grid[np.ix_(iy1, ix0)]
    c11 = grid[np.ix_(iy1, ix1)]

    top = c00 * (1.0 - sx[None, :]) + c10 * sx[None, :]
    bot = c01 * (1.0 - sx[None, :]) + c11 * sx[None, :]
    return top * (1.0 - sy[:, None]) + bot * sy[:, None]


def tileable_fbm(size_h, size_w=None, octaves=((4, 0.5), (8, 0.25), (16, 0.15), (32, 0.10)), seed=0):
    if size_w is None:
        size_w = size_h
    out = np.zeros((size_h, size_w), dtype=np.float32)
    w_sum = 0.0
    ratio = size_w / float(size_h)
    for idx, (freq, weight) in enumerate(octaves):
        fy = max(2, int(freq))
        fx = max(2, int(round(freq * ratio)))
        out += tileable_value_noise(size_h, size_w, fy, fx, seed=seed + idx * 31) * weight
        w_sum += weight
    return out / max(w_sum, 1e-6)


def height_to_normal_rgb(h, strength=2.0):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(h)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack(((nx / norm) * 0.5 + 0.5, (ny / norm) * 0.5 + 0.5, (nz / norm) * 0.5 + 0.5), axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def hex_rgb(hex_str):
    hex_str = hex_str.lstrip("#")
    return np.array(
        [int(hex_str[0:2], 16) / 255.0, int(hex_str[2:4], 16) / 255.0, int(hex_str[4:6], 16) / 255.0],
        dtype=np.float32,
    )


def save_and_load_image(name, rgb_or_gray, out_dir, is_non_color=False):
    os.makedirs(out_dir, exist_ok=True)
    filepath = os.path.join(out_dir, f"{name}.png")

    if rgb_or_gray.ndim == 2:
        h, w = rgb_or_gray.shape
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[:, :, 0] = rgb_or_gray
        rgba[:, :, 1] = rgb_or_gray
        rgba[:, :, 2] = rgb_or_gray
    else:
        h, w, _ = rgb_or_gray.shape
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[:, :, :3] = rgb_or_gray

    rgba = np.clip(rgba, 0.0, 1.0)

    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])

    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color" if is_non_color else "sRGB"
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


# ==============================================================================
# TWO-TIER TURKISH APARTMENT FACADE TEXTURES (GROUND 512x256 + UPPER 512x512)
# ==============================================================================
def make_facade_ground_textures(base_hex, plinth_hex, name_prefix, out_dir, seed=1):
    """
    512x256 tileable ground floor (12m width x 3.6m height, V=z/3.6, never tiled vertically).
    Includes sidewalk AO darkening, stone plinth, shopfront glass bays, shutter/entry doors,
    and prominent top stone cornice molding.
    """
    H, W = 256, 512
    base_col = hex_rgb(base_hex)
    plinth_col = hex_rgb(plinth_hex)
    stone_ledge = hex_rgb("#D8D2C5")
    frame_col = hex_rgb("#494E56")
    glass_bot = hex_rgb("#1B2838")
    glass_top = hex_rgb("#354F6B")
    shutter_col = hex_rgb("#73787F")
    door_col = hex_rgb("#4A3B31")

    plaster = tileable_fbm(H, W, ((6, 0.45), (16, 0.30), (48, 0.25)), seed=seed)
    rgb = np.empty((H, W, 3), dtype=np.float32)
    for c in range(3):
        rgb[:, :, c] = plinth_col[c] * (0.90 + 0.14 * plaster)

    rough = np.full((H, W), 0.85, dtype=np.float32) + (plaster - 0.5) * 0.08

    # Upper band of ground floor transitions slightly toward facade plaster tone
    for c in range(3):
        rgb[190:240, :, c] = (plinth_col[c] * 0.45 + base_col[c] * 0.55) * (0.92 + 0.10 * plaster[190:240, :])

    # Sidewalk / ground AO dirt gradient (rows 0..46)
    ao = np.linspace(0.66, 1.0, 46, dtype=np.float32)[:, None, None]
    rgb[:46, :, :] *= ao

    # 4 bays across 12m: shopfronts, shuttered bay, and building entrance door
    n_cols = 4
    col_w = W // n_cols
    for col in range(n_cols):
        cx0 = col * col_w
        if col == 2:
            # Building entrance door + small transom window
            dx0, dx1 = cx0 + 36, cx0 + col_w - 36
            rgb[4:172, dx0:dx1] = frame_col
            rgb[8:166, dx0 + 6:dx1 - 6] = door_col
            rough[8:166, dx0 + 6:dx1 - 6] = 0.52
            # Door glass insert
            rgb[72:154, dx0 + 14:dx1 - 14] = glass_bot * 0.9
            rough[72:154, dx0 + 14:dx1 - 14] = 0.12
        elif col == 3 and (seed % 2 == 0):
            # Rolled metal shutter (kepenk) shopfront
            sx0, sx1 = cx0 + 16, cx0 + col_w - 16
            rgb[6:182, sx0:sx1] = frame_col
            y_sh = np.arange(12, 176, dtype=np.float32)[:, None]
            slats = 0.90 + 0.12 * np.sin(y_sh * 1.1)
            rgb[12:176, sx0 + 6:sx1 - 6] = shutter_col[None, None, :] * slats[:, :, None]
            rough[12:176, sx0 + 6:sx1 - 6] = 0.42
        else:
            # Open glazed shopfront vitrine
            x0, x1 = cx0 + 14, cx0 + col_w - 14
            y0, y1 = 22, 184
            # Recessed dark fascia signboard above shop window
            rgb[184:212, x0:x1] = np.clip(plinth_col * 0.72, 0.0, 1.0)
            rgb[y0:y1, x0:x1] = frame_col
            gx0, gx1, gy0, gy1 = x0 + 6, x1 - 6, y0 + 6, y1 - 6
            grad = np.linspace(0.0, 1.0, gy1 - gy0, dtype=np.float32)[:, None, None]
            rgb[gy0:gy1, gx0:gx1] = glass_bot * (1.0 - grad) + glass_top * grad
            rough[gy0:gy1, gx0:gx1] = 0.10
            # Vertical vitrine mullion
            mx = (gx0 + gx1) // 2
            rgb[gy0:gy1, mx - 2:mx + 2] = frame_col
            rough[gy0:gy1, mx - 2:mx + 2] = 0.42

    # Prominent stone floor molding (kat silmesi) at top of ground floor
    rgb[236:256, :] = stone_ledge * (0.94 + 0.08 * plaster[236:256, :, None])
    rgb[230:236, :] *= 0.80  # crisp shadow line under stone molding
    rough[236:256, :] = 0.82

    albedo = save_and_load_image(name_prefix, rgb, out_dir, is_non_color=False)
    rough_img = save_and_load_image(f"{name_prefix}_rough", np.clip(rough, 0.06, 0.96), out_dir, is_non_color=True)
    return albedo, rough_img


def make_facade_upper_textures(base_hex, name_prefix, out_dir, seed=1, balcony_cols=(1, 3)):
    """
    512x512 seamless upper residential facade (12m width x 9.0m height = 3 floors x 3.0m).
    NO shopfronts; clean repeating residential windows, subtle curtains/blinds, balconies,
    horizontal floor moldings, and matte stucco plaster.
    """
    S = 512
    base_col = hex_rgb(base_hex)
    frame_col = hex_rgb("#ECEEF0")
    glass_bot = hex_rgb("#21344A")
    glass_top = hex_rgb("#48698A")
    curtain_col = hex_rgb("#C9C3B4")
    railing_col = hex_rgb("#3C424A")
    ledge_col = np.clip(base_col * 0.84, 0.0, 1.0)

    plaster = tileable_fbm(S, S, ((8, 0.45), (16, 0.30), (64, 0.25)), seed=seed + 100)
    fine = tileable_value_noise(S, S, 128, 128, seed=seed + 107)
    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[:, :, c] = base_col[c] * (0.92 + 0.11 * plaster + 0.03 * fine)

    rough = np.full((S, S), 0.85, dtype=np.float32) + (plaster - 0.5) * 0.08

    # 3 equal floors across 512 px (~170.67 px per 3.0m floor)
    n_floors = 3
    n_cols = 4
    col_w = S // n_cols
    floor_edges = [0, 171, 341, 512]

    for fl in range(n_floors):
        fy0 = floor_edges[fl]
        fy1 = floor_edges[fl + 1]
        fh = fy1 - fy0

        # Subtle horizontal floor molding line at bottom of each floor
        rgb[fy0:min(S, fy0 + 5), :] = ledge_col
        rgb[max(0, fy0 - 2):fy0, :] *= 0.88

        for col in range(n_cols):
            cx0 = col * col_w
            is_balcony = ((col + fl) % 2 == 1) if len(balcony_cols) == 0 else (col in balcony_cols)
            x0 = cx0 + (16 if is_balcony else 24)
            x1 = cx0 + col_w - (16 if is_balcony else 24)
            y0 = fy0 + (14 if is_balcony else 44)
            y1 = fy0 + fh - 26

            # Top recessed lintel shadow
            rgb[y1:min(S, y1 + 4), x0:x1] *= 0.78
            # White/light-gray PVC frame
            rgb[y0:y1, x0:x1] = frame_col
            rough[y0:y1, x0:x1] = 0.42

            # Glass pane with sky-blue reflection gradient + occasional curtain/blind tint
            gx0, gx1, gy0, gy1 = x0 + 6, x1 - 6, y0 + 6, y1 - 6
            grad = np.linspace(0.0, 1.0, gy1 - gy0, dtype=np.float32)[:, None, None]
            glass = glass_bot * (1.0 - grad) + glass_top * grad
            h_code = (fl * 11 + col * 17 + seed * 5) % 7
            if h_code in (1, 4):
                # Subtle sheer curtain on left/right side
                curt_w = max(6, (gx1 - gx0) // 4)
                glass[:, :curt_w] = glass[:, :curt_w] * 0.55 + curtain_col * 0.45
                glass[:, -curt_w:] = glass[:, -curt_w:] * 0.55 + curtain_col * 0.45
            elif h_code == 2:
                # Half-lowered blind at top of window
                bh = max(8, (gy1 - gy0) // 3)
                glass[-bh:, :] = glass[-bh:, :] * 0.45 + curtain_col * 0.55
            rgb[gy0:gy1, gx0:gx1] = np.clip(glass, 0.0, 1.0)
            rough[gy0:gy1, gx0:gx1] = 0.10

            # Center PVC mullion + horizontal transom
            mx = (gx0 + gx1) // 2
            rgb[gy0:gy1, mx - 2:mx + 2] = frame_col
            rough[gy0:gy1, mx - 2:mx + 2] = 0.42
            my = gy0 + int((gy1 - gy0) * 0.68)
            rgb[my - 1:my + 2, gx0:gx1] = frame_col

            # Balcony railing on lower portion
            if is_balcony:
                ry_top = fy0 + 62
                rgb[ry_top - 3:ry_top + 2, x0 - 5:x1 + 5] = railing_col
                rough[ry_top - 3:ry_top + 2, x0 - 5:x1 + 5] = 0.35
                for bx in range(x0, x1, 11):
                    rgb[fy0 + 8:ry_top, bx:bx + 2] = railing_col
                    rough[fy0 + 8:ry_top, bx:bx + 2] = 0.35
                rgb[fy0 + 4:fy0 + 12, x0 - 7:x1 + 7] = ledge_col

    albedo = save_and_load_image(name_prefix, rgb, out_dir, is_non_color=False)
    rough_img = save_and_load_image(f"{name_prefix}_rough", np.clip(rough, 0.06, 0.96), out_dir, is_non_color=True)
    return albedo, rough_img


# ==============================================================================
# ENVIRONMENT & ARCHITECTURE PBR TEXTURES
# ==============================================================================
def make_roof_tile_textures(out_dir):
    S = 512
    y = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[None, :]

    wave_x = 0.5 + 0.5 * np.sin(x * 2.0 * math.pi * 24.0)
    course_y = (y * 16.0) % 1.0
    course_idx = np.floor(y * 16.0).astype(np.int32)
    tile_idx = np.floor(x * 24.0).astype(np.int32)

    tile_var = np.sin(tile_idx * 12.9898 + course_idx * 78.233) * 43758.5453
    tile_var = tile_var - np.floor(tile_var)
    noise = tileable_fbm(S, S, ((8, 0.5), (32, 0.5)), seed=41)

    height = 0.55 * wave_x + 0.35 * course_y + 0.10 * noise
    overlap_shadow = np.where(course_y < 0.09, 0.72, 1.0)

    base = hex_rgb("#B55A3E")
    rgb = np.empty((S, S, 3), dtype=np.float32)
    shade = (0.85 + 0.18 * wave_x + 0.12 * (tile_var - 0.5) + 0.06 * (noise - 0.5)) * overlap_shadow
    for c in range(3):
        rgb[:, :, c] = base[c] * shade

    albedo = save_and_load_image("tex_roof_tile", rgb, out_dir, is_non_color=False)
    normal = save_and_load_image("tex_roof_tile_normal", height_to_normal_rgb(height, strength=3.2), out_dir, is_non_color=True)
    return albedo, normal


def make_asphalt_textures(out_dir):
    S = 512
    x = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[None, :]
    macro = tileable_fbm(S, S, ((4, 0.5), (8, 0.3), (16, 0.2)), seed=101)
    grain = tileable_value_noise(S, S, 128, 128, seed=102)
    speck = tileable_value_noise(S, S, 256, 256, seed=103)
    tire = 0.5 + 0.5 * np.cos(x * 2.0 * math.pi * 2.0)

    base = hex_rgb("#45494F")
    val = 0.90 + 0.12 * (macro - 0.5) + 0.10 * (grain - 0.5) + 0.08 * (speck - 0.5) - 0.04 * tire
    rgb = np.clip(base[None, None, :] * val[:, :, None], 0.0, 1.0)
    rough = np.clip(0.84 + 0.08 * (macro - 0.5) + 0.06 * (grain - 0.5) - 0.04 * tire, 0.78, 0.92)
    h = 0.4 * grain + 0.6 * speck

    albedo = save_and_load_image("tex_asphalt", rgb, out_dir, is_non_color=False)
    rough_img = save_and_load_image("tex_asphalt_rough", rough, out_dir, is_non_color=True)
    normal = save_and_load_image("tex_asphalt_normal", height_to_normal_rgb(h, strength=1.4), out_dir, is_non_color=True)
    return albedo, rough_img, normal


def make_sidewalk_textures(out_dir):
    S = 512
    rows, cols = 16, 8
    y = np.linspace(0.0, rows, S, endpoint=False, dtype=np.float32)[:, None]
    x = np.linspace(0.0, cols, S, endpoint=False, dtype=np.float32)[None, :]
    row_i = np.floor(y).astype(np.int32)
    x_shift = (x + (row_i % 2) * 0.5) % cols
    fx = x_shift - np.floor(x_shift)
    fy = y - np.floor(y)

    grout = (fx < 0.06) | (fx > 0.94) | (fy < 0.08) | (fy > 0.92)
    noise = tileable_fbm(S, S, ((8, 0.4), (32, 0.4), (128, 0.2)), seed=201)
    tile_var = np.sin(np.floor(x_shift) * 19.1 + row_i * 41.7) * 43758.5
    tile_var = tile_var - np.floor(tile_var)

    # Warmer interlocking paver stone tone
    base = hex_rgb("#C0B9AC")
    shade = 0.92 + 0.10 * (tile_var - 0.5) + 0.07 * (noise - 0.5)
    shade = np.where(grout, shade * 0.74, shade)
    rgb = np.clip(base[None, None, :] * shade[:, :, None], 0.0, 1.0)
    h = np.where(grout, 0.12, 0.85 + 0.12 * noise).astype(np.float32)

    albedo = save_and_load_image("tex_sidewalk", rgb, out_dir, is_non_color=False)
    normal = save_and_load_image("tex_sidewalk_normal", height_to_normal_rgb(h, strength=2.4), out_dir, is_non_color=True)
    return albedo, normal


def make_grass_texture(out_dir):
    S = 512
    patch = tileable_fbm(S, S, ((4, 0.45), (8, 0.30), (32, 0.15), (128, 0.10)), seed=301)
    blades = tileable_value_noise(S, S, 256, 256, seed=302)
    dark_g = hex_rgb("#3C6233")
    light_g = hex_rgb("#5D844B")
    dry_g = hex_rgb("#6E7C4E")

    t = np.clip(patch * 1.15 - 0.07, 0.0, 1.0)[:, :, None]
    rgb = dark_g * (1.0 - t) + light_g * t
    dry_mask = np.clip((patch - 0.65) * 2.2, 0.0, 0.45)[:, :, None]
    rgb = rgb * (1.0 - dry_mask) + dry_g * dry_mask
    rgb *= (0.94 + 0.12 * blades[:, :, None])
    return save_and_load_image("tex_grass", rgb, out_dir, is_non_color=False)


def make_ground_texture(out_dir):
    S = 512
    macro = tileable_fbm(S, S, ((4, 0.5), (16, 0.3), (64, 0.2)), seed=401)
    grain = tileable_value_noise(S, S, 128, 128, seed=402)
    c_earth = hex_rgb("#96988D")
    c_stone = hex_rgb("#A6A396")
    c_olive = hex_rgb("#828B73")
    t1 = np.clip(macro, 0.0, 1.0)[:, :, None]
    rgb = c_earth * (1.0 - t1) + c_stone * t1
    olive_m = np.clip((0.42 - macro) * 2.0, 0.0, 0.5)[:, :, None]
    rgb = rgb * (1.0 - olive_m) + c_olive * olive_m
    rgb *= (0.94 + 0.10 * grain[:, :, None])
    return save_and_load_image("tex_ground", rgb, out_dir, is_non_color=False)


def make_scrub_texture(out_dir):
    """Olive dry grass & Mediterranean hillside scrub for SE concave forest cove."""
    S = 512
    macro = tileable_fbm(S, S, ((4, 0.45), (12, 0.30), (32, 0.15), (96, 0.10)), seed=455)
    bush = tileable_value_noise(S, S, 64, 64, seed=456)
    c_olive = hex_rgb("#63724B")
    c_dry = hex_rgb("#8C8A66")
    c_rock = hex_rgb("#9A9484")
    t = np.clip(macro * 1.2 - 0.1, 0.0, 1.0)[:, :, None]
    rgb = c_olive * (1.0 - t) + c_dry * t
    rock_m = np.clip((macro - 0.62) * 2.4, 0.0, 0.60)[:, :, None]
    rgb = rgb * (1.0 - rock_m) + c_rock * rock_m
    rgb *= (0.90 + 0.18 * bush[:, :, None])
    return save_and_load_image("tex_scrub", rgb, out_dir, is_non_color=False)


def make_harsena_texture(out_dir):
    """1024x1024 limestone rock + olive dry scrub patches for Harşena mountain."""
    S = 1024
    macro = tileable_fbm(S, S, ((4, 0.40), (12, 0.30), (32, 0.18), (96, 0.12)), seed=511)
    strata = tileable_fbm(S, S, ((6, 0.6), (24, 0.4)), seed=512)
    y = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[:, None]
    bands = 0.5 + 0.5 * np.sin((y * 12.0 + strata * 2.2) * 2.0 * math.pi)

    limestone = hex_rgb("#9E988A")
    shadow_rock = hex_rgb("#746F64")
    olive_scrub = hex_rgb("#5E6D47")

    t = np.clip(0.55 * macro + 0.45 * bands, 0.0, 1.0)[:, :, None]
    rgb = shadow_rock * (1.0 - t) + limestone * t
    scrub_m = np.clip((macro - 0.54) * 2.6, 0.0, 0.72)[:, :, None]
    rgb = rgb * (1.0 - scrub_m) + olive_scrub * scrub_m
    return save_and_load_image("tex_harsena", rgb, out_dir, is_non_color=False)


def make_water_normal_texture(out_dir):
    """Multi-layer directional river ripple normal map for Yesilirmak."""
    S = 512
    y = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, S, endpoint=False, dtype=np.float32)[None, :]
    w1 = np.sin((x * 8.0 + y * 18.0) * 2.0 * math.pi) * 0.30
    w2 = np.cos((x * 15.0 - y * 11.0) * 2.0 * math.pi) * 0.22
    w3 = np.sin((x * 26.0 + y * 34.0) * 2.0 * math.pi) * 0.14
    n = tileable_fbm(S, S, ((8, 0.45), (24, 0.35), (64, 0.20)), seed=605)
    h = 0.5 + 0.28 * (w1 + w2 + w3) + 0.42 * (n - 0.5)
    return save_and_load_image("tex_water_normal", height_to_normal_rgb(h, strength=3.2), out_dir, is_non_color=True)


def make_bridge_stone_textures(out_dir):
    S = 512
    rows, cols = 10, 6
    y = np.linspace(0.0, rows, S, endpoint=False, dtype=np.float32)[:, None]
    x = np.linspace(0.0, cols, S, endpoint=False, dtype=np.float32)[None, :]
    row_i = np.floor(y).astype(np.int32)
    x_s = (x + (row_i % 2) * 0.5) % cols
    fx = x_s - np.floor(x_s)
    fy = y - np.floor(y)
    mortar = (fx < 0.04) | (fx > 0.96) | (fy < 0.06) | (fy > 0.94)

    noise = tileable_fbm(S, S, ((8, 0.5), (32, 0.5)), seed=701)
    bvar = np.sin(np.floor(x_s) * 23.1 + row_i * 57.3) * 43758.5
    bvar = bvar - np.floor(bvar)

    base = hex_rgb("#9E9A90")
    shade = 0.90 + 0.14 * (bvar - 0.5) + 0.10 * (noise - 0.5)
    shade = np.where(mortar, shade * 0.70, shade)
    rgb = np.clip(base[None, None, :] * shade[:, :, None], 0.0, 1.0)
    h = np.where(mortar, 0.10, 0.85 + 0.15 * noise).astype(np.float32)

    albedo = save_and_load_image("tex_bridge_stone", rgb, out_dir, is_non_color=False)
    normal = save_and_load_image("tex_bridge_stone_normal", height_to_normal_rgb(h, strength=2.6), out_dir, is_non_color=True)
    return albedo, normal


def generate_all_textures(tex_dir):
    os.makedirs(tex_dir, exist_ok=True)
    imgs = {}

    palettes = [
        ("cream", "#EFE3CE", "#8B7F70", 11, (1, 3)),
        ("stone", "#C8CCD0", "#6C7177", 22, (0, 2)),
        ("sand", "#DFC08E", "#7E6F58", 33, (1, 2)),
        ("terracotta", "#D38F72", "#78584B", 44, (0, 3)),
        ("filler", "#E4D2B4", "#7F7566", 55, (1,)),
    ]
    for key, base_h, plinth_h, seed, bcols in palettes:
        imgs[f"fg_{key}"], imgs[f"fg_{key}_rough"] = make_facade_ground_textures(
            base_h, plinth_h, f"tex_facade_ground_{key}", tex_dir, seed=seed
        )
        imgs[f"fu_{key}"], imgs[f"fu_{key}_rough"] = make_facade_upper_textures(
            base_h, f"tex_facade_upper_{key}", tex_dir, seed=seed, balcony_cols=bcols
        )

    imgs["roof_tile"], imgs["roof_tile_normal"] = make_roof_tile_textures(tex_dir)
    imgs["asphalt"], imgs["asphalt_rough"], imgs["asphalt_normal"] = make_asphalt_textures(tex_dir)
    imgs["sidewalk"], imgs["sidewalk_normal"] = make_sidewalk_textures(tex_dir)
    imgs["grass"] = make_grass_texture(tex_dir)
    imgs["ground"] = make_ground_texture(tex_dir)
    imgs["scrub"] = make_scrub_texture(tex_dir)
    imgs["harsena"] = make_harsena_texture(tex_dir)
    imgs["water_normal"] = make_water_normal_texture(tex_dir)
    imgs["bridge_stone"], imgs["bridge_stone_normal"] = make_bridge_stone_textures(tex_dir)
    print(f"Generated & packed {len(imgs)} procedural PBR textures in {tex_dir}")
    return imgs
