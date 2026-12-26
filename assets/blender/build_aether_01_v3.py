"""
AETHER GP — Flagship Racer "AETHER-01 (蒼空號)" V3.1 Commercial Blender Generator
- Builds single source-of-truth .blend with embedded Granblue PBR textures
- Fixes all QA Review Major/Minor items:
  1. Authentic Granblue Fantasy: Relink PBR materials (baked porcelain seams, metallic
     royal sapphire with gold scrollwork, brushed antique champagne gold, lacquered
     mahogany woodgrain, iridescent veined Relink balloon, glowing Astral rune bargeboards,
     deep charcoal racing slicks, translucent smoked-sapphire crystal canopy + dark cockpit)
  2. Sculpted curved scroll-shield Wing_BALANCED endplates + tapered curved light-feathers
  3. Diamond-cradled sidepod crystal intake + flush-hugged Relink balloon armor ribs
  4. Zero-skew local origins & tight AABBs (anchor-join per animated container)
  5. 100% UV coverage (0 missing UVs) + optimized Web Hero polycount (< 28k tris)
- Exports game-ready .glb (Y-up, +Z front) and renders 4-angle studio QA sheet.

Coordinate system in Blender (before glTF export_yup=True):
  -Y = Front (+Z in Three.js)
  +Y = Rear  (-Z in Three.js)
  +Z = Up    (+Y in Three.js)
  +X = Left  (+X in Three.js)
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector

PROJECT_ROOT = "/home/antigravity/aether-gp"
TEX_DIR = os.path.join(PROJECT_ROOT, "assets/blender/textures")
BLEND_OUT = os.path.join(PROJECT_ROOT, "assets/blender/aether_01_hero.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "public/models/aether_01_v3.glb")
RENDER_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8f76c945-a75e-4946-b171-5523221d108a/scratch/blender_qa"

os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_tex(filename, colorspace="sRGB"):
    path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_material(
    name,
    base_color,
    metallic=0.0,
    roughness=0.4,
    emission_color=None,
    emission_strength=0.0,
    alpha=1.0,
    albedo_tex=None,
    rough_tex=None,
    emit_tex=None,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if albedo_tex:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = load_tex(albedo_tex, "sRGB")
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_tex:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = load_tex(rough_tex, "Non-Color")
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if emit_tex:
        etex = nt.nodes.new("ShaderNodeTexImage")
        etex.image = load_tex(emit_tex, "sRGB")
        nt.links.new(etex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    elif emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def create_materials():
    """Master PBR Material Library using MAT_* convention and rich Granblue Relink calibration."""
    return {
        # Warm pearlescent porcelain ceramic with panel seams (calibrated albedo so highlights never clip white!)
        "ivory": make_material(
            "MAT_Porcelain_Ivory",
            (0.76, 0.72, 0.65),
            metallic=0.06,
            roughness=0.25,
            albedo_tex="tex_porcelain_albedo.png",
            rough_tex="tex_porcelain_rough.png",
        ),
        # Deep metallic Granblue royal sapphire enamel with engraved gold scrollwork & 4-pt stars
        "cerulean": make_material(
            "MAT_Granblue_Cerulean",
            (0.03, 0.14, 0.48),
            metallic=0.46,
            roughness=0.22,
            albedo_tex="tex_cerulean_albedo.png",
            rough_tex="tex_cerulean_rough.png",
        ),
        # Rich antique champagne bronze-gold (NOT lemon yellow!) with brushed directional roughness
        "gold": make_material(
            "MAT_Champagne_Gold",
            (0.74, 0.50, 0.16),
            metallic=0.92,
            roughness=0.24,
            albedo_tex="tex_gold_albedo.png",
            rough_tex="tex_gold_rough.png",
        ),
        # Shared deep armored navy-slate (underfloor, diffuser, suspension, cockpit tub, rim dishes, rib accents)
        "royal_slate": make_material(
            "MAT_Slate_Indigo",
            (0.030, 0.045, 0.088),
            metallic=0.44,
            roughness=0.38,
        ),
        # Lacquered reddish-brown mahogany airship woodgrain (~5% cockpit lower collar accent)
        "mahogany": make_material(
            "MAT_Mahogany_Wood",
            (0.22, 0.075, 0.025),
            metallic=0.04,
            roughness=0.28,
            albedo_tex="tex_mahogany_albedo.png",
            rough_tex="tex_mahogany_rough.png",
        ),
        # Translucent smoked-sapphire crystal cockpit glass (reveals dark cockpit interior underneath!)
        "canopy": make_material(
            "MAT_Crystal_Canopy",
            (0.04, 0.22, 0.48),
            metallic=0.28,
            roughness=0.06,
            alpha=0.58,
        ),
        # Relink Endless Ragnarok iridescent royal-indigo -> cyan veined balloon energy core
        "balloon_energy": make_material(
            "MAT_Relink_Balloon_Energy",
            (0.18, 0.20, 0.68),
            metallic=0.24,
            roughness=0.22,
            emission_strength=1.45,
            albedo_tex="tex_balloon_albedo.png",
            emit_tex="tex_balloon_emit.png",
        ),
        # Dark slate-navy bargeboard with glowing cyan Astral sky-runes
        "rune_bargeboard": make_material(
            "MAT_Rune_Bargeboard",
            (0.04, 0.06, 0.12),
            metallic=0.36,
            roughness=0.32,
            emission_strength=2.2,
            albedo_tex="tex_rune_albedo.png",
            emit_tex="tex_rune_emit.png",
        ),
        # Faceted sapphire-cyan Primal Crystal & Astral Halo reactor rings (runtime EtherCoreId tinted!)
        "ether_glow": make_material(
            "MAT_Ether_Glow",
            (0.16, 0.78, 1.0),
            metallic=0.12,
            roughness=0.12,
            emission_color=(0.10, 0.74, 1.0),
            emission_strength=2.8,
        ),
        # Translucent glowing cyan light-feather wingtip energy blades
        "ether_feather": make_material(
            "MAT_Ether_Feather",
            (0.32, 0.88, 1.0),
            metallic=0.05,
            roughness=0.14,
            emission_color=(0.16, 0.80, 1.0),
            emission_strength=2.1,
            alpha=0.78,
        ),
        # Deep charcoal-black F1/prototype racing slick rubber with circumferential scrub grain
        "tyre": make_material(
            "MAT_Tyre_Rubber",
            (0.028, 0.030, 0.036),
            metallic=0.02,
            roughness=0.78,
            albedo_tex="tex_tyre_albedo.png",
            rough_tex="tex_tyre_rough.png",
        ),
        # Dynamic tyre compound sidewall ring (Soft Red / Med Yellow / Hard White / Inter Green)
        "compound_ring": make_material(
            "MAT_Tyre_Compound_Ring",
            (0.96, 0.76, 0.06),
            metallic=0.05,
            roughness=0.36,
            emission_color=(0.96, 0.76, 0.06),
            emission_strength=0.35,
        ),
        # Metallic carbon-ceramic brake rotor (glows hot orange under heavy braking)
        "brake_disc": make_material(
            "MAT_Brake_Disc",
            (0.20, 0.23, 0.28),
            metallic=0.80,
            roughness=0.36,
            emission_color=(1.0, 0.25, 0.02),
            emission_strength=0.0,
        ),
    }


MIRROR_ORIGIN_OBJ = None


def link_obj(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name, location=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = location
    return link_obj(emp, parent)


def set_smooth(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_subsurf(obj, levels=1):
    lvl = min(levels, 1)
    if lvl <= 0:
        return
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = lvl
    mod.render_levels = lvl


def add_bevel(obj, width=0.012, segments=1):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = 1
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)


def add_mirror(obj):
    mod = obj.modifiers.new("Mirror", "MIRROR")
    mod.use_axis[0] = True
    mod.use_bisect_axis[0] = False
    mod.use_clip = False
    if MIRROR_ORIGIN_OBJ is not None:
        mod.mirror_object = MIRROR_ORIGIN_OBJ
    return mod


def assign_triplanar_uvs(mesh, scale=0.85):
    """
    Guarantees crisp, distortion-free UVs on 100% of faces (0 missing UVs!)
    using world/local triplanar cubic projection scaled to physical meters.
    """
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    inv_s = 1.0 / max(1e-4, scale)
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * inv_s, co.y * inv_s
            elif ax >= ay and ax >= az:
                u, v = co.y * inv_s, co.z * inv_s
            else:
                u, v = co.x * inv_s, co.z * inv_s
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def assign_planar_uv_bounds(mesh, axis_u="Y", axis_v="Z"):
    """Maps a mesh's bounding span cleanly to [0..1] x [0..1] for decals, runes, & balloon ribs."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    idx = {"X": 0, "Y": 1, "Z": 2}
    iu, iv = idx[axis_u], idx[axis_v]
    us = [v.co[iu] for v in bm.verts]
    vs = [v.co[iv] for v in bm.verts]
    u0, u1 = min(us), max(us)
    v0, v1 = min(vs), max(vs)
    du = max(1e-4, u1 - u0)
    dv = max(1e-4, v1 - v0)
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = ((co[iu] - u0) / du, (co[iv] - v0) / dv)
    bm.to_mesh(mesh)
    bm.free()


def create_loft_mesh(name, stations, mat, parent=None, closed_caps=True, subsurf=1):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for ring_pts in stations:
        verts = [bm.verts.new(pt) for pt in ring_pts]
        rings.append(verts)
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if closed_caps:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    assign_triplanar_uvs(mesh, scale=0.85)
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    set_smooth(obj)
    if subsurf > 0:
        add_subsurf(obj, subsurf)
    return obj


def ellipse_ring(y, half_w, z_bot, z_top, n=14, top_pinch=0.0, bot_flat=0.45):
    pts = []
    z_mid = 0.5 * (z_bot + z_top)
    half_h = 0.5 * (z_top - z_bot)
    for i in range(n):
        ang = (2.0 * math.pi * i) / n
        ca = math.cos(ang)
        sa = math.sin(ang)
        x = half_w * ca
        if sa >= 0:
            x *= 1.0 - top_pinch * (sa ** 1.6)
            z = z_mid + half_h * (sa ** 0.88)
        else:
            sa_abs = abs(sa)
            z = z_mid - half_h * (sa_abs ** (1.0 - bot_flat * 0.45))
        pts.append((x, y, z))
    return pts


def create_tube_along_points(name, points, radius, mat, parent=None, n_seg=8, taper_end=1.0, mirror_x=False):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    num = len(points)
    for idx, p in enumerate(points):
        p_vec = Vector(p)
        if idx == 0:
            tangent = (Vector(points[1]) - p_vec).normalized()
        elif idx == num - 1:
            tangent = (p_vec - Vector(points[idx - 1])).normalized()
        else:
            tangent = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        up = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        right = tangent.cross(up).normalized()
        real_up = right.cross(tangent).normalized()

        t_frac = idx / max(1, num - 1)
        r = radius * (1.0 + (taper_end - 1.0) * t_frac)
        verts = []
        for s in range(n_seg):
            a = 2.0 * math.pi * s / n_seg
            v_pos = p_vec + (right * math.cos(a) + real_up * math.sin(a)) * r
            verts.append(bm.verts.new(v_pos))
        rings.append(verts)
    for i in range(len(rings) - 1):
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    assign_triplanar_uvs(mesh, scale=0.45)
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    set_smooth(obj)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_box(name, size, loc, rot=(0, 0, 0), mat=None, parent=None, bevel=0.012, mirror_x=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=1)
    set_smooth(obj)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_cylinder(name, radius, depth, loc, rot=(0, 0, 0), mat=None, parent=None, verts=22, mirror_x=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    set_smooth(obj)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_torus(name, major_r, minor_r, loc, rot=(0, 0, 0), mat=None, parent=None, maj_seg=26, min_seg=10, mirror_x=False):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=maj_seg,
        minor_segments=min_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    set_smooth(obj)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_sculpted_wing_blade(name, span_x, chord_y, thick_z, sweep_y, dihedral_z, loc, mat, parent, mirror_x=True):
    n = 10
    stations = []
    for k in range(5):
        u = k / 4.0
        x = loc[0] + u * span_x
        c = chord_y * (1.0 - 0.35 * u)
        th = thick_z * (1.0 - 0.45 * u)
        y_off = loc[1] + sweep_y * (u ** 1.35)
        z_off = loc[2] + dihedral_z * (u ** 1.25)
        ring = []
        for i in range(n):
            a = 2.0 * math.pi * i / n
            yy = y_off + 0.5 * c * math.cos(a)
            zz = z_off + 0.5 * th * math.sin(a) + 0.015 * c * (math.sin(a) ** 2)
            ring.append((x, yy, zz))
        stations.append(ring)
    obj = create_loft_mesh(name, stations, mat, parent=parent, closed_caps=True, subsurf=1)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_curved_scroll_endplate(name, x_pos, y_center, z_center, height, length, thickness, mat, parent, mirror_x=True):
    """
    Sculpted Granblue swept scroll-shield rear wing endplate (replaces boxy rectangle!).
    Curved forward leading lip, graceful swept top wingtip, and tapered aerodynamic tail.
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # 2D profile in (y_local, z_local) swept gracefully backward & upward
    profile_yz = [
        (-length * 0.48, -height * 0.32),
        (-length * 0.52, +height * 0.08),
        (-length * 0.36, +height * 0.44),
        (+length * 0.14, +height * 0.54),
        (+length * 0.52, +height * 0.34),
        (+length * 0.44, -height * 0.16),
        (+length * 0.12, -height * 0.46),
        (-length * 0.24, -height * 0.48),
    ]
    n = len(profile_yz)
    half_t = thickness * 0.5
    inner_v = []
    outer_v = []
    for py, pz in profile_yz:
        # Subtle outward flare at upper rear tip for dynamic Granblue silhouette
        flare = 0.032 * max(0.0, pz / (height * 0.5)) + 0.018 * max(0.0, py / (length * 0.5))
        inner_v.append(bm.verts.new((x_pos - half_t + flare, y_center + py, z_center + pz)))
        outer_v.append(bm.verts.new((x_pos + half_t + flare, y_center + py, z_center + pz)))

    bm.faces.new(list(reversed(inner_v)))
    bm.faces.new(outer_v)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((inner_v[i], outer_v[i], outer_v[j], inner_v[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    assign_planar_uv_bounds(mesh, "Y", "Z")
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    add_bevel(obj, width=0.010, segments=1)
    set_smooth(obj)
    if mirror_x:
        add_mirror(obj)
    return obj


def create_tapered_light_feather(name, origin, length, width, arc_z, flare_x, mat, parent, mirror_x=True):
    """Sleek curved translucent cyan energy feather blade sweeping off the endplate!"""
    stations = []
    ox, oy, oz = origin
    for k in range(6):
        u = k / 5.0
        # Graceful feather taper: widens early then sharpens to a razor luminous tip
        w = width * math.sin(min(math.pi * 0.96, (0.22 + u * 0.78) * math.pi)) * (1.0 - 0.15 * u)
        th = 0.016 * (1.0 - 0.65 * u)
        x = ox + flare_x * (u ** 1.35)
        y = oy + length * u
        z = oz + arc_z * (u ** 1.25)
        ring = [
            (x - th, y, z),
            (x, y, z + w * 0.52),
            (x + th, y, z),
            (x, y, z - w * 0.42),
        ]
        stations.append(ring)
    obj = create_loft_mesh(name, stations, mat, parent=parent, closed_caps=True, subsurf=1)
    if mirror_x:
        add_mirror(obj)
    return obj


def build_monocoque_body(body_group, mats):
    # 1. Sculpted Pearlescent Ivory Porcelain Monocoque Fuselage
    stations = [
        ellipse_ring(-2.96, 0.14, 0.25, 0.34, top_pinch=0.15),
        ellipse_ring(-2.72, 0.30, 0.22, 0.42, top_pinch=0.18),
        ellipse_ring(-2.25, 0.42, 0.20, 0.54, top_pinch=0.22),
        ellipse_ring(-1.60, 0.48, 0.19, 0.64, top_pinch=0.20),
        ellipse_ring(-0.95, 0.56, 0.18, 0.72, top_pinch=0.18),
        ellipse_ring(-0.20, 0.64, 0.18, 0.76, top_pinch=0.16),
        ellipse_ring(0.55, 0.60, 0.19, 0.80, top_pinch=0.24),
        ellipse_ring(1.15, 0.48, 0.22, 0.78, top_pinch=0.28),
        ellipse_ring(1.65, 0.38, 0.28, 0.72, top_pinch=0.18),
        ellipse_ring(1.94, 0.32, 0.34, 0.68, top_pinch=0.05),
    ]
    create_loft_mesh("Chassis_Monocoque", stations, mats["ivory"], parent=body_group, subsurf=1)

    # 2. Flush Deep Metallic Royal Sapphire Nose V-Inlay & Fastback Dorsal Shell (with engraved gold scrollwork!)
    cerulean_nose = [
        ellipse_ring(-2.65, 0.18, 0.36, 0.445, top_pinch=0.25),
        ellipse_ring(-2.05, 0.28, 0.48, 0.585, top_pinch=0.25),
        ellipse_ring(-1.30, 0.36, 0.58, 0.685, top_pinch=0.22),
        ellipse_ring(-0.82, 0.40, 0.64, 0.745, top_pinch=0.20),
    ]
    cn = create_loft_mesh("Nose_Cerulean_Stripe", cerulean_nose, mats["cerulean"], parent=body_group, subsurf=1)
    assign_planar_uv_bounds(cn.data, "X", "Y")

    dorsal_spine = [
        ellipse_ring(0.32, 0.38, 0.68, 0.94, top_pinch=0.35),
        ellipse_ring(0.75, 0.32, 0.66, 0.90, top_pinch=0.40),
        ellipse_ring(1.25, 0.24, 0.60, 0.80, top_pinch=0.38),
        ellipse_ring(1.75, 0.16, 0.54, 0.71, top_pinch=0.25),
    ]
    ds = create_loft_mesh("Dorsal_Cerulean_Spine", dorsal_spine, mats["cerulean"], parent=body_group, subsurf=1)
    assign_planar_uv_bounds(ds.data, "X", "Y")

    # Glowing Faceted Cyan Primal Crystal Dorsal Ridge behind airbox
    for idx, yy in enumerate([0.48, 0.74, 1.00, 1.26]):
        scale_f = 1.0 - idx * 0.14
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11 * scale_f, location=(0, yy, 0.89 - idx * 0.045))
        cryst = bpy.context.active_object
        cryst.name = f"Dorsal_Crystal_{idx}"
        cryst.scale = (0.72, 1.35, 0.52)
        bpy.ops.object.transform_apply(scale=True)
        cryst.data.materials.append(mats["ether_glow"])
        cryst.parent = body_group

    # Dorsal Airbox Scoop Crown
    create_box("Airbox_Scoop_Gold", (0.26, 0.22, 0.14), (0, 0.26, 0.95), rot=(0.15, 0, 0), mat=mats["gold"], parent=body_group, bevel=0.02)
    create_box("Airbox_Scoop_Inner", (0.18, 0.14, 0.09), (0, 0.20, 0.95), rot=(0.15, 0, 0), mat=mats["royal_slate"], parent=body_group, bevel=0.01)

    # 3. Sculpted Dark Racing Cockpit Interior (VISIBLE through the new translucent sapphire glass canopy!)
    create_box("Cockpit_Interior_Tub", (0.56, 1.02, 0.18), (0, -0.18, 0.72), mat=mats["royal_slate"], parent=body_group, bevel=0.02)
    create_box("Cockpit_Seat_Back", (0.40, 0.14, 0.34), (0, 0.20, 0.84), rot=(-0.38, 0, 0), mat=mats["royal_slate"], parent=body_group, bevel=0.03)
    create_box("Cockpit_Headrest_Gold", (0.24, 0.08, 0.12), (0, 0.28, 0.92), rot=(-0.25, 0, 0), mat=mats["gold"], parent=body_group, bevel=0.015)
    # F1/Airship Steering Yoke + Cyan Telemetry Visor Bar
    create_box("Cockpit_Steering_Yoke", (0.26, 0.05, 0.13), (0, -0.50, 0.82), rot=(0.35, 0, 0), mat=mats["gold"], parent=body_group, bevel=0.01)
    create_box("Cockpit_Dash_Glow", (0.20, 0.04, 0.045), (0, -0.54, 0.83), rot=(0.35, 0, 0), mat=mats["ether_glow"], parent=body_group, bevel=0.005)

    # 4. Translucent Smoked-Sapphire Crystal Canopy Glass + Golden Filigree Ribs
    canopy_stations = [
        ellipse_ring(-0.92, 0.22, 0.67, 0.76, top_pinch=0.20),
        ellipse_ring(-0.55, 0.37, 0.69, 0.95, top_pinch=0.22),
        ellipse_ring(-0.08, 0.40, 0.71, 1.04, top_pinch=0.24),
        ellipse_ring(0.32, 0.35, 0.72, 0.98, top_pinch=0.26),
        ellipse_ring(0.54, 0.22, 0.73, 0.84, top_pinch=0.30),
    ]
    create_loft_mesh("Canopy_Crystal_Glass", canopy_stations, mats["canopy"], parent=body_group, subsurf=1)

    create_tube_along_points(
        "Canopy_Gold_Center_Rib",
        [(0, -0.92, 0.75), (0, -0.58, 0.945), (0, -0.10, 1.048), (0, 0.32, 0.988), (0, 0.52, 0.85)],
        radius=0.022,
        mat=mats["gold"],
        parent=body_group,
    )
    create_tube_along_points(
        "Canopy_Gold_Side_Rib",
        [(0.02, -0.88, 0.745), (0.28, -0.58, 0.865), (0.38, -0.12, 0.905), (0.34, 0.28, 0.885), (0.18, 0.50, 0.815)],
        radius=0.019,
        mat=mats["gold"],
        parent=body_group,
        mirror_x=True,
    )

    # 5. V3 SIGNATURE (~5% SUBTLE): Lacquered Mahogany Woodgrain Cockpit Lower Collar + Gold Trim!
    create_tube_along_points(
        "Cockpit_Mahogany_Collar",
        [
            (0.01, -0.96, 0.715),
            (0.24, -0.78, 0.715),
            (0.41, -0.45, 0.725),
            (0.45, -0.05, 0.745),
            (0.42, 0.32, 0.765),
            (0.26, 0.54, 0.785),
            (0.01, 0.58, 0.790),
        ],
        radius=0.036,
        mat=mats["mahogany"],
        parent=body_group,
        n_seg=10,
        mirror_x=True,
    )
    create_tube_along_points(
        "Cockpit_Collar_Gold_Edge",
        [
            (0.01, -0.99, 0.705),
            (0.26, -0.80, 0.705),
            (0.44, -0.45, 0.715),
            (0.48, -0.05, 0.735),
            (0.44, 0.33, 0.755),
            (0.28, 0.56, 0.775),
        ],
        radius=0.014,
        mat=mats["gold"],
        parent=body_group,
        n_seg=8,
        mirror_x=True,
    )

    # 6. Sculpted Flush White Feather Relief Vents & Winged Sapphire Primal Crystal Nose Crest (Zero Spike!)
    for idx in range(4):
        yy = -2.62 + idx * 0.16
        zz = 0.35 + idx * 0.032
        xx = 0.22 + idx * 0.045
        create_box(
            f"Nose_Feather_Relief_{idx}",
            (0.10, 0.33 - idx * 0.025, 0.032),
            (xx, yy, zz),
            rot=(0.14, 0.32, -0.42),
            mat=mats["ivory"],
            parent=body_group,
            bevel=0.008,
            mirror_x=True,
        )
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.115, location=(0, -2.74, 0.415))
    nose_gem = bpy.context.active_object
    nose_gem.name = "Nose_Crystal_Crest"
    nose_gem.scale = (0.90, 1.85, 0.46)
    bpy.ops.object.transform_apply(scale=True)
    nose_gem.data.materials.append(mats["ether_glow"])
    nose_gem.parent = body_group

    create_tube_along_points(
        "Nose_Gold_Crest_Wing",
        [(0.06, -2.76, 0.415), (0.16, -2.65, 0.435), (0.27, -2.47, 0.455)],
        radius=0.021,
        mat=mats["gold"],
        parent=body_group,
        taper_end=0.42,
        mirror_x=True,
    )
    create_tube_along_points(
        "Nose_Gold_Filigree_Spine",
        [(0.12, -2.62, 0.435), (0.24, -2.10, 0.545), (0.34, -1.45, 0.655), (0.42, -0.85, 0.715)],
        radius=0.018,
        mat=mats["gold"],
        parent=body_group,
        mirror_x=True,
    )

    # 7. Sculpted Sidepods + Relink Iridescent Veined Balloon + Diamond Crystal Cradle Intake!
    pod_stations = []
    pod_specs = [
        (-0.82, 0.52, 0.88, 0.22, 0.56),
        (-0.45, 0.50, 1.02, 0.20, 0.64),
        (0.10, 0.48, 1.04, 0.20, 0.66),
        (0.65, 0.44, 0.94, 0.22, 0.62),
        (1.15, 0.36, 0.74, 0.25, 0.56),
        (1.52, 0.30, 0.52, 0.29, 0.50),
    ]
    for yy, x_in, x_out, zb, zt in pod_specs:
        xm = 0.5 * (x_in + x_out)
        hw = 0.5 * (x_out - x_in)
        zm = 0.5 * (zb + zt)
        hh = 0.5 * (zt - zb)
        ring = [(xm + hw * math.cos(2 * math.pi * i / 12), yy, zm + hh * math.sin(2 * math.pi * i / 12)) for i in range(12)]
        pod_stations.append(ring)
    sp = create_loft_mesh("Sidepod_Sculpted_Shell", pod_stations, mats["ivory"], parent=body_group, subsurf=1)
    add_mirror(sp)

    # Lower Deep Metallic Sapphire Sidepod Skirt
    skirt_stations = []
    for yy, x_in, x_out, zb, zt in [
        (-0.78, 0.48, 0.92, 0.16, 0.32),
        (0.05, 0.45, 1.00, 0.16, 0.34),
        (0.85, 0.42, 0.90, 0.17, 0.34),
        (1.42, 0.34, 0.66, 0.20, 0.36),
    ]:
        xm = 0.5 * (x_in + x_out)
        hw = 0.5 * (x_out - x_in)
        zm = 0.5 * (zb + zt)
        hh = 0.5 * (zt - zb)
        skirt_stations.append([(xm + hw * math.cos(2 * math.pi * i / 10), yy, zm + hh * math.sin(2 * math.pi * i / 10)) for i in range(10)])
    sk = create_loft_mesh("Sidepod_Cerulean_Lower", skirt_stations, mats["cerulean"], parent=body_group, subsurf=1)
    add_mirror(sk)

    # V3 SIGNATURE: Relink Iridescent Veined Energy Balloon (mapped 0..1 planar UV so ribs & veins align 1:1!)
    balloon_stations = []
    for yy, xc, rx, zc, rz in [
        (-0.34, 0.92, 0.125, 0.47, 0.145),
        (0.04, 0.98, 0.155, 0.49, 0.165),
        (0.42, 0.95, 0.145, 0.48, 0.155),
        (0.80, 0.85, 0.115, 0.45, 0.125),
        (1.06, 0.73, 0.075, 0.43, 0.085),
    ]:
        balloon_stations.append([(xc + rx * math.cos(2 * math.pi * i / 12), yy, zc + rz * math.sin(2 * math.pi * i / 12)) for i in range(12)])
    bp = create_loft_mesh("Sidepod_Relink_Balloon_Core", balloon_stations, mats["balloon_energy"], parent=body_group, subsurf=1)
    assign_planar_uv_bounds(bp.data, "Y", "Z")
    add_mirror(bp)

    # Flush-hugged sculpted gilded & slate-indigo armor rib-bands clasping the balloon cleanly!
    for r_idx, yy in enumerate([-0.18, 0.06, 0.30, 0.54, 0.76]):
        x_peak = 1.105 - abs(r_idx - 1.5) * 0.026
        rib_pts = [
            (0.86, yy - 0.04, 0.635),
            (x_peak, yy, 0.565),
            (x_peak + 0.032, yy + 0.04, 0.48),
            (x_peak - 0.008, yy + 0.06, 0.37),
            (0.84, yy + 0.04, 0.315),
        ]
        create_tube_along_points(
            f"Balloon_Armor_Rib_Gold_{r_idx}",
            rib_pts,
            radius=0.017,
            mat=mats["gold"],
            parent=body_group,
            n_seg=8,
            mirror_x=True,
        )
        rib_slate = [(p[0] - 0.006, p[1] - 0.030, p[2] + 0.006) for p in rib_pts]
        create_tube_along_points(
            f"Balloon_Armor_Rib_Slate_{r_idx}",
            rib_slate,
            radius=0.013,
            mat=mats["royal_slate"],
            parent=body_group,
            n_seg=8,
            mirror_x=True,
        )

    # Sweeping Upper & Lower Gold Crest Strakes framing the Relink Balloon Panel
    create_tube_along_points(
        "Sidepod_Gold_Upper_Crest",
        [(0.66, -0.78, 0.58), (0.94, -0.35, 0.645), (1.03, 0.15, 0.645), (0.92, 0.72, 0.595), (0.64, 1.25, 0.535)],
        radius=0.022,
        mat=mats["gold"],
        parent=body_group,
        taper_end=0.6,
        mirror_x=True,
    )
    create_tube_along_points(
        "Sidepod_Gold_Lower_Crest",
        [(0.72, -0.78, 0.305), (0.98, -0.32, 0.32), (1.04, 0.22, 0.32), (0.90, 0.80, 0.31), (0.64, 1.28, 0.32)],
        radius=0.019,
        mat=mats["gold"],
        parent=body_group,
        taper_end=0.6,
        mirror_x=True,
    )

    # Sculpted Sharp Faceted Diamond Crystal Sidepod Intake + Gilded V-Cradle Frame!
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.175, location=(0.88, -0.70, 0.445))
    scryst = bpy.context.active_object
    scryst.name = "Sidepod_Crystal_Intake"
    scryst.scale = (0.62, 1.50, 0.86)
    scryst.rotation_euler = (0.0, 0.0, -0.18)
    bpy.ops.object.transform_apply(rotation=True, scale=True)
    # Keep flat-faceted crystal shading so gem faces catch crisp diamond specular flashes!
    for p in scryst.data.polygons:
        p.use_smooth = False
    scryst.data.materials.append(mats["ether_glow"])
    scryst.parent = body_group
    add_mirror(scryst)

    # Golden V-Bezel Cradle framing the faceted intake crystal
    create_tube_along_points(
        "Sidepod_Intake_Gold_Bezel_Top",
        [(0.74, -0.94, 0.45), (0.94, -0.74, 0.60), (0.98, -0.44, 0.62)],
        radius=0.022,
        mat=mats["gold"],
        parent=body_group,
        mirror_x=True,
    )
    create_tube_along_points(
        "Sidepod_Intake_Gold_Bezel_Bot",
        [(0.74, -0.94, 0.43), (0.95, -0.72, 0.29), (0.99, -0.44, 0.31)],
        radius=0.022,
        mat=mats["gold"],
        parent=body_group,
        mirror_x=True,
    )

    # Dark Armored Bargeboard Winglet with Baked Glowing Cyan Astral Sky-Runes!
    bb = create_box(
        "Bargeboard_Rune_Plate",
        (0.28, 0.56, 0.034),
        (0.96, -1.02, 0.215),
        rot=(0.05, 0.16, 0.28),
        mat=mats["rune_bargeboard"],
        parent=body_group,
        bevel=0.008,
        mirror_x=True,
    )
    assign_planar_uv_bounds(bb.data, "Y", "X")

    # 8. Deep Navy-Slate Underfloor & 5-Strake Rear Venturi Diffuser
    create_box("Underfloor_Plank", (1.68, 3.15, 0.06), (0, 0.12, 0.16), mat=mats["royal_slate"], parent=body_group, bevel=0.014)
    create_box("Diffuser_Ceiling", (1.32, 0.65, 0.06), (0, 1.78, 0.22), rot=(-0.22, 0, 0), mat=mats["royal_slate"], parent=body_group, bevel=0.01)
    for sx in [-0.52, -0.26, 0.0, 0.26, 0.52]:
        create_box(f"Diffuser_Strake_{sx:+.2f}", (0.04, 0.62, 0.20), (sx, 1.82, 0.22), mat=mats["royal_slate"], parent=body_group, bevel=0.006)

    # Exposed Wishbone Suspension Struts
    wishbones = [
        ((0.40, -1.70, 0.46), (1.04, -1.85, 0.44)),
        ((0.42, -2.02, 0.44), (1.04, -1.85, 0.44)),
        ((0.40, -1.68, 0.29), (1.04, -1.85, 0.32)),
        ((0.42, -2.02, 0.29), (1.04, -1.85, 0.32)),
        ((0.36, 1.25, 0.48), (1.06, 1.45, 0.47)),
        ((0.34, 1.64, 0.48), (1.06, 1.45, 0.47)),
        ((0.38, 1.25, 0.30), (1.06, 1.45, 0.34)),
        ((0.36, 1.64, 0.30), (1.06, 1.45, 0.34)),
    ]
    for i, (p0, p1) in enumerate(wishbones):
        create_tube_along_points(f"Suspension_Arm_{i}", [p0, p1], radius=0.022, mat=mats["royal_slate"], parent=body_group, n_seg=8, mirror_x=True)


def build_front_wing(body_group, mats):
    fw_group = make_empty("Front_Wing_Assembly", (0, 0, 0), parent=body_group)
    create_sculpted_wing_blade("FrontWing_Main_Ivory", 1.18, 0.52, 0.065, sweep_y=0.30, dihedral_z=0.03, loc=(0.0, -2.96, 0.20), mat=mats["ivory"], parent=fw_group, mirror_x=True)
    create_sculpted_wing_blade("FrontWing_Upper_Cerulean", 1.10, 0.28, 0.045, sweep_y=0.26, dihedral_z=0.06, loc=(0.05, -2.74, 0.27), mat=mats["cerulean"], parent=fw_group, mirror_x=True)
    create_tube_along_points(
        "FrontWing_Gold_Edge",
        [(0.0, -3.22, 0.20), (0.58, -3.12, 0.21), (1.18, -2.90, 0.24), (1.22, -2.62, 0.36)],
        radius=0.021,
        mat=mats["gold"],
        parent=fw_group,
        mirror_x=True,
    )
    # Sculpted curved swept front-wing endplates (matching V3 concept!)
    create_curved_scroll_endplate("FrontWing_Endplate_Ivory", 1.19, -2.70, 0.32, height=0.30, length=0.60, thickness=0.052, mat=mats["ivory"], parent=fw_group, mirror_x=True)
    create_tube_along_points(
        "FrontWing_Endplate_Gold_Crest",
        [(1.21, -2.98, 0.34), (1.22, -2.72, 0.47), (1.24, -2.42, 0.42)],
        radius=0.018,
        mat=mats["gold"],
        parent=fw_group,
        mirror_x=True,
    )
    create_box("FrontWing_Splitter_Blue", (0.86, 0.36, 0.045), (0, -3.02, 0.175), mat=mats["cerulean"], parent=fw_group, bevel=0.012)
    return fw_group


def build_thruster_and_halos(body_group, mats):
    create_cylinder("Thruster_Housing_Slate", 0.31, 0.36, (0, 1.92, 0.52), rot=(math.pi / 2, 0, 0), mat=mats["royal_slate"], parent=body_group, verts=26)
    create_torus("Thruster_Nozzle_Gold", 0.30, 0.044, (0, 2.08, 0.52), rot=(math.pi / 2, 0, 0), mat=mats["gold"], parent=body_group, maj_seg=28, min_seg=10)
    create_cylinder("Thruster_Core_Glow", 0.24, 0.14, (0, 2.04, 0.52), rot=(math.pi / 2, 0, 0), mat=mats["ether_glow"], parent=body_group, verts=24)

    h1 = make_empty("Thruster_Halo_Inner", (0, 2.13, 0.52), parent=body_group)
    create_torus("Halo_Inner_Cyan", 0.23, 0.017, (0, 0, 0), rot=(math.pi / 2, 0, 0), mat=mats["ether_glow"], parent=h1, maj_seg=24, min_seg=8)

    h2 = make_empty("Thruster_Halo_Mid", (0, 2.20, 0.52), parent=body_group)
    create_torus("Halo_Mid_Gold", 0.35, 0.022, (0, 0, 0), rot=(math.pi / 2, 0, 0), mat=mats["gold"], parent=h2, maj_seg=26, min_seg=8)
    for k in range(4):
        ang = k * math.pi / 2
        create_box(f"Halo_Mid_Node_{k}", (0.044, 0.034, 0.044), (0.35 * math.cos(ang), 0, 0.35 * math.sin(ang)), mat=mats["ether_glow"], parent=h2, bevel=0.005)

    h3 = make_empty("Thruster_Halo_Outer", (0, 2.28, 0.52), parent=body_group)
    create_torus("Halo_Outer_Cyan", 0.43, 0.015, (0, 0, 0), rot=(math.pi / 2, 0, 0), mat=mats["ether_glow"], parent=h3, maj_seg=28, min_seg=8)
    for k in range(6):
        ang = k * math.pi / 3
        create_box(f"Halo_Outer_Tab_{k}", (0.048, 0.024, 0.024), (0.43 * math.cos(ang), 0, 0.43 * math.sin(ang)), rot=(0, -ang, 0), mat=mats["gold"], parent=h3, bevel=0.004)


def build_three_modular_rear_wings(body_group, mats):
    """3 Hangar airship-school rear wings with sculpted curved scroll-shield endplates & tapered feathers."""
    # --- 1. BALANCED (Default V3 Hero: Floating Double Astral Rings + Sculpted Winged Scroll-Shield + Curved Light-Feathers) ---
    w_bal = make_empty("Wing_BALANCED", (0, 0, 0), parent=body_group)
    for side_name, sx in [("L", 0.46), ("R", -0.46)]:
        create_torus(f"WingBal_LevRing_Bot_{side_name}", 0.14, 0.020, (sx, 1.88, 0.90), rot=(0, math.pi / 2, 0), mat=mats["ether_glow"], parent=w_bal, maj_seg=22, min_seg=8)
        create_torus(f"WingBal_LevRing_Top_{side_name}", 0.11, 0.017, (sx, 1.94, 1.10), rot=(0, math.pi / 2, 0), mat=mats["ether_glow"], parent=w_bal, maj_seg=20, min_seg=8)
        create_cylinder(f"WingBal_Gold_Pin_{side_name}", 0.026, 0.10, (sx, 1.85, 0.78), mat=mats["gold"], parent=w_bal, verts=14)

    # Sculpted curved ivory mainplane + antique gold trailing trim
    create_box("WingBal_Mainplane", (1.96, 0.34, 0.052), (0, 1.94, 1.15), rot=(-0.10, 0, 0), mat=mats["ivory"], parent=w_bal, bevel=0.014)
    create_box("WingBal_Mainplane_Gold", (2.00, 0.075, 0.060), (0, 2.11, 1.17), rot=(-0.10, 0, 0), mat=mats["gold"], parent=w_bal, bevel=0.01)

    drs_bal = make_empty("DRS_Flap_BALANCED", (0, 2.02, 1.25), parent=w_bal)
    create_box("WingBal_DRS_Mesh", (1.88, 0.24, 0.040), (0, 0, 0), mat=mats["cerulean"], parent=drs_bal, bevel=0.01)
    create_box("WingBal_DRS_Gold", (1.90, 0.048, 0.046), (0, 0.11, 0.01), mat=mats["gold"], parent=drs_bal, bevel=0.008)

    # Sculpted Curved Winged Scroll-Shield Endplates (NO MORE BOXY RECTANGLES!)
    create_curved_scroll_endplate("WingBal_Endplate_Gold", 1.00, 1.98, 1.24, height=0.46, length=0.64, thickness=0.050, mat=mats["gold"], parent=w_bal, mirror_x=True)
    create_curved_scroll_endplate("WingBal_Endplate_Sapphire", 1.005, 1.98, 1.23, height=0.28, length=0.44, thickness=0.062, mat=mats["cerulean"], parent=w_bal, mirror_x=True)

    # 3 Sleek Curved Translucent Cyan Energy Feather Blades fanning off the rear endplate!
    create_tapered_light_feather("WingBal_LightFeather_0", (1.03, 2.16, 1.40), length=0.46, width=0.11, arc_z=0.18, flare_x=0.12, mat=mats["ether_feather"], parent=w_bal, mirror_x=True)
    create_tapered_light_feather("WingBal_LightFeather_1", (1.04, 2.20, 1.28), length=0.38, width=0.095, arc_z=0.09, flare_x=0.10, mat=mats["ether_feather"], parent=w_bal, mirror_x=True)
    create_tapered_light_feather("WingBal_LightFeather_2", (1.03, 2.22, 1.17), length=0.30, width=0.08, arc_z=0.01, flare_x=0.07, mat=mats["ether_feather"], parent=w_bal, mirror_x=True)

    # --- 2. LOW DRAG (Engella Streamline Kit) ---
    w_low = make_empty("Wing_LOW", (0, 0, 0), parent=body_group)
    create_sculpted_wing_blade("WingLow_HydroBlade_L", 0.92, 0.34, 0.055, sweep_y=0.34, dihedral_z=0.14, loc=(0.06, 1.88, 0.90), mat=mats["cerulean"], parent=w_low, mirror_x=True)
    create_tube_along_points(
        "WingLow_Gold_Rib",
        [(0.06, 1.72, 0.90), (0.50, 1.92, 0.96), (0.98, 2.24, 1.06)],
        radius=0.021,
        mat=mats["gold"],
        parent=w_low,
        taper_end=0.55,
        mirror_x=True,
    )
    drs_low = make_empty("DRS_Flap_LOW", (0, 2.02, 0.98), parent=w_low)
    create_box("WingLow_DRS_Mesh", (1.42, 0.20, 0.035), (0, 0, 0), mat=mats["ivory"], parent=drs_low, bevel=0.008)
    create_box("WingLow_DRS_Glow", (1.38, 0.04, 0.04), (0, 0.09, 0.005), mat=mats["ether_glow"], parent=drs_low, bevel=0.005)

    # --- 3. HIGH DOWNFORCE (Avenir Seraphic Dual-Plane Feather Spoiler) ---
    w_high = make_empty("Wing_HIGH", (0, 0, 0), parent=body_group)
    create_tube_along_points(
        "WingHigh_Pylon",
        [(0.34, 1.78, 0.72), (0.38, 1.88, 1.02), (0.42, 1.98, 1.24)],
        radius=0.032,
        mat=mats["gold"],
        parent=w_high,
        mirror_x=True,
    )
    create_box("WingHigh_LowerPlane", (2.18, 0.42, 0.06), (0, 1.96, 1.20), rot=(-0.18, 0, 0), mat=mats["ivory"], parent=w_high, bevel=0.014)
    drs_high = make_empty("DRS_Flap_HIGH", (0, 2.05, 1.35), parent=w_high)
    create_box("WingHigh_DRS_Upper", (2.14, 0.30, 0.05), (0, 0, 0), mat=mats["gold"], parent=drs_high, bevel=0.012)
    create_box("WingHigh_DRS_Glow", (2.18, 0.06, 0.04), (0, 0.14, 0.015), mat=mats["ether_glow"], parent=drs_high, bevel=0.008)
    create_curved_scroll_endplate("WingHigh_Endplate", 1.10, 2.00, 1.28, height=0.52, length=0.68, thickness=0.056, mat=mats["gold"], parent=w_high, mirror_x=True)
    for f_i in range(4):
        create_tapered_light_feather(
            f"WingHigh_SeraphFeather_{f_i}",
            (1.13 + f_i * 0.03, 2.08 + f_i * 0.05, 1.44 - f_i * 0.11),
            length=0.44 - f_i * 0.04,
            width=0.12 - f_i * 0.01,
            arc_z=0.14 - f_i * 0.05,
            flare_x=0.22 - f_i * 0.03,
            mat=mats["ivory"] if f_i % 2 == 0 else mats["ether_feather"],
            parent=w_high,
            mirror_x=True,
        )


def build_floating_wheel_guard(name, radius, width, side_sign, mat_ivory, mat_gold, mat_glow, parent):
    guard_r = radius + 0.085
    gw = width * 0.88
    stations = []
    for k in range(9):
        ang = math.radians(-46 + k * 11.75)
        y = math.sin(ang) * guard_r
        z = math.cos(ang) * guard_r
        taper = 1.0 - 0.28 * ((k - 4) / 4.0) ** 2
        hw = 0.5 * gw * taper
        th = 0.038 * (1.0 - 0.25 * abs(k - 4) / 4.0)
        ny = math.sin(ang)
        nz = math.cos(ang)
        ring = [
            (-hw, y, z),
            (0, y + ny * 0.018, z + nz * 0.018),
            (hw, y, z),
            (hw * 0.92, y + ny * th, z + nz * th),
            (0, y + ny * (th + 0.022), z + nz * (th + 0.022)),
            (-hw * 0.92, y + ny * th, z + nz * th),
        ]
        stations.append(ring)
    create_loft_mesh(f"{name}_Ivory", stations, mat_ivory, parent=parent, closed_caps=True, subsurf=1)

    pts_top = [(0, math.sin(math.radians(-44 + k * 11.2)) * (guard_r + 0.045), math.cos(math.radians(-44 + k * 11.2)) * (guard_r + 0.045)) for k in range(9)]
    create_tube_along_points(f"{name}_GoldRib", pts_top, radius=0.014, mat=mat_gold, parent=parent, n_seg=8)

    pts_glow = [(side_sign * hw * 0.62, math.sin(math.radians(-38 + k * 9.8)) * (guard_r - 0.008), math.cos(math.radians(-38 + k * 9.8)) * (guard_r - 0.008)) for k in range(9)]
    create_tube_along_points(f"{name}_CyanGapGlow", pts_glow, radius=0.012, mat=mat_glow, parent=parent, n_seg=6)


def build_wheels(root, body_group, mats):
    wheel_specs = [
        ("FL", +1.12, -1.85, 0.38, 0.38, 0.38, True),
        ("FR", -1.12, -1.85, 0.38, 0.38, 0.38, True),
        ("RL", +1.18, +1.45, 0.42, 0.42, 0.46, False),
        ("RR", -1.18, +1.45, 0.42, 0.42, 0.46, False),
    ]

    for tag, wx, wy, wz, radius, width, is_front in wheel_specs:
        side_sign = 1.0 if wx > 0 else -1.0
        pivot = make_empty(f"Wheel_Pivot_{tag}", (wx, wy, wz), parent=root)

        if is_front:
            build_floating_wheel_guard(f"Wheel_Guard_{tag}", radius, width, side_sign, mats["ivory"], mats["gold"], mats["ether_glow"], parent=pivot)
        else:
            guard_anchor = make_empty(f"Wheel_Guard_Anchor_{tag}", (wx, wy, wz), parent=body_group)
            build_floating_wheel_guard(f"Wheel_Guard_{tag}", radius, width, side_sign, mats["ivory"], mats["gold"], mats["ether_glow"], parent=guard_anchor)

        create_cylinder(
            f"Brake_Disc_{tag}",
            radius * 0.48,
            0.055,
            (-side_sign * width * 0.22, 0, 0),
            rot=(0, math.pi / 2, 0),
            mat=mats["brake_disc"],
            parent=pivot,
            verts=20,
        )

        spin = make_empty(f"Wheel_Spin_{tag}", (0, 0, 0), parent=pivot)

        # Rounded-shoulder racing slick tyre with cylindrical tread/sidewall UVs!
        tyre_mesh = bpy.data.meshes.new(f"Tyre_{tag}")
        bm = bmesh.new()
        profile = [
            (-width * 0.48, radius * 0.58),
            (-width * 0.50, radius * 0.84),
            (-width * 0.44, radius * 0.97),
            (-width * 0.30, radius * 1.00),
            (0.0, radius * 1.005),
            (width * 0.30, radius * 1.00),
            (width * 0.44, radius * 0.97),
            (width * 0.50, radius * 0.84),
            (width * 0.48, radius * 0.58),
        ]
        n_seg = 28
        rings = []
        for px, pr in profile:
            ring = []
            for s in range(n_seg):
                a = 2.0 * math.pi * s / n_seg
                ring.append(bm.verts.new((px, pr * math.cos(a), pr * math.sin(a))))
            rings.append(ring)
        uv_layer = bm.loops.layers.uv.verify()
        for i in range(len(rings) - 1):
            v0 = i / (len(rings) - 1)
            v1 = (i + 1) / (len(rings) - 1)
            for s in range(n_seg):
                sn = (s + 1) % n_seg
                f = bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
                u0 = s / n_seg * 3.0
                u1 = (s + 1) / n_seg * 3.0
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(tyre_mesh)
        bm.free()
        tyre_obj = bpy.data.objects.new(f"Tyre_{tag}", tyre_mesh)
        tyre_obj.data.materials.append(mats["tyre"])
        link_obj(tyre_obj, parent=spin)
        set_smooth(tyre_obj)

        create_torus(
            f"Compound_Ring_{tag}",
            radius * 0.77,
            0.020,
            (side_sign * (width * 0.495), 0, 0),
            rot=(0, math.pi / 2, 0),
            mat=mats["compound_ring"],
            parent=spin,
            maj_seg=28,
            min_seg=8,
        )

        # Golden Astrolabe Celestial Compass Rim
        create_cylinder(f"Rim_Barrel_{tag}", radius * 0.58, width * 0.42, (-side_sign * width * 0.14, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["royal_slate"], parent=spin, verts=24)
        create_torus(
            f"Rim_Lip_{tag}",
            radius * 0.59,
            0.025,
            (side_sign * width * 0.42, 0, 0),
            rot=(0, math.pi / 2, 0),
            mat=mats["gold"],
            parent=spin,
            maj_seg=26,
            min_seg=8,
        )
        create_torus(
            f"Rim_Astrolabe_Ring_{tag}",
            radius * 0.35,
            0.017,
            (side_sign * width * 0.38, 0, 0),
            rot=(0, math.pi / 2, 0),
            mat=mats["gold"],
            parent=spin,
            maj_seg=20,
            min_seg=6,
        )
        for sp_i in range(8):
            ang = sp_i * (math.pi / 4.0)
            thick = 0.032 if sp_i % 2 == 0 else 0.020
            spoke_len = radius * 0.56
            create_box(
                f"Rim_Spoke_{tag}_{sp_i}",
                (0.040, spoke_len, thick),
                (side_sign * width * 0.37, 0.5 * spoke_len * math.cos(ang), 0.5 * spoke_len * math.sin(ang)),
                rot=(ang, 0, 0),
                mat=mats["gold"],
                parent=spin,
                bevel=0.004,
            )
        create_cylinder(f"Rim_Hub_{tag}", radius * 0.14, 0.09, (side_sign * width * 0.38, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["gold"], parent=spin, verts=14)
        create_cylinder(f"Rim_Nut_Cyan_{tag}", radius * 0.075, 0.105, (side_sign * width * 0.40, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["ether_glow"], parent=spin, verts=12)


def ensure_all_uvs():
    """Guarantees 0 missing UVs across every single mesh in the scene."""
    for obj in bpy.data.objects:
        if obj.type != "MESH" or obj.name.startswith("Studio_"):
            continue
        if not obj.data.uv_layers or len(obj.data.uv_layers) == 0:
            assign_triplanar_uvs(obj.data, scale=0.65)


def optimize_for_game_export():
    """
    Production zero-defect collapse:
    1. Apply modifiers cleanly (preserving mirror & bevel & smooth shading).
    2. Guarantee 100% UV coverage BEFORE joining so joined meshes never drop UVs.
    3. Join each animated container's direct meshes into a FRESH zero-rotation,
       zero-offset anchor mesh at (0,0,0) relative to its parent Empty — guaranteeing
       perfect local pivots and tight, zero-skew Three.js AABBs!
    """
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or obj.name.startswith("Studio_"):
            continue
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception as e:
                print(f"[OPT] modifier_apply skip {obj.name}.{mod.name}: {e}")

    ensure_all_uvs()

    containers = [
        ("Body_Group", "SM_Body_Hull"),
        ("Front_Wing_Assembly", "SM_Front_Wing"),
        ("Wing_LOW", "SM_Wing_LOW"),
        ("Wing_BALANCED", "SM_Wing_BALANCED"),
        ("Wing_HIGH", "SM_Wing_HIGH"),
        ("DRS_Flap_LOW", "SM_DRS_LOW"),
        ("DRS_Flap_BALANCED", "SM_DRS_BALANCED"),
        ("DRS_Flap_HIGH", "SM_DRS_HIGH"),
        ("Thruster_Halo_Inner", "SM_Halo_Inner"),
        ("Thruster_Halo_Mid", "SM_Halo_Mid"),
        ("Thruster_Halo_Outer", "SM_Halo_Outer"),
        ("Wheel_Spin_FL", "SM_Wheel_FL"),
        ("Wheel_Spin_FR", "SM_Wheel_FR"),
        ("Wheel_Spin_RL", "SM_Wheel_RL"),
        ("Wheel_Spin_RR", "SM_Wheel_RR"),
        ("Wheel_Guard_Anchor_RL", "SM_Guard_RL"),
        ("Wheel_Guard_Anchor_RR", "SM_Guard_RR"),
        ("Wheel_Pivot_FL", "SM_PivotExtras_FL"),
        ("Wheel_Pivot_FR", "SM_PivotExtras_FR"),
        ("Wheel_Pivot_RL", "SM_Brake_RL"),
        ("Wheel_Pivot_RR", "SM_Brake_RR"),
    ]
    for parent_name, merged_name in containers:
        parent_obj = bpy.data.objects.get(parent_name)
        if parent_obj is None:
            continue
        direct_meshes = [c for c in parent_obj.children if c.type == "MESH"]
        if not direct_meshes:
            continue

        # Create clean zero-origin, zero-rotation anchor mesh parented to parent_obj!
        anchor_mesh = bpy.data.meshes.new(merged_name + "_Data")
        anchor_mesh.uv_layers.new(name="UVMap")
        anchor_obj = bpy.data.objects.new(merged_name, anchor_mesh)
        bpy.context.collection.objects.link(anchor_obj)
        anchor_obj.parent = parent_obj
        anchor_obj.location = (0.0, 0.0, 0.0)
        anchor_obj.rotation_euler = (0.0, 0.0, 0.0)
        anchor_obj.scale = (1.0, 1.0, 1.0)
        bpy.context.view_layer.update()

        bpy.ops.object.select_all(action="DESELECT")
        anchor_obj.select_set(True)
        for m in direct_meshes:
            # Ensure unified UV layer name "UVMap" before joining!
            if m.data.uv_layers:
                m.data.uv_layers[0].name = "UVMap"
            m.select_set(True)
        bpy.context.view_layer.objects.active = anchor_obj
        bpy.ops.object.join()
        joined = bpy.context.active_object
        joined.name = merged_name

    # Remove unused orphan mesh data blocks
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH" and not o.name.startswith("Studio_")]
    total_tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in mesh_objs)
    print(f"[OPT] Collapsed to {len(mesh_objs)} zero-skew game meshes ({total_tris} tris)")


def export_glb():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.name.startswith("Studio_"):
            continue
        obj.hide_viewport = False
        obj.hide_render = False
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
        export_image_format="WEBP",
    )
    print(f"[EXPORT] Wrote GLB: {GLB_OUT} ({os.path.getsize(GLB_OUT) / 1024:.1f} KB)")


def setup_studio_and_render_4_views():
    for obj in bpy.data.objects:
        p = obj
        while p is not None:
            if p.name in ("Wing_LOW", "Wing_HIGH"):
                obj.hide_render = True
                break
            p = p.parent

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

    world = bpy.data.worlds.new("Studio_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.28, 0.56, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=5.2, depth=0.12, location=(0, -0.35, -0.06))
    pad = bpy.context.active_object
    pad.name = "Studio_Pad"
    pad_mat = make_material("Studio_Marble", (0.74, 0.72, 0.68), metallic=0.04, roughness=0.34)
    pad.data.materials.append(pad_mat)

    ring = create_torus("Studio_Compass_Ring", 3.8, 0.035, (0, -0.35, 0.005), mat=bpy.data.materials["MAT_Champagne_Gold"])
    ring.name = "Studio_Compass_Ring"

    def add_light(name, ltype, energy, loc, rot, color=(1, 1, 1), size=2.0):
        ldata = bpy.data.lights.new(name=name, type=ltype)
        ldata.energy = energy
        ldata.color = color
        if ltype == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        bpy.context.collection.objects.link(lobj)
        return lobj

    add_light("Studio_Sun_Key", "SUN", 3.6, (4, -5, 6), (math.radians(46), math.radians(15), math.radians(38)), color=(1.0, 0.94, 0.84))
    add_light("Studio_Rim_Gold", "AREA", 380, (-4.5, 4.5, 3.2), (math.radians(62), 0, math.radians(-135)), color=(1.0, 0.85, 0.58), size=3.5)
    add_light("Studio_Fill_Sky", "AREA", 220, (5.0, -1.5, 2.8), (math.radians(68), 0, math.radians(78)), color=(0.64, 0.86, 1.0), size=4.0)

    cam_data = bpy.data.cameras.new("Studio_Camera")
    cam_data.lens = 45
    cam = bpy.data.objects.new("Studio_Camera", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    target = Vector((0, -0.35, 0.56))
    views = [
        ("qa_1_front34.png", Vector((4.8, -5.8, 2.05))),
        ("qa_2_rear34.png", Vector((-4.8, 5.5, 2.00))),
        ("qa_3_side.png", Vector((7.4, -0.40, 1.10))),
        ("qa_4_top.png", Vector((0.0, -0.40, 8.6))),
    ]
    paths = []
    for fname, pos in views:
        cam.location = pos
        direction = (target - pos).normalized()
        if fname == "qa_4_top.png":
            cam.rotation_euler = (0.0, 0.0, math.pi / 2)
        else:
            cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_p = os.path.join(RENDER_DIR, fname)
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        paths.append(out_p)
        print(f"[RENDER] Saved {fname}")

    try:
        from PIL import Image
        imgs = [Image.open(p) for p in paths]
        w, h = imgs[0].size
        sheet = Image.new("RGB", (w * 2, h * 2))
        sheet.paste(imgs[0], (0, 0))
        sheet.paste(imgs[1], (w, 0))
        sheet.paste(imgs[2], (0, h))
        sheet.paste(imgs[3], (w, h))
        sheet_out = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8f76c945-a75e-4946-b171-5523221d108a/blender_aether_01_v3_4views.png"
        sheet.save(sheet_out)
        print(f"[QA_SHEET] Saved 2x2 sheet: {sheet_out}")
    except Exception as e:
        print(f"[QA_SHEET] Skip stitch: {e}")


def main():
    global MIRROR_ORIGIN_OBJ
    clear_scene()
    mats = create_materials()

    root = make_empty("AETHER_01_ROOT", (0, 0, 0))
    MIRROR_ORIGIN_OBJ = root
    body_group = make_empty("Body_Group", (0, 0, 0), parent=root)

    build_monocoque_body(body_group, mats)
    build_front_wing(body_group, mats)
    build_thruster_and_halos(body_group, mats)
    build_three_modular_rear_wings(body_group, mats)
    build_wheels(root, body_group, mats)

    ensure_all_uvs()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[SAVE] Saved source .blend: {BLEND_OUT}")

    optimize_for_game_export()
    export_glb()

    if "--skip-render" not in sys.argv:
        setup_studio_and_render_4_views()


if __name__ == "__main__":
    main()
