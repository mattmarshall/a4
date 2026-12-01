/**
 * The reel in WebGPU (margin-reel spec): the drum and the knob as turning
 * cylinders and the plate as a bump-mapped quad (shader.ts), drawn on demand
 * on a device shared with the 3D sheets, at up to 2× pixel ratio with 4×
 * multisampling. `reelMesh` is pure, so Node tests it.
 */

import { PALETTE } from "../palette.ts";
import type { GpuProvider } from "../paper/gpu.ts";
import { AXIS_Y, DRUM_R, drumAtlas, KNOB, lampDirection, plateMap, REEL_H, REEL_W, WINDOW } from "./layout.ts";
import { STEP } from "./motion.ts";
import { REEL_WGSL } from "./shader.ts";

const BUFFER = { COPY_DST: 0x0008, VERTEX: 0x0020, UNIFORM: 0x0040 } as const;
const TEXTURE = { COPY_DST: 0x02, TEXTURE_BINDING: 0x04, RENDER_ATTACHMENT: 0x10 } as const;
const STAGE = { VERTEX: 0x1, FRAGMENT: 0x2 } as const;
const SAMPLES = 4;
/** Floats per vertex: position (3), normal (3), uv (2), part (1). */
const FLOATS = 9;
/** The plate sits in front of the drum and the knob. */
const PLATE_Z = DRUM_R + 6;

/** A cylinder about the reel's axis from x0 to x1, as triangles. `vOf` maps an angle (degrees) to the texture's v. */
function cylinder(
  out: number[],
  x0: number,
  x1: number,
  r: number,
  part: number,
  segments: number,
  vOf: (deg: number) => number,
): void {
  const start = -STEP / 2;
  for (let i = 0; i < segments; i++) {
    const d0 = start + (i * 360) / segments;
    const d1 = start + ((i + 1) * 360) / segments;
    const vertex = (x: number, deg: number, u: number) => {
      const a = (deg * Math.PI) / 180;
      const sy = Math.sin(a);
      const cz = Math.cos(a);
      out.push(x, AXIS_Y + r * sy, r * cz, 0, sy, cz, u, vOf(deg), part);
    };
    vertex(x0, d0, 0);
    vertex(x1, d0, 1);
    vertex(x1, d1, 1);
    vertex(x0, d0, 0);
    vertex(x1, d1, 1);
    vertex(x0, d1, 0);
  }
}

/** The reel's triangles: the drum (part 0), the knob (1), and the plate (2). */
function reelMesh(): Float32Array {
  const out: number[] = [];
  // Name k faces the window at k × STEP: the atlas's face k spans v from k/8 to (k+1)/8.
  cylinder(out, WINDOW.x0, WINDOW.x1, DRUM_R, 0, 128, (deg) => (deg + STEP / 2) / 360);
  cylinder(out, KNOB.x0, KNOB.x1, KNOB.r, 1, 96, (deg) => deg / 360);
  const quad: [number, number][] = [
    [0, 0],
    [REEL_W, 0],
    [REEL_W, REEL_H],
    [0, 0],
    [REEL_W, REEL_H],
    [0, REEL_H],
  ];
  for (const [x, y] of quad) out.push(x, y, PLATE_Z, 0, 0, 1, x / REEL_W, y / REEL_H, 2);
  return new Float32Array(out);
}

/** A palette hex color as sRGB floats. */
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class GpuReel {
  readonly #canvas: HTMLCanvasElement;
  readonly #device: GPUDevice;
  readonly #context: GPUCanvasContext;
  readonly #format: GPUTextureFormat;
  readonly #pipeline: GPURenderPipeline;
  readonly #vertices: GPUBuffer;
  readonly #count: number;
  readonly #uniforms: GPUBuffer;
  readonly #bindGroup: GPUBindGroup;
  readonly #textures: GPUTexture[];
  #msaa: GPUTexture | null = null;
  readonly #plateTexel: [number, number];

  private constructor(
    canvas: HTMLCanvasElement,
    device: GPUDevice,
    context: GPUCanvasContext,
    format: GPUTextureFormat,
    names: readonly string[],
  ) {
    this.#canvas = canvas;
    this.#device = device;
    this.#context = context;
    this.#format = format;
    context.configure({ device, format, alphaMode: "premultiplied" });

    const mesh = reelMesh();
    this.#count = mesh.length / FLOATS;
    this.#vertices = device.createBuffer({ size: mesh.byteLength, usage: BUFFER.VERTEX | BUFFER.COPY_DST });
    device.queue.writeBuffer(this.#vertices, 0, mesh);
    this.#uniforms = device.createBuffer({ size: 5 * 16, usage: BUFFER.UNIFORM | BUFFER.COPY_DST });

    const upload = (source: HTMLCanvasElement | OffscreenCanvas): GPUTexture => {
      const texture = device.createTexture({
        size: [source.width, source.height],
        format: "rgba8unorm",
        usage: TEXTURE.TEXTURE_BINDING | TEXTURE.COPY_DST | TEXTURE.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: false }, [
        source.width,
        source.height,
      ]);
      return texture;
    };
    const drum = upload(drumAtlas(names, 2));
    const plateSource = plateMap(3);
    const plate = upload(plateSource);
    this.#plateTexel = [1 / plateSource.width, 1 / plateSource.height];
    this.#textures = [drum, plate];

    const module = device.createShaderModule({ code: REEL_WGSL });
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 2, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 3, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
      ],
    });
    this.#pipeline = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: {
        module,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: FLOATS * 4,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
              { shaderLocation: 2, offset: 24, format: "float32x2" },
              { shaderLocation: 3, offset: 32, format: "float32" },
            ],
          },
        ],
      },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: SAMPLES },
    });
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeV: "repeat" });
    this.#bindGroup = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: this.#uniforms } },
        { binding: 1, resource: drum.createView() },
        { binding: 2, resource: plate.createView() },
        { binding: 3, resource: sampler },
      ],
    });
  }

  /** A reel on `canvas` with the provider's device; rejects when WebGPU isn't there. */
  static async create(canvas: HTMLCanvasElement, gpu: GpuProvider, names: readonly string[]): Promise<GpuReel> {
    const device = await gpu.device();
    const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
    if (!context) throw new Error("Couldn’t create a WebGPU canvas context.");
    // A shader or pipeline the device rejects falls back to the 2D reel, rather than drawing nothing.
    device.pushErrorScope("validation");
    const reel = new GpuReel(canvas, device, context, gpu.canvasFormat(), names);
    const error = await device.popErrorScope();
    if (error) {
      reel.dispose();
      throw new Error(error.message);
    }
    return reel;
  }

  #depth: GPUTexture | null = null;

  /** Match the backing store to the CSS size at up to 2× pixel ratio. */
  #resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(REEL_W * dpr);
    const h = Math.round(REEL_H * dpr);
    if (this.#canvas.width === w && this.#canvas.height === h && this.#msaa && this.#depth) return;
    this.#canvas.width = w;
    this.#canvas.height = h;
    this.#msaa?.destroy();
    this.#depth?.destroy();
    this.#msaa = this.#device.createTexture({
      size: [w, h],
      sampleCount: SAMPLES,
      format: this.#format,
      usage: TEXTURE.RENDER_ATTACHMENT,
    });
    this.#depth = this.#device.createTexture({
      size: [w, h],
      sampleCount: SAMPLES,
      format: "depth24plus",
      usage: TEXTURE.RENDER_ATTACHMENT,
    });
  }

  /** Draw the reel at `angle` (degrees), lit from the lamp at `light` (azimuth). */
  draw(angle: number, light: number): void {
    this.#resize();
    if (!this.#msaa || !this.#depth) return;
    const [lx, ly, lz] = lampDirection(light);
    const brass = rgb(PALETTE.deco.brass);
    const lacquer = rgb(PALETTE.deco.lacquer);
    const data = new Float32Array([
      lx,
      ly,
      lz,
      angle,
      REEL_W,
      REEL_H,
      this.#plateTexel[0],
      this.#plateTexel[1],
      AXIS_Y,
      0,
      0,
      0,
      ...brass,
      1,
      ...lacquer,
      1,
    ]);
    this.#device.queue.writeBuffer(this.#uniforms, 0, data);
    const encoder = this.#device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.#msaa.createView(),
          resolveTarget: this.#context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "discard",
        },
      ],
      depthStencilAttachment: {
        view: this.#depth.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    pass.setPipeline(this.#pipeline);
    pass.setBindGroup(0, this.#bindGroup);
    pass.setVertexBuffer(0, this.#vertices);
    pass.draw(this.#count);
    pass.end();
    this.#device.queue.submit([encoder.finish()]);
  }

  dispose(): void {
    this.#vertices.destroy();
    this.#uniforms.destroy();
    for (const t of this.#textures) t.destroy();
    this.#msaa?.destroy();
    this.#depth?.destroy();
    this.#context.unconfigure();
  }
}
