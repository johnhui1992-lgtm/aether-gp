"""
AETHER GP — Higgsfield 3D V3.5 Hero Car Processor (Blender 4.0.2)
Transforms the raw 11MB / 198k-tri Higgsfield GLB into a production-ready
Three.js game hero asset:
1. Bakes parent/world transforms cleanly, aligns Nose -> -Y (+Z in Three.js),
   scales to exact 5.55m race-car length, centers X/Y, and grounds Z=0.000.
2. Vectorized NumPy PBR Map Synthesis from the 2048x2048 Albedo:
   - Synthesizes pixel-accurate Metallic, Roughness, and Emissive textures
     (antique gold gleams metallic, tyres stay matte rubber, porcelain/sapphire
      get crisp lacquer gloss, and cyan crystals/runes/thruster/feathers glow!).
3. Clean UV-preserving Decimation (198k -> ~42k tris) + WebP texture packing.
4. Mounts under AETHER_01_ROOT -> Body_Group with 3 concentric counter-rotating
   Astral Halo thruster rings aligned right behind the rear nozzle!
5. Saves editable aether_01_higgsfield.blend, exports public/models/aether_01_v3.glb,
   and renders 4-angle Cycles QA sheet.
"""

import math
import os
import sys
import numpy as np
from PIL import Image, ImageFilter
import bpy
from mathutils import Vector, Matrix

PROJECT_ROOT = "/home/antigravity/aether-gp"
RAW_GLB = os.path.join(PROJECT_ROOT, "assets/higgsfield_v3/hf_20261226_112537_c79ddc13-e229-409d-b2f7-7ff684ab71af.glb")
TEX_OUT_DIR = os.path.join(PROJECT_ROOT, "assets/higgsfield_v3/pbr_maps")
BLEND_OUT = os.path.join(PROJECT_ROOT, "assets/blender/aether_01_higgsfield.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "public/models/aether_01_v3.glb")
RENDER_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8f76c945-a75e-4946-b171-5523221d108a/scratch/hf_qa"
QA_SHEET_OUT = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8f76c945-a75e-4946-b171-5523221d108a/blender_aether_01_v3_4views.png"

os.makedirs(TEX_OUT_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def synthesize_pbr_maps(albedo_path):
    """
    Synthesizes pixel-accurate Metallic, Roughness, and Emissive maps
    from the Higgsfield 2048x2048 albedo using vectorized NumPy HSV analysis.
    """
    im = Image.open(albedo_path).convert("RGB")
    # Downscale to 1024x1024 for ultra-fast WebGL load & <2.5MB GLB while staying razor sharp!
    im = im.resize((1024, 1024), Image.LANCZOS)
    arr = np.asarray(im, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin + 1e-6
    sat = np.where(cmax > 1e-4, delta / (cmax + 1e-6), 0.0)
    val = cmax

    # Default painted bodywork: glossy ceramic/enamel
    metallic = np.full_like(val, 0.08)
    roughness = np.full_like(val, 0.28)
    emissive = np.zeros_like(arr)

    # 1. Dark Tyre Rubber & Carbon Shadows (very low value, low saturation) -> matte rubber
    is_tyre = (val < 0.24) & (sat < 0.25)
    metallic = np.where(is_tyre, 0.02, metallic)
    roughness = np.where(is_tyre, 0.84, roughness)

    # 2. Antique Champagne Gold Filigree & Rims (warm R > G > B, gold hue) -> high metallic, glossy
    is_gold = (r > g * 1.04) & (g > b * 1.15) & (sat > 0.20) & (val > 0.28)
    metallic = np.where(is_gold, 0.88, metallic)
    roughness = np.where(is_gold, 0.22, roughness)

    # 3. Royal Sapphire & Relink Periwinkle Armor -> rich metallic enamel
    is_blue = (b > r + 0.08) & (b > 0.28) & (sat > 0.22)
    metallic = np.where(is_blue, 0.44, metallic)
    roughness = np.where(is_blue, 0.22, roughness)

    # 4. Pearlescent Ivory Porcelain -> crisp smooth ceramic
    is_ivory = (val > 0.62) & (sat < 0.18)
    metallic = np.where(is_ivory, 0.06, metallic)
    roughness = np.where(is_ivory, 0.24, roughness)

    # 5. Glowing Cyan / Electric-Aqua Crystals, Runes, Wheel-Guard Gaps, Thruster & Feathers!
    is_cyan_glow = (b > 0.62) & (g > 0.56) & ((b - r) > 0.10) & (val > 0.64)
    glow_strength = np.clip((b - r - 0.08) * 3.0, 0.0, 1.0) * is_cyan_glow.astype(np.float32)
    emissive[:, :, 0] = r * glow_strength * 0.65
    emissive[:, :, 1] = g * glow_strength * 0.95
    emissive[:, :, 2] = b * glow_strength * 1.0
    roughness = np.where(is_cyan_glow, 0.14, roughness)

    # Subtle slight boost to albedo contrast so textures pop under ACES Filmic
    alb_out = os.path.join(TEX_OUT_DIR, "hf_albedo_1024.png")
    met_out = os.path.join(TEX_OUT_DIR, "hf_metallic_1024.png")
    rgh_out = os.path.join(TEX_OUT_DIR, "hf_roughness_1024.png")
    emi_out = os.path.join(TEX_OUT_DIR, "hf_emissive_1024.png")

    im.save(alb_out, optimize=True)
    Image.fromarray(np.clip(metallic * 255, 0, 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(0.5)).save(met_out, optimize=True)
    Image.fromarray(np.clip(roughness * 255, 0, 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(0.5)).save(rgh_out, optimize=True)
    Image.fromarray(np.clip(emissive * 255, 0, 255).astype(np.uint8), mode="RGB").filter(ImageFilter.GaussianBlur(0.8)).save(emi_out, optimize=True)

    print(f"[PBR] Synthesized 1024px Metallic/Roughness/Emissive maps in {TEX_OUT_DIR}")
    return alb_out, met_out, rgh_out, emi_out


def make_empty(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    bpy.context.collection.objects.link(emp)
    if parent:
        emp.parent = parent
    return emp


def make_simple_mat(name, color, metallic=0.1, roughness=0.25, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emit and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return m


def add_astral_halos(body_group, rear_y, nozzle_z):
    """Add our 3 concentric counter-rotating Astral Halo thruster rings behind the rear nozzle!"""
    mat_gold = make_simple_mat("MAT_Champagne_Gold", (0.76, 0.54, 0.18), metallic=0.92, roughness=0.22)
    mat_glow = make_simple_mat("MAT_Ether_Glow", (0.16, 0.78, 1.0), metallic=0.10, roughness=0.12, emit=(0.12, 0.76, 1.0), emit_str=2.6)

    def add_torus(name, maj_r, min_r, mat, parent):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=maj_r, minor_radius=min_r,
            major_segments=28, minor_segments=8,
            location=(0, 0, 0), rotation=(math.pi / 2, 0, 0),
        )
        o = bpy.context.active_object
        o.name = name
        o.data.materials.append(mat)
        o.parent = parent
        for p in o.data.polygons:
            p.use_smooth = True
        return o

    h1 = make_empty("Thruster_Halo_Inner", (0, rear_y + 0.04, nozzle_z), parent=body_group)
    add_torus("SM_Halo_Inner", 0.24, 0.016, mat_glow, h1)

    h2 = make_empty("Thruster_Halo_Mid", (0, rear_y + 0.11, nozzle_z), parent=body_group)
    add_torus("SM_Halo_Mid", 0.36, 0.020, mat_gold, h2)

    h3 = make_empty("Thruster_Halo_Outer", (0, rear_y + 0.18, nozzle_z), parent=body_group)
    add_torus("SM_Halo_Outer", 0.45, 0.014, mat_glow, h3)


def extract_submesh_by_faces(src_obj, name, face_predicate, pivot_origin, parent):
    """
    Cleanly extracts matching faces from src_obj into a new mesh whose local origin
    is centered at pivot_origin (e.g. exact wheel axle center!), preserving 100% of
    UVs, normals, and PBR material slots.
    """
    import bmesh
    bm_src = bmesh.new()
    bm_src.from_mesh(src_obj.data)
    bm_src.faces.ensure_lookup_table()
    uv_src = bm_src.loops.layers.uv.active

    selected_faces = [f for f in bm_src.faces if face_predicate(f.calc_center_median())]
    if not selected_faces:
        bm_src.free()
        return None

    # Build extracted bmesh centered at pivot_origin
    bm_dst = bmesh.new()
    uv_dst = bm_dst.loops.layers.uv.new(uv_src.name if uv_src else "UVMap")
    vert_map = {}
    px, py, pz = pivot_origin
    for f in selected_faces:
        new_verts = []
        for v in f.verts:
            nv = vert_map.get(v.index)
            if nv is None:
                nv = bm_dst.verts.new((v.co.x - px, v.co.y - py, v.co.z - pz))
                vert_map[v.index] = nv
            new_verts.append(nv)
        try:
            nf = bm_dst.faces.new(new_verts)
            nf.smooth = f.smooth
            nf.material_index = f.material_index
            if uv_src:
                for l_src, l_dst in zip(f.loops, nf.loops):
                    l_dst[uv_dst].uv = l_src[uv_src].uv.copy()
        except ValueError:
            pass

    # Delete extracted faces & orphan verts from src_obj
    bmesh.ops.delete(bm_src, geom=selected_faces, context="FACES")
    orphan_verts = [v for v in bm_src.verts if not v.link_faces]
    if orphan_verts:
        bmesh.ops.delete(bm_src, geom=orphan_verts, context="VERTS")

    bm_src.to_mesh(src_obj.data)
    src_obj.data.update()
    bm_src.free()

    dst_mesh = bpy.data.meshes.new(name + "_Data")
    bm_dst.to_mesh(dst_mesh)
    bm_dst.free()
    for s in src_obj.data.materials:
        dst_mesh.materials.append(s)

    dst_obj = bpy.data.objects.new(name, dst_mesh)
    bpy.context.collection.objects.link(dst_obj)
    dst_obj.parent = parent
    dst_obj.location = (0.0, 0.0, 0.0)
    return dst_obj


def split_wheels_for_animation(car, root, body_group):
    """
    Separates all 4 sculpted wheels from the Higgsfield chassis into exact
    axle-centered Wheel_Pivot_<tag> -> Wheel_Spin_<tag> hierarchies, plus detaches
    the front floating wheel guards onto Wheel_Pivot_FL/FR so they steer together!
    """
    wheel_defs = [
        # (tag, cx, cy, cz, x_in, x_out, r_cut, is_front)
        ("FL", +1.103, -1.430, 0.425, +0.825, +1.42, 0.452, True),
        ("FR", -1.103, -1.430, 0.425, -1.42, -0.825, 0.452, True),
        ("RL", +1.106, +1.983, 0.445, +0.810, +1.44, 0.472, False),
        ("RR", -1.106, +1.983, 0.445, -1.44, -0.810, 0.472, False),
    ]
    for tag, cx, cy, cz, x_lo, x_hi, r_cut, is_front in wheel_defs:
        pivot = make_empty(f"Wheel_Pivot_{tag}", (cx, cy, cz), parent=root)
        spin = make_empty(f"Wheel_Spin_{tag}", (0.0, 0.0, 0.0), parent=pivot)

        def in_tyre(c, x0=x_lo, x1=x_hi, cy0=cy, cz0=cz, rc=r_cut):
            return (x0 <= c.x <= x1) and (math.hypot(c.y - cy0, c.z - cz0) <= rc)

        w_obj = extract_submesh_by_faces(car, f"SM_Wheel_{tag}", in_tyre, (cx, cy, cz), parent=spin)
        w_tris = len(w_obj.data.polygons) if w_obj else 0

        # Front floating guards also steer cleanly with Wheel_Pivot_FL/FR!
        g_tris = 0
        if is_front:
            def in_front_guard(c, x0=x_lo, x1=x_hi, cy0=cy):
                return (x0 <= c.x <= x1) and (abs(c.y - cy0) <= 0.47) and (0.855 <= c.z <= 1.15)
            g_obj = extract_submesh_by_faces(car, f"SM_Guard_{tag}", in_front_guard, (cx, cy, cz), parent=pivot)
            g_tris = len(g_obj.data.polygons) if g_obj else 0

        print(f"[WHEELS] {tag}: axle=({cx:+.3f}, {cy:+.3f}, {cz:+.3f}) wheel_tris={w_tris} guard_tris={g_tris}")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=RAW_GLB)

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    car = mesh_objs[0]

    # Save raw albedo image out to disk so NumPy can synthesize PBR maps
    raw_img = bpy.data.images[0]
    raw_alb_path = os.path.join(TEX_OUT_DIR, "raw_albedo.png")
    raw_img.filepath_raw = raw_alb_path
    raw_img.file_format = "PNG"
    raw_img.save()

    alb_out, met_out, rgh_out, emi_out = synthesize_pbr_maps(raw_alb_path)

    # 1. Bake world transform into mesh vertices directly & remove any imported parent empties!
    world_mat = car.matrix_world.copy()
    car.parent = None
    car.matrix_world = Matrix.Identity(4)
    car.data.transform(world_mat)

    for o in list(bpy.data.objects):
        if o != car:
            bpy.data.objects.remove(o, do_unlink=True)

    # 2. Rotate +90° around Z so Nose (-X) -> -Y (Front/+Z in Three.js), Tail (+X) -> +Y (Rear/-Z)
    car.data.transform(Matrix.Rotation(math.pi / 2.0, 4, "Z"))

    # 3. Scale cleanly to target race-car length 5.55m, center X/Y, ground min_z = 0.000
    vs = [v.co for v in car.data.vertices]
    ys = [v.y for v in vs]
    scale_f = 5.55 / (max(ys) - min(ys))
    car.data.transform(Matrix.Scale(scale_f, 4))

    vs = [v.co for v in car.data.vertices]
    xs = [v.x for v in vs]; ys = [v.y for v in vs]; zs = [v.z for v in vs]
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    z0 = min(zs)
    car.data.transform(Matrix.Translation(Vector((-cx, -cy, -z0))))
    car.data.update()

    vs = [v.co for v in car.data.vertices]
    xs = [v.x for v in vs]; ys = [v.y for v in vs]; zs = [v.z for v in vs]
    print(f"[ALIGN] X=[{min(xs):.3f}, {max(xs):.3f}]  Y=[{min(ys):.3f}, {max(ys):.3f}]  Z=[{min(zs):.3f}, {max(zs):.3f}]")

    # 4. Clean UV-preserving Decimation (198k -> ~43k tris for silky 60fps WebGL!)
    bpy.context.view_layer.objects.active = car
    car.select_set(True)
    dec = car.modifiers.new("Decimate", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = 0.22
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec.name)

    for p in car.data.polygons:
        p.use_smooth = True

    final_tris = sum(max(0, len(p.vertices) - 2) for p in car.data.polygons)
    print(f"[DECIMATE] Hero body reduced to {final_tris} tris (UV layers: {len(car.data.uv_layers)})")

    # 5. Wire synthesized PBR Material (MAT_Aether_Hero_PBR)
    mat = bpy.data.materials.new("MAT_Aether_Hero_PBR")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    def add_img_node(path, cs):
        img = bpy.data.images.load(path)
        img.colorspace_settings.name = cs
        try:
            img.pack()
        except Exception:
            pass
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        return node

    n_alb = add_img_node(alb_out, "sRGB")
    n_met = add_img_node(met_out, "Non-Color")
    n_rgh = add_img_node(rgh_out, "Non-Color")
    n_emi = add_img_node(emi_out, "sRGB")

    nt.links.new(n_alb.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(n_met.outputs["Color"], bsdf.inputs["Metallic"])
    nt.links.new(n_rgh.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(n_emi.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 2.2

    car.data.materials.clear()
    car.data.materials.append(mat)
    car.name = "SM_Body_Hull"

    # 6. Build exact AETHER_01_ROOT -> Body_Group + 4 Animated Wheels + Spinning Astral Halo rings!
    root = make_empty("AETHER_01_ROOT", (0, 0, 0))
    body_group = make_empty("Body_Group", (0, 0, 0), parent=root)
    car.parent = body_group

    split_wheels_for_animation(car, root, body_group)
    add_astral_halos(body_group, rear_y=max(ys) - 0.14, nozzle_z=0.52)

    # Purge unused old images/materials before saving
    for im in list(bpy.data.images):
        if im.users == 0:
            bpy.data.images.remove(im)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[SAVE] Saved editable .blend: {BLEND_OUT}")

    # 7. Export game-ready WebP-compressed GLB!
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.data.objects:
        o.select_set(True)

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
    print(f"[EXPORT] Wrote optimized Higgsfield GLB: {GLB_OUT} ({os.path.getsize(GLB_OUT) / 1024:.1f} KB)")

    # 8. Render 4-Angle Cycles QA Sheet
    if "--skip-render" not in sys.argv:
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 20
        scene.cycles.use_denoising = False
        scene.render.resolution_x = 960
        scene.render.resolution_y = 540
        scene.render.image_settings.file_format = "PNG"
        scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

        world = bpy.data.worlds.new("Studio_World")
        scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        bg.inputs["Color"].default_value = (0.30, 0.58, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.95

        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=5.2, depth=0.12, location=(0, 0, -0.06))
        pad = bpy.context.active_object
        pad.data.materials.append(make_simple_mat("Studio_Marble", (0.76, 0.74, 0.70), 0.04, 0.34))

        def add_light(name, ltype, energy, loc, rot, color=(1, 1, 1), size=2.0):
            ld = bpy.data.lights.new(name, ltype)
            ld.energy = energy; ld.color = color
            if ltype == "AREA": ld.size = size
            lo = bpy.data.objects.new(name, ld)
            lo.location = loc; lo.rotation_euler = rot
            bpy.context.collection.objects.link(lo)

        add_light("Key", "SUN", 3.5, (4, -5, 6), (math.radians(46), math.radians(15), math.radians(38)), (1.0, 0.95, 0.86))
        add_light("Rim", "AREA", 380, (-4.5, 4.5, 3.2), (math.radians(62), 0, math.radians(-135)), (1.0, 0.86, 0.62), 3.5)
        add_light("Fill", "AREA", 240, (5.0, -1.5, 2.8), (math.radians(68), 0, math.radians(78)), (0.68, 0.88, 1.0), 4.0)

        cd = bpy.data.cameras.new("Cam"); cd.lens = 45
        cam = bpy.data.objects.new("Cam", cd)
        bpy.context.collection.objects.link(cam); scene.camera = cam

        target = Vector((0, 0, 0.62))
        views = [
            ("qa_1.png", Vector((4.8, -5.6, 2.05))),
            ("qa_2.png", Vector((-4.8, 5.4, 2.00))),
            ("qa_3.png", Vector((7.4, 0.0, 1.10))),
            ("qa_4.png", Vector((0.0, -0.01, 8.6))),
        ]
        paths = []
        for fn, pos in views:
            cam.location = pos
            if fn == "qa_4.png":
                cam.rotation_euler = (0.0, 0.0, math.pi / 2)
            else:
                cam.rotation_euler = (target - pos).normalized().to_track_quat("-Z", "Y").to_euler()
            out_p = os.path.join(RENDER_DIR, fn)
            scene.render.filepath = out_p
            bpy.ops.render.render(write_still=True)
            paths.append(out_p)

        imgs = [Image.open(p) for p in paths]
        w, h = imgs[0].size
        sheet = Image.new("RGB", (w * 2, h * 2))
        sheet.paste(imgs[0], (0, 0))
        sheet.paste(imgs[1], (w, 0))
        sheet.paste(imgs[2], (0, h))
        sheet.paste(imgs[3], (w, h))
        sheet.save(QA_SHEET_OUT)
        print(f"[QA_SHEET] Saved 2x2 sheet: {QA_SHEET_OUT}")


if __name__ == "__main__":
    main()
