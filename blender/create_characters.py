"""Blender 5.x: four original toy characters, movement loops and a full snowman turn."""
import bpy, math, os, sys
from mathutils import Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRAMES = os.path.join(ROOT, 'rendered_frames')
os.makedirs(FRAMES, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.studiolight_rotate_z = 0.4
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'BOTH'
scene.display.shading.curvature_ridge_factor = 1.3
scene.display.shading.curvature_valley_factor = 0.7
scene.display.shading.show_specular_highlight = True
scene.display.shading.background_type = 'WORLD'
scene.render.film_transparent = True
scene.render.resolution_x = 384
scene.render.resolution_y = 448
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.fps = 24
scene.frame_start, scene.frame_end = 1, 17
scene.view_settings.view_transform = 'Standard'
def mat(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color,1)
    m.use_nodes = True
    n = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = (*color,1)
    n.inputs['Roughness'].default_value = 0.55
    return m
red=mat('Cranberry',(0.72,0.075,0.105)); white=mat('Warm snow',(0.96,0.96,0.91))
skin=mat('Peach',(1,0.64,0.43)); dark=mat('Midnight',(0.025,0.065,0.065))
gold=mat('Golden bell',(1,0.64,0.12)); brown=mat('Gingerbread',(0.56,0.27,0.105))
tan=mat('Vanilla muzzle',(0.91,0.65,0.36)); antler=mat('Caramel antlers',(0.37,0.16,0.06))
green=mat('Evergreen',(0.025,0.40,0.22)); lightgreen=mat('Pine tips',(0.055,0.52,0.29))
pink=mat('Pink cheeks',(1,0.31,0.30))
def empty(name, loc=(0,0,0), parent=None):
    o=bpy.data.objects.new(name,None); scene.collection.objects.link(o)
    o.location=loc; o.parent=parent
    return o
def sphere(name, loc, scale, material, parent):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16)
    o=bpy.context.object; o.name=name; o.parent=parent; o.location=loc; o.scale=scale
    o.data.materials.append(material)
    for p in o.data.polygons:p.use_smooth=True
    return o
def cone(name, loc, r1, r2, depth, material, parent):
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r1,radius2=r2,depth=depth)
    o=bpy.context.object;o.name=name;o.parent=parent;o.location=loc;o.data.materials.append(material)
    bevel=o.modifiers.new('Soft toy edges','BEVEL');bevel.width=0.06;bevel.segments=3
    o.modifiers.new('Soft normals','WEIGHTED_NORMAL')
    for p in o.data.polygons:p.use_smooth=True
    return o
def rod(name,a,b,r,material,parent):
    a,b=Vector(a),Vector(b)
    o=cone(name,(a+b)/2,r,r,(b-a).length,material,parent)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return o
def face(parent,z,sy=-0.45,eye_gap=.19):
    for x in [-eye_gap,eye_gap]:
        sphere('Shiny eye',(x,sy,z),(.052,.038,.073),dark,parent)
        sphere('Eye sparkle',(x-.013,sy-.034,z+.022),(.014,.012,.019),white,parent)
    for x in [-.32,.32]:sphere('Rosy cheek',(x,sy+.01,z-.15),(.09,.025,.045),pink,parent)
    # A small smiling curve facing the camera.
    cu=bpy.data.curves.new('Smile','CURVE');cu.dimensions='3D';cu.bevel_depth=.017;cu.bevel_resolution=3
    sp=cu.splines.new('POLY');sp.points.add(12)
    for i,p in enumerate(sp.points):
        u=i/12;p.co=(.12*(2*u-1),sy-.03,z-.23-.05*math.sin(math.pi*u),1)
    o=bpy.data.objects.new('Smile',cu);scene.collection.objects.link(o);o.parent=parent;o.data.materials.append(dark)
roots={}; limbs={}
# Santa: feet lift in place, opposite arms swing.
s=empty('Santa');roots['santa']=s
body=empty('Santa body',(0,0,0),s);limbs['body']=body
sphere('Red coat',(0,0,1.05),(.58,.40,.67),red,body)
sphere('Coat trim',(0,-.01,.62),(.57,.405,.11),white,body)
sphere('Belt',(0,-.005,.88),(.585,.412,.11),dark,body)
cone('Buckle',(0,-.435,.88),.10,.10,.06,gold,body).rotation_euler.x=math.pi/2
sphere('Head',(0,-.015,1.94),(.48,.41,.48),skin,body)
sphere('Beard',(0,-.29,1.65),(.43,.22,.36),white,body)
for x in [-.31,-.15,0,.15,.31]:sphere('Beard curl',(x,-.37,1.61),(.13,.13,.17),white,body)
face(body,2.0,-.403)
sphere('Round nose',(0,-.465,1.84),(.12,.11,.10),skin,body)
hat=cone('Santa hat',(0,.01,2.68),.49,.02,.76,red,body)
# Bend the tip, rather than tilting the entire hat away from the scalp.
for vertex in hat.data.vertices:
    vertex.co.x -= .08 * (vertex.co.z + .38) / .76
bpy.ops.mesh.primitive_torus_add(major_radius=.47,minor_radius=.105,major_segments=48,minor_segments=16)
brim=bpy.context.object;brim.name='Complete fluffy hat brim';brim.parent=body;brim.location=(0,0,2.30)
brim.data.materials.append(white)
for poly in brim.data.polygons:poly.use_smooth=True
sphere('Pom pom',(-.08,.01,3.06),(.15,.15,.15),white,body)
for side in [-1,1]:
    arm=empty('Santa arm '+str(side),(side*.47,0,1.43),body);limbs['sa'+str(side)]=arm
    sphere('Sleeve',(side*.12,0,-.20),(.18,.18,.38),red,arm)
    sphere('Cuff',(side*.18,-.02,-.44),(.18,.18,.10),white,arm)
    sphere('Mitten',(side*.18,-.02,-.55),(.17,.17,.18),white,arm)
    leg=empty('Santa step '+str(side),(side*.24,0,.55),s);limbs['sl'+str(side)]=leg
    sphere('Trouser',(0,0,-.13),(.18,.18,.30),red,leg)
    sphere('Boot',(0,-.12,-.38),(.22,.30,.15),dark,leg)
# Reindeer: gentle, clearly visible alternating left and right hops.
d=empty('Reindeer');roots['deer']=d
sphere('Deer body',(0,0,1.0),(.43,.32,.58),brown,d)
sphere('Tummy',(0,-.27,.98),(.29,.09,.38),tan,d)
sphere('Deer head',(0,-.015,1.88),(.48,.36,.49),brown,d)
sphere('Muzzle',(0,-.34,1.67),(.33,.16,.22),tan,d)
face(d,1.99,-.345)
sphere('Rudolph nose',(0,-.512,1.76),(.13,.11,.115),red,d)
for side in [-1,1]:
    e=sphere('Ear',(side*.45,0,2.12),(.24,.10,.13),brown,d);e.rotation_euler.y=side*-.45
    sphere('Ear inside',(side*.49,-.08,2.14),(.12,.035,.065),tan,d)
    rod('Antler main',(side*.27,.08,2.22),(side*.42,.08,2.95),.055,antler,d)
    rod('Antler tine',(side*.35,.08,2.60),(side*.65,.08,2.82),.05,antler,d)
    rod('Antler tip',(side*.44,.08,2.83),(side*.26,.08,3.02),.042,antler,d)
    arm=empty('Deer arm '+str(side),(side*.35,0,1.36),d);limbs['da'+str(side)]=arm
    sphere('Deer arm',(side*.13,0,-.19),(.12,.12,.32),brown,arm)
    sphere('Deer hand',(side*.19,-.02,-.40),(.14,.14,.13),dark,arm)
    sphere('Deer leg',(side*.20,0,.42),(.12,.13,.34),brown,d)
    sphere('Deer hoof',(side*.20,-.09,.16),(.16,.23,.13),dark,d)
sphere('Scarf',(0,0,1.49),(.39,.34,.105),red,d)
sc=sphere('Scarf end',(.29,-.29,1.22),(.09,.06,.26),red,d);sc.rotation_euler.y=-.20
sphere('Bell',(0,-.37,1.42),(.09,.08,.10),gold,d)
# Christmas tree: two raised hands, whole body sways side to side.
t=empty('Christmas Tree');roots['tree']=t
for z,r,h,m in [(0.85,.66,.88,green),(1.37,.55,.92,lightgreen),(1.88,.43,1.0,green)]:
    cone('Layer of branches',(0,0,z),r,.015,h,m,t)
for x in [-.23,.23]:
    sphere('Tree boot',(x,-.09,.18),(.18,.24,.14),brown,t)
face(t,1.55,-.405,.16)
for x,z in [(-.35,.8),(.28,.65),(.08,1.12),(-.23,1.48),(.19,1.83)]:
    sphere('Bauble',(x,-.43 if z<1.3 else -.32,z),(.075,.075,.075),red if x<0 else gold,t)
for side in [-1,1]:
    arm=empty('Raised tree arm '+str(side),(side*.39,0,1.39),t);limbs['ta'+str(side)]=arm
    rod('Raised arm',(0,0,0),(side*.31,-.03,.50),.095,green,arm)
    sphere('Waving mitten',(side*.34,-.03,.57),(.15,.12,.17),white,arm)
verts=[]
for i in range(10):
    a=math.pi/2+i*math.pi/5;r=.27 if i%2==0 else .12
    verts.append((r*math.cos(a),-.01,2.65+r*math.sin(a)))
mesh=bpy.data.meshes.new('Star');mesh.from_pydata(verts,[],[tuple(range(10))]);mesh.update()
o=bpy.data.objects.new('Golden star',mesh);scene.collection.objects.link(o);o.parent=t;o.data.materials.append(gold)
sol=o.modifiers.new('Toy thickness','SOLIDIFY');sol.thickness=.10
bev=o.modifiers.new('Rounded star','BEVEL');bev.width=.025;bev.segments=3
# Snowman: one complete gentle turn over a sustained four-beat cue.
n=empty('Snowman');roots['snowman']=n
sphere('Snow lower body',(0,0,.62),(.56,.44,.58),white,n)
sphere('Snow upper body',(0,0,1.25),(.43,.36,.43),white,n)
sphere('Snowman head',(0,-.015,1.95),(.40,.34,.40),white,n)
face(n,2.02,-.335,.155)
carrot=cone('Carrot nose',(0,-.46,1.88),.075,.006,.29,gold,n);carrot.rotation_euler.x=math.pi/2
for z in [.55,.87,1.18]:sphere('Coal button',(0,-.42,z),(.055,.035,.055),dark,n)
sphere('Red winter scarf',(0,0,1.59),(.39,.35,.09),red,n)
sc=sphere('Long scarf end',(.23,-.35,1.31),(.10,.055,.30),red,n);sc.rotation_euler.y=-.18
for side in [-1,1]:
    rod('Twig arm',(side*.34,0,1.34),(side*.77,-.02,1.62),.045,brown,n)
    rod('Twig finger',(side*.62,-.01,1.53),(side*.64,-.01,1.76),.034,brown,n)
    sphere('Snow mitten',(side*.78,-.02,1.63),(.12,.10,.13),white,n)
    sphere('Snow shoe',(side*.23,-.11,.16),(.20,.26,.11),dark,n)
cone('Top hat brim',(0,0,2.31),.46,.46,.085,dark,n)
cone('Top hat crown',(0,0,2.53),.29,.27,.40,dark,n)
cone('Hat red ribbon',(0,0,2.39),.297,.294,.09,red,n)
sphere('Hat holly leaf',(.24,-.21,2.44),(.11,.035,.05),green,n)
for x in [.18,.24]:sphere('Hat berry',(x,-.25,2.41),(.04,.035,.04),red,n)
for f in range(1,18):
    p=(f-1)/16*2*math.pi
    body.location.z=.035*math.cos(2*p)
    body.keyframe_insert('location',frame=f)
    for side in [-1,1]:
        leg=limbs['sl'+str(side)]
        leg.location.z=.55+.22*max(0,side*math.sin(p))
        leg.rotation_euler.x=side*.24*math.sin(p)
        leg.keyframe_insert('location',frame=f);leg.keyframe_insert('rotation_euler',frame=f)
        arm=limbs['sa'+str(side)];arm.rotation_euler.x=-side*.35*math.sin(p);arm.keyframe_insert('rotation_euler',frame=f)
        arm=limbs['da'+str(side)];arm.rotation_euler.y=side*.20+.18*math.sin(p);arm.keyframe_insert('rotation_euler',frame=f)
        arm=limbs['ta'+str(side)];arm.rotation_euler.y=.15*math.sin(p);arm.keyframe_insert('rotation_euler',frame=f)
    d.location.x=.38*math.sin(p);d.location.z=.22*abs(math.cos(p))
    d.rotation_euler.y=-.08*math.sin(p)
    for prop in ['location','rotation_euler']:d.keyframe_insert(prop,frame=f)
    t.rotation_euler.y=.11*math.sin(p);t.keyframe_insert('rotation_euler',frame=f)
    n.rotation_euler.z=p;n.keyframe_insert('rotation_euler',frame=f)
    n.location.z=.025*math.sin(p*2);n.keyframe_insert('location',frame=f)
bpy.ops.object.camera_add(location=(0,-9,4.0))
cam=bpy.context.object;cam.name='Portrait camera'
cam.rotation_euler=(Vector((0,0,1.55))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=3.8;scene.camera=cam
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','Christmas_Elf_Dance.blend'))
for name,root in roots.items():
    if '--snowman-only' in sys.argv and name!='snowman':continue
    for n,r in roots.items():
        for obj in [r,*r.children_recursive]:obj.hide_render=n!=name
    for f in range(1,17):
        scene.frame_set(f)
        scene.render.filepath=os.path.join(FRAMES,f'{name}-{f-1:02d}.png')
        bpy.ops.render.render(write_still=True)
    print('RENDERED',name,flush=True)
for r in roots.values():
    for obj in [r,*r.children_recursive]:obj.hide_render=False
for index,root in enumerate(roots.values()):
    placement=empty('Character stage placement '+str(index));placement.location.x=-2.7+index*1.8;root.parent=placement
cam.location=(0,-12,5);cam.rotation_euler=(Vector((0,0,1.5))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=9
scene.render.resolution_x=1536;scene.render.resolution_y=768
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','Christmas_Elf_Dance.blend'))
print('ALL_CHARACTERS_COMPLETE',flush=True)
