/**
 * The reel's WGSL (margin-reel and desk-style specs): one pipeline for the
 * drum, the knob, and the plate, told apart by a part id per vertex.
 *
 * - The drum and the knob turn about the reel's axis by the drum's angle.
 * - The drum reads its faces from an atlas whose alpha codes the material:
 *   lacquer (glossy black), ivory (matte engraving), or brass.
 * - The knob is brass, knurled by bending its normal with the angle.
 * - The plate is a bump-mapped quad: its map's height bevels the stepped
 *   bezel, its green marks brass, and its alpha cuts the window and the slot.
 *
 * Shading is physically based: GGX specular with Schlick Fresnel and Smith
 * shadowing, one lamp from the desk lamp's direction, and a warm room
 * reflected in the metal. The canvas isn't sRGB, so the shader encodes gamma.
 */

export const REEL_WGSL = /* wgsl */ `
struct Uniforms {
  // xyz: the direction toward the lamp; w: the drum's angle in degrees.
  light: vec4f,
  // xy: the reel's size in CSS px; zw: one texel of the plate map.
  size: vec4f,
  // x: the axis's y.
  axis: vec4f,
  // The palette's brass and lacquer (sRGB), so the colors stay in palette.ts.
  brass: vec4f,
  lacquer: vec4f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var drumTex: texture_2d<f32>;
@group(0) @binding(2) var plateTex: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;

struct VOut {
  @builtin(position) pos: vec4f,
  @location(0) normal: vec3f,
  @location(1) uv: vec2f,
  @location(2) part: f32,
  // The angle around the axis, after turning, in radians (for the knurl).
  @location(3) turn: f32,
};

const PI = 3.14159265;

@vertex
fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) part: f32) -> VOut {
  var pos = p;
  var normal = n;
  var turn = 0.0;
  if (part < 1.5) {
    // Turn about the axis (x), through (y = axis, z = 0), by -angle.
    let a = radians(u.light.w);
    let c = cos(a);
    let s = sin(a);
    let ly = p.y - u.axis.x;
    let lz = p.z;
    pos = vec3f(p.x, u.axis.x + ly * c - lz * s, lz * c + ly * s);
    normal = vec3f(n.x, n.y * c - n.z * s, n.z * c + n.y * s);
    turn = atan2(normal.y, normal.z);
  }
  var out: VOut;
  // Orthographic: CSS px to clip space, nearer the viewer (larger z) is smaller depth.
  out.pos = vec4f(pos.x / u.size.x * 2.0 - 1.0, 1.0 - pos.y / u.size.y * 2.0, 0.5 - pos.z / 100.0, 1.0);
  out.normal = normal;
  out.uv = uv;
  out.part = part;
  out.turn = turn;
  return out;
}

fn toLinear(c: vec3f) -> vec3f {
  return pow(c, vec3f(2.2));
}

fn ggx(nh: f32, a: f32) -> f32 {
  let a2 = a * a;
  let d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

fn smith(nv: f32, nl: f32, a: f32) -> f32 {
  let k = a * 0.5;
  return (nv / (nv * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
}

/** The room the metal reflects: warm light above, the dark desk below (y points down). */
fn room(r: vec3f) -> vec3f {
  let up = smoothstep(-0.3, 0.9, -r.y);
  return mix(vec3f(0.05, 0.045, 0.04), vec3f(0.95, 0.85, 0.66), up) * 0.7;
}

fn shade(n: vec3f, base: vec3f, metal: f32, rough: f32) -> vec3f {
  let v = vec3f(0.0, 0.0, 1.0);
  let l = normalize(u.light.xyz);
  let h = normalize(l + v);
  let nl = max(dot(n, l), 0.0);
  let nv = max(dot(n, v), 0.001);
  let nh = max(dot(n, h), 0.0);
  let a = max(rough * rough, 0.02);
  let f0 = mix(vec3f(0.04), base, metal);
  let fresnel = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  let spec = ggx(nh, a) * smith(nv, nl, a) * fresnel / max(4.0 * nv * nl, 0.001);
  let diffuse = (1.0 - metal) * base / PI;
  let lamp = vec3f(1.0, 0.94, 0.84) * 3.4;
  let direct = (diffuse * (1.0 - fresnel) + spec) * lamp * nl;
  let reflection = room(reflect(-v, n)) * (f0 + (1.0 - f0) * pow(1.0 - nv, 5.0)) * (1.0 - rough * 0.7);
  let ambient = base * 0.05 * (1.0 - metal);
  return direct + reflection + ambient;
}

@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let brass = toLinear(u.brass.rgb);
  var n = normalize(in.normal);
  var color = vec3f(0.0);
  if (in.part < 0.5) {
    // The drum: the atlas's color, and its alpha's material.
    let texel = textureSampleLevel(drumTex, samp, in.uv, 0.0);
    let base = toLinear(texel.rgb);
    if (texel.a < 0.4) {
      color = shade(n, base, 1.0, 0.32);
    } else if (texel.a < 0.8) {
      color = shade(n, base, 0.0, 0.55);
    } else {
      color = shade(n, base, 0.0, 0.16);
    }
  } else if (in.part < 1.5) {
    // The knob: knurled brass, its normal bent around the axis by 48 ridges.
    let tangent = vec3f(0.0, cos(in.turn), -sin(in.turn));
    let ridge = sin(in.uv.y * 2.0 * PI * 48.0);
    n = normalize(n + tangent * 0.55 * ridge);
    color = shade(n, brass, 1.0, 0.28 + 0.12 * abs(ridge));
  } else {
    // The plate: cut where the map is clear; beveled by its height; brass or lacquer.
    let map = textureSampleLevel(plateTex, samp, in.uv, 0.0);
    if (map.a < 0.5) {
      discard;
    }
    let hx = textureSampleLevel(plateTex, samp, in.uv + vec2f(u.size.z, 0.0), 0.0).r
      - textureSampleLevel(plateTex, samp, in.uv - vec2f(u.size.z, 0.0), 0.0).r;
    let hy = textureSampleLevel(plateTex, samp, in.uv + vec2f(0.0, u.size.w), 0.0).r
      - textureSampleLevel(plateTex, samp, in.uv - vec2f(0.0, u.size.w), 0.0).r;
    n = normalize(vec3f(-hx * 6.0, -hy * 6.0, 1.0));
    if (map.g > 0.5) {
      color = shade(n, brass, 1.0, 0.3);
    } else {
      color = shade(n, toLinear(u.lacquer.rgb), 0.0, 0.22);
    }
  }
  // Tone map, then encode gamma for the canvas.
  let mapped = color / (color + vec3f(1.0));
  return vec4f(pow(mapped * 1.6, vec3f(1.0 / 2.2)), 1.0);
}
`;
