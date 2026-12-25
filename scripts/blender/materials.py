"""Материалы Cycles: общие построители для любой комнаты."""
import bpy


class Nodes:
    """Короткая запись графа материала."""

    def __init__(self, material, keep=False):  # материал или источник света
        self.material, self.tree = material, material.node_tree
        if not keep:
            self.tree.nodes.clear()

    def add(self, kind, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def link(self, source, target):
        self.tree.links.new(source, target)

    def feed(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.link(value, socket)
        elif value is not None:
            if socket.type == 'RGBA' and len(value) == 3:
                value = (*value, 1)
            socket.default_value = value

    def math(self, operation, a, b=None, c=None, clamp=False):
        node = self.add('ShaderNodeMath', operation=operation, use_clamp=clamp)
        for socket, value in zip(node.inputs, (a, b, c)):
            self.feed(socket, value)
        return node.outputs[0]

    def ramp(self, value, low, high, to_low=0.0, to_high=1.0):
        node = self.add('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        for socket, item in zip(node.inputs, (value, low, high, to_low, to_high)):
            self.feed(socket, item)
        return node.outputs[0]

    def mix(self, factor, a, b, blend='MIX'):
        node = self.add('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        self.feed(node.inputs[0], factor)
        self.feed(node.inputs[6], a)
        self.feed(node.inputs[7], b)
        return node.outputs[2]

    def noise(self, vector, scale, detail=3, roughness=.5):
        node = self.add('ShaderNodeTexNoise')
        self.feed(node.inputs['Vector'], vector)
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        node.inputs['Roughness'].default_value = roughness
        return node.outputs[0]

    def stretched(self, vector, scale):
        node = self.add('ShaderNodeMapping')
        self.feed(node.inputs['Vector'], vector)
        node.inputs['Scale'].default_value = scale
        return node.outputs[0]

    def coordinates(self, kind='Object'):
        return self.add('ShaderNodeTexCoord').outputs[kind]

    def bump(self, height, distance, strength=1.0, normal=None):
        node = self.add('ShaderNodeBump')
        node.inputs['Distance'].default_value = distance
        node.inputs['Strength'].default_value = strength
        self.feed(node.inputs['Height'], height)
        self.feed(node.inputs['Normal'], normal)
        return node.outputs[0]

    def bevel(self, radius, samples=4):
        node = self.add('ShaderNodeBevel', samples=samples)
        node.inputs['Radius'].default_value = radius
        return node.outputs[0]

    def surface(self, shader):
        output = self.add('ShaderNodeOutputMaterial')
        self.link(shader, output.inputs['Surface'])

    def principled(self, **inputs):
        node = self.add('ShaderNodeBsdfPrincipled')
        for key, value in inputs.items():
            self.feed(node.inputs[key.replace('_', ' ')], value)
        self.surface(node.outputs[0])
        return node


def image(path, color=True):
    loaded = bpy.data.images.load(path, check_existing=True)
    loaded.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return loaded


def make_stone(material, picture, uv_name='Камень'):
    """Матовый керамогранит по фото плитки: цвет с фото, мелкий рельеф, неровный блеск."""
    n = Nodes(material)
    place = n.add('ShaderNodeNewGeometry').outputs['Position']
    uv = n.add('ShaderNodeUVMap', uv_map=uv_name).outputs[0]
    first = n.add('ShaderNodeTexImage', image=picture, extension='MIRROR', interpolation='Cubic')
    n.link(uv, first.inputs[0])
    second = n.add('ShaderNodeTexImage', image=picture, extension='MIRROR', interpolation='Cubic')
    n.link(n.add('ShaderNodeUVMap', uv_map=uv_name + ' 2').outputs[0], second.inputs[0])
    # Близость к линии отражения (целые координаты) по каждой оси, где грань больше плитки.
    at, wide = n.add('ShaderNodeSeparateXYZ'), n.add('ShaderNodeSeparateXYZ')
    n.link(uv, at.inputs[0])
    n.link(n.add('ShaderNodeAttribute', attribute_name=uv_name + ' больше').outputs['Vector'], wide.inputs[0])
    near = [n.math('MULTIPLY', wide.outputs[k], n.math('MULTIPLY', 2, n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', at.outputs[k]), .5)))) for k in (0, 1)]
    edge = n.math('ADD', n.math('MAXIMUM', *near), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(place, 3.2, 5, .62), .5), .9))
    use = n.math('MAXIMUM', wide.outputs[0], wide.outputs[1])
    color = n.mix(n.math('MULTIPLY', use, n.ramp(edge, .46, .56)), first.outputs[0], second.outputs[0])
    light = n.add('ShaderNodeRGBToBW')
    n.link(color, light.inputs[0])
    patches = n.noise(place, 5.5, 5, .6)
    roughness = n.math('ADD', n.ramp(patches, .3, .7, .50, .60), n.math('MULTIPLY', n.math('SUBTRACT', .58, light.outputs[0]), .35))
    relief = n.bump(light.outputs[0], .0010, .55)
    relief = n.bump(n.noise(place, 420, 3, .6), .00012, .5, relief)
    n.principled(Base_Color=color, Roughness=roughness, Normal=relief)
    material['роль'] = 'stone'


def make_wood(material):
    """Ламинированная плита: рисунок и масштаб остаются из GLB, поры берутся из того же рисунка."""
    n = Nodes(material, keep=True)
    picture = next(x for x in n.tree.nodes if x.type == 'TEX_IMAGE')
    picture.interpolation = 'Cubic'
    for node in list(n.tree.nodes):
        if node.type not in {'TEX_IMAGE', 'MAPPING', 'UVMAP', 'TEX_COORD', 'FRAME'} and not node.name.startswith('Mapping'):
            if any(link.to_node == picture for out in node.outputs for link in out.links):
                continue
            n.tree.nodes.remove(node)
    light = n.add('ShaderNodeRGBToBW')
    n.link(picture.outputs[0], light.inputs[0])
    roughness = n.ramp(light.outputs[0], .03, .085, .62, .47)
    relief = n.bump(light.outputs[0], .0035, .5)
    n.principled(Base_Color=picture.outputs[0], Roughness=roughness, Normal=relief, Specular_IOR_Level=.42)


def make_paint(material, color, roughness=.9, grain=.00006):
    n = Nodes(material)
    place = n.add('ShaderNodeNewGeometry').outputs['Position']
    n.principled(Base_Color=color, Roughness=roughness, Specular_IOR_Level=.3,
                 Normal=n.bump(n.noise(place, 260, 2), grain, .4))


def make_plain(material, color, roughness, metallic=0, bevel=.0006, uneven=.05, **more):
    """Гладкая деталь с фаской и чуть неровным блеском."""
    n = Nodes(material)
    place = n.add('ShaderNodeNewGeometry').outputs['Position']
    n.principled(Base_Color=color, Metallic=metallic, Normal=n.bevel(bevel) if bevel else None,
                 Roughness=n.ramp(n.noise(place, 14, 4), .3, .7, roughness - uneven, roughness + uneven), **more)


def make_brushed(material, color, roughness, bevel=.0008, stretch=(900, 900, 14), depth=.00002):
    """Шлифованный металл: тонкие риски поверх гладкой формы."""
    n = Nodes(material)
    place = n.coordinates('Object')
    lines = n.noise(n.stretched(place, stretch), 1, 3, .6)
    n.principled(Base_Color=color, Metallic=1, Anisotropic=.35,
                 Roughness=n.ramp(lines, .25, .75, roughness - .05, roughness + .06),
                 Normal=n.bump(lines, depth, .35, n.bevel(bevel) if bevel else None))


def make_mirror(material, tint=(.90, .90, .90)):
    n = Nodes(material)
    n.principled(Base_Color=tint, Metallic=1, Roughness=0)


def make_lens(material, color, strength, off=(.62, .61, .59), roughness=.35):
    """Молочное стекло светильника: включено — светится, выключено — обычная матовая поверхность.
    Переключает room.light() узлом «Включён»."""
    n = Nodes(material)
    plain = n.add('ShaderNodeBsdfPrincipled')
    n.feed(plain.inputs['Base Color'], off)
    n.feed(plain.inputs['Roughness'], roughness)
    glow = n.add('ShaderNodeEmission')
    n.feed(glow.inputs[0], color)
    glow.inputs[1].default_value = strength
    switch = n.add('ShaderNodeMixShader')
    switch.name = 'Включён'
    switch.inputs[0].default_value = 1
    n.link(plain.outputs[0], switch.inputs[1])
    n.link(glow.outputs[0], switch.inputs[2])
    n.surface(switch.outputs[0])


def make_smoked_glass(material, clear_radius, edge_radius, tint=.30):
    """Стекло люка: по краю глухая чёрная печать, в середине тёмное прозрачное, спереди отражает комнату."""
    n = Nodes(material)
    place = n.add('ShaderNodeSeparateXYZ')
    n.link(n.coordinates('Object'), place.inputs[0])
    radius = n.math('SQRT', n.math('ADD', n.math('POWER', place.outputs[0], 2), n.math('POWER', place.outputs[2], 2)))
    print_mask = n.ramp(radius, clear_radius, edge_radius)
    clear = n.add('ShaderNodeBsdfTransparent')
    clear.inputs[0].default_value = (tint, tint, tint * 1.02, 1)
    black = n.add('ShaderNodeBsdfDiffuse')
    black.inputs[0].default_value = (.006, .006, .0065, 1)
    body = n.add('ShaderNodeMixShader')
    n.link(print_mask, body.inputs[0])
    n.link(clear.outputs[0], body.inputs[1])
    n.link(black.outputs[0], body.inputs[2])
    gloss = n.add('ShaderNodeBsdfGlossy')
    gloss.inputs['Roughness'].default_value = .025
    fresnel = n.add('ShaderNodeFresnel')
    fresnel.inputs[0].default_value = 1.52
    out = n.add('ShaderNodeMixShader')
    n.link(fresnel.outputs[0], out.inputs[0])
    n.link(body.outputs[0], out.inputs[1])
    n.link(gloss.outputs[0], out.inputs[2])
    n.surface(out.outputs[0])
