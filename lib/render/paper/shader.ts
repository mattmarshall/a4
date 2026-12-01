/**
 * WGSL for the paper view. The paper is deformed on the CPU (deform.ts,
 * `deformAttributes`): each vertex arrives with its world position, the
 * printed side's normal, and its crease factor, so the vertex stages only
 * transform. The `Uniforms` struct mirrors `UNIFORM_OFFSETS` in uniforms.ts
 * (a test checks every offset).
 *
 * Three draws, in order, each writing premultiplied color, so the canvas can
 * be transparent and the page's own desk shows through:
 * 1. `vsShadow`/`fsShadow`: the sheet projected onto the desk along the light,
 *    lighter where the paper is higher above it.
 * 2. `vsContact`/`fsContact`: the soft contact shadow around the part of the
 *    sheet resting on the desk (`restingFootprint`).
 * 3. `vsPaper`/`fsPaper`: the sheet, with the page on its front.
 * The two shadows test and mark the stencil, so the desk darkens once where
 * they overlap, and where folds overlap.
 */

/** The uniform block both the paper's and the line focus's shaders read. */
const UNIFORMS_WGSL = /* wgsl */ `
struct Uniforms {
  viewProj: mat4x4f,
  eye: vec4f,
  lightDir: vec4f,   // xyz: direction toward the light
  shadow: vec4f,     // x: how dark lifted paper's shadow is; y: how dark the contact shadow is
  paper: vec4f,      // xy: the sheet's width and height in mm
  footprint: vec4f,  // where the sheet rests: x0, z0, x1, z1 in mm; x1 < x0 when it doesn't
  brass: vec4f,      // rgb: the desk style's brass
};
`;

export const PAPER_WGSL = /* wgsl */ `
${UNIFORMS_WGSL}
@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(1) var pageTex: texture_2d<f32>;
@group(0) @binding(2) var pageSampler: sampler;

struct PaperIn {
  @location(0) uv: vec2f,
  @location(1) position: vec3f,
  @location(2) normal: vec3f,   // printed side; +Y when flat
  @location(3) crease: f32,
};

struct PaperOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) normal: vec3f,
  @location(2) world: vec3f,
  @location(3) crease: f32,
};

@vertex
fn vsPaper(in: PaperIn) -> PaperOut {
  var out: PaperOut;
  out.position = U.viewProj * vec4f(in.position, 1.0);
  out.uv = in.uv;
  out.normal = in.normal;
  out.world = in.position;
  out.crease = in.crease;
  return out;
}

fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let t = fract(p);
  let s = t * t * (3.0 - 2.0 * t);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), s.x), mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), s.x), s.y);
}

// Four octaves of noise, centered on 0.
fn fbm(p: vec2f) -> f32 {
  var sum = 0.0;
  var amp = 0.5;
  var q = p;
  for (var i = 0; i < 4; i++) {
    sum += amp * (noise(q) - 0.5);
    q = q * 2.03 + vec2f(17.0, 5.0);
    amp *= 0.5;
  }
  return sum;
}

fn luminance(c: vec3f) -> f32 {
  return dot(c, vec3f(0.2126, 0.7152, 0.0722));
}

@fragment
fn fsPaper(in: PaperOut) -> @location(0) vec4f {
  let page = textureSample(pageTex, pageSampler, in.uv).rgb;
  let view = normalize(U.eye.xyz - in.world);
  var n = normalize(in.normal);
  let front = dot(n, view) > 0.0;
  if (!front) { n = -n; }
  let mm = in.uv * U.paper.xy;

  // The paper itself: formation (the pulp's clouds, a few mm across), fibers
  // along the grain (the sheet's long side), and tooth, the fine relief that
  // tilts the surface.
  let formation = fbm(mm * 0.7);
  let fiber = noise(vec2f(mm.x * 7.0, mm.y * 0.6)) * 0.6 + noise(vec2f(mm.x * 19.0 + 3.0, mm.y * 1.4)) * 0.4 - 0.5;
  let tooth = vec2f(noise(mm * 3.1) - 0.5, noise(mm * 3.1 + 31.0) - 0.5) + vec2f(noise(mm * 9.0) - 0.5, noise(mm * 9.0 + 7.0) - 0.5) * 0.5;
  n = normalize(n + vec3f(tooth.x, 0.0, tooth.y) * 0.045);

  var albedo = select(vec3f(0.925, 0.915, 0.885), page, front);
  albedo = albedo * (1.0 + formation * 0.022 + fiber * 0.014);
  // Ink soaks into the fibers unevenly: its darkness breaks up a little.
  let ink = clamp(1.0 - luminance(page) / 0.85, 0.0, 1.0) * select(0.0, 1.0, front);
  albedo = mix(albedo, albedo + vec3f(0.07) * (fiber + formation), ink * 0.6);

  // A warm key light, a cooler fill from the room above, and a little light
  // that paper scatters past its terminator.
  let l = normalize(U.lightDir.xyz);
  let ndl = dot(n, l);
  let key = mix(max(ndl, 0.0), max((ndl + 0.35) / 1.35, 0.0), 0.25);
  let sky = 0.5 + 0.5 * n.y;
  // The lamp's pool of light: brightest near the middle of the sheet.
  let r = length(in.world.xz / (U.paper.xy * vec2f(0.95, 0.85)));
  let pool = 1.0 - 0.06 * smoothstep(0.25, 1.15, r);
  let ao = 1.0 - in.crease * 0.22;
  let light = (vec3f(1.0, 0.985, 0.955) * 0.62 * key + vec3f(0.93, 0.95, 1.0) * (0.32 + 0.12 * sky)) * pool * ao;
  let halfway = normalize(l + view);
  let sheen = pow(max(dot(n, halfway), 0.0), 24.0) * 0.03;
  return vec4f(albedo * light + vec3f(sheen), 1.0);
}

struct ShadowOut {
  @builtin(position) position: vec4f,
  @location(0) height: f32,
};

@vertex
fn vsShadow(in: PaperIn) -> ShadowOut {
  let l = normalize(U.lightDir.xyz);
  // Project onto the desk (y = 0) along the light.
  let onDesk = in.position - l * (in.position.y / max(l.y, 0.05));
  var out: ShadowOut;
  out.position = U.viewProj * vec4f(onDesk.x, 0.0, onDesk.z, 1.0);
  out.height = in.position.y;
  return out;
}

@fragment
fn fsShadow(in: ShadowOut) -> @location(0) vec4f {
  // Light wraps around paper held high, so its shadow is lighter.
  let a = U.shadow.x * mix(1.0, 0.45, smoothstep(0.0, 70.0, in.height));
  return vec4f(0.0, 0.0, 0.0, a);
}

struct ContactOut {
  @builtin(position) position: vec4f,
  @location(0) desk: vec2f,
};

// How far past the resting paper, in mm, the contact shadow reaches.
const CONTACT_REACH = 12.0;

@vertex
fn vsContact(@builtin(vertex_index) i: u32) -> ContactOut {
  var corners = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
  let f = U.footprint;
  let p = mix(f.xy - vec2f(CONTACT_REACH), f.zw + vec2f(CONTACT_REACH), corners[i]);
  var out: ContactOut;
  out.position = U.viewProj * vec4f(p.x, 0.0, p.y, 1.0);
  out.desk = p;
  return out;
}

@fragment
fn fsContact(in: ContactOut) -> @location(0) vec4f {
  let f = U.footprint;
  if (f.z < f.x) { discard; }
  // The shadow falls a little away from the light, more so when it is low.
  let l = normalize(U.lightDir.xyz);
  let away = -normalize(vec2f(l.x, l.z) + vec2f(1e-4, 0.0)) * 1.4 * (1.0 - l.y);
  let half = (f.zw - f.xy) * 0.5;
  let q = abs(in.desk - ((f.xy + f.zw) * 0.5 + away)) - half;
  // Distance outside the box, in mm (0 inside).
  let d = length(max(q, vec2f(0.0)));
  let tight = exp(-d / 0.7) * 0.6;
  let soft = exp(-d / 4.0) * 0.4;
  return vec4f(0.0, 0.0, 0.0, U.shadow.y * (tight + soft));
}
`;

/**
 * The line focus (line-focus spec), drawn after the paper in the same pass
 * and depth buffer. Each strip's vertices (scene.ts, `focusVertices`) come in
 * three parts:
 * 1. `fsStripShadow`: the strip's shadow on its slot, soft at the edges.
 * 2. `fsStrip`: the strip, textured with the row repainted at its size, lit
 *    by the lamp as the paper is, with a stronger sheen and a brass rule.
 * 3. `fsFace`: four pale brass side faces from the slot's edges to the
 *    strip's, with a brighter line along each edge that joins them.
 * Group 1 holds the strip's own texture.
 */
export const FOCUS_WGSL = /* wgsl */ `
${UNIFORMS_WGSL}
@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(2) var pageSampler: sampler;
@group(1) @binding(0) var stripTex: texture_2d<f32>;

struct FocusIn {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) alpha: f32,
};

struct FocusOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) normal: vec3f,
  @location(2) world: vec3f,
  @location(3) alpha: f32,
};

@vertex
fn vsFocus(in: FocusIn) -> FocusOut {
  var out: FocusOut;
  out.position = U.viewProj * vec4f(in.position, 1.0);
  out.uv = in.uv;
  out.normal = in.normal;
  out.world = in.position;
  out.alpha = in.alpha;
  return out;
}

@fragment
fn fsStrip(in: FocusOut) -> @location(0) vec4f {
  let page = textureSample(stripTex, pageSampler, in.uv).rgb;
  let px = fwidth(in.uv);
  let view = normalize(U.eye.xyz - in.world);
  var n = normalize(in.normal);
  if (dot(n, view) < 0.0) { n = -n; }
  // The paper's light (shader.ts, fsPaper), without its tooth: key, fill, and sheen.
  let l = normalize(U.lightDir.xyz);
  let ndl = dot(n, l);
  let key = mix(max(ndl, 0.0), max((ndl + 0.35) / 1.35, 0.0), 0.25);
  let sky = 0.5 + 0.5 * n.y;
  let light = vec3f(1.0, 0.985, 0.955) * 0.62 * key + vec3f(0.93, 0.95, 1.0) * (0.32 + 0.12 * sky);
  let halfway = normalize(l + view);
  // It catches the lamp: a broader, brighter sheen than the paper's.
  let sheen = pow(max(dot(n, halfway), 0.0), 16.0) * 0.08;
  var color = page * light + vec3f(sheen);
  // A hairline brass rule round the edge, a pixel or so wide.
  let d = min(min(in.uv.x, 1.0 - in.uv.x) / max(px.x, 1e-5), min(in.uv.y, 1.0 - in.uv.y) / max(px.y, 1e-5));
  let rule = 1.0 - smoothstep(0.6, 1.6, d);
  color = mix(color, U.brass.rgb * (0.7 + 0.5 * key) + vec3f(sheen), rule * 0.85);
  return vec4f(color, 1.0);
}

@fragment
fn fsFace(in: FocusOut) -> @location(0) vec4f {
  let px = fwidth(in.uv);
  // u runs across the face, from one joining edge to the other.
  let d = min(in.uv.x, 1.0 - in.uv.x) / max(px.x, 1e-5);
  let line = 1.0 - smoothstep(0.5, 1.5, d);
  let a = clamp(in.alpha * (1.0 + 1.6 * line), 0.0, 1.0);
  return vec4f(U.brass.rgb * a, a);
}

@fragment
fn fsStripShadow(in: FocusOut) -> @location(0) vec4f {
  let soft = smoothstep(0.0, 0.12, min(in.uv.x, 1.0 - in.uv.x)) * smoothstep(0.0, 0.3, min(in.uv.y, 1.0 - in.uv.y));
  return vec4f(0.0, 0.0, 0.0, in.alpha * soft);
}
`;
