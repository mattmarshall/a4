/**
 * WebGPU renderer for the paper view: a deformable sheet (A4, A5, or A6)
 * textured with the page, lit by a directional light, with a planar shadow on the desk
 * and a soft contact shadow around the part of the sheet resting on it.
 * Browser-only.
 *
 * The paper is deformed on the CPU when the pose changes (deform.ts) and its
 * vertices uploaded; picking reads the same vertices. A new view only
 * rewrites the uniforms, and a new page only the texture.
 */

import { pixelRatio, PIXEL_RATIO_CAP } from "../../page/index.ts";
import { camera, ndcBounds, rayFromNdc, type Camera } from "./camera.ts";
import {
  A4,
  buildMesh,
  deformAttributes,
  FLAT,
  type Paper,
  type PaperMesh,
  type Pose,
  restingFootprint,
  VERTEX_FLOATS,
} from "./deform.ts";
import { raycast, type PaperHit } from "./pick.ts";
import { WebGpuUnavailableError, type GpuProvider } from "./gpu.ts";
import { PAPER_WGSL } from "./shader.ts";
import { lightDirection, packUniforms, UNIFORM_FLOATS } from "./uniforms.ts";

/** How much the shadow of lifted paper darkens the desk. */
const SHADOW = 0.22;
/** How much the contact shadow around paper resting on the desk darkens it, at the paper's edge. */
const CONTACT = 0.3;

/** Depth, and a stencil that lets each desk pixel be shadowed once. */
const DEPTH_STENCIL: GPUTextureFormat = "depth24plus-stencil8";

/** Shadows blend over the desk, premultiplied, and only where no shadow is yet. */
const SHADOW_TARGET_BLEND: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};
const SHADOW_ONCE: GPUStencilFaceState = { compare: "equal", passOp: "increment-clamp" };

export interface View {
  tilt: number;
  yaw: number;
  /** Light azimuth in degrees around the desk, and elevation above it. */
  lightAzimuth: number;
  lightElevation: number;
}

const SAMPLES = 4;

// WebGPU flag values from the spec (TypeScript's DOM lib types the interfaces
// but doesn't declare these namespaces).
const BUFFER = { COPY_DST: 0x0008, INDEX: 0x0010, VERTEX: 0x0020, UNIFORM: 0x0040 } as const;
const TEXTURE = { COPY_DST: 0x02, TEXTURE_BINDING: 0x04, RENDER_ATTACHMENT: 0x10 } as const;
const STAGE = { VERTEX: 0x1, FRAGMENT: 0x2 } as const;

export class PaperRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly #device: GPUDevice;
  readonly #context: GPUCanvasContext;
  readonly #format: GPUTextureFormat;
  readonly #mesh: PaperMesh;
  /** Each vertex's uv: fixed. */
  readonly #uvBuffer: GPUBuffer;
  /** Each vertex's deformed position, normal, and crease: rewritten when the pose changes. */
  readonly #shapeBuffer: GPUBuffer;
  readonly #indexBuffer: GPUBuffer;
  readonly #uniforms: GPUBuffer;
  readonly #sampler: GPUSampler;
  readonly #paperPipeline: GPURenderPipeline;
  readonly #shadowPipeline: GPURenderPipeline;
  readonly #contactPipeline: GPURenderPipeline;
  readonly #bindGroupLayout: GPUBindGroupLayout;
  #pageTexture: GPUTexture | null = null;
  #bindGroup: GPUBindGroup | null = null;
  #msaa: GPUTexture | null = null;
  #depth: GPUTexture | null = null;
  /** The vertices `#shapeBuffer` holds, for picking. */
  #shape: Float32Array;
  #view: View = { tilt: 0, yaw: 0, lightAzimuth: 225, lightElevation: 55 };
  /** The desk behind the paper, or null for a transparent canvas over the page's own desk. */
  #desk: [number, number, number] | null = [0.91, 0.9, 0.87];
  /** Where the sheet rests on the desk, for the contact shadow. */
  #footprint: [number, number, number, number] | null = null;
  #camera: Camera | null = null;
  #zoom: number | null = null;
  #pose: Pose = FLAT;
  /** The line focus's spotlight, or null. */
  #shade: { readonly amount: number; readonly top: number; readonly bottom: number } | null = null;
  #paper: Paper = A4;

  private constructor(
    canvas: HTMLCanvasElement,
    device: GPUDevice,
    context: GPUCanvasContext,
    format: GPUTextureFormat,
  ) {
    this.canvas = canvas;
    this.#device = device;
    this.#context = context;
    this.#format = format;
    this.#mesh = buildMesh();

    this.#uvBuffer = device.createBuffer({
      size: this.#mesh.uvs.byteLength,
      usage: BUFFER.VERTEX | BUFFER.COPY_DST,
    });
    device.queue.writeBuffer(this.#uvBuffer, 0, this.#mesh.uvs);
    this.#shape = deformAttributes(this.#mesh, FLAT, this.#paper);
    this.#footprint = restingFootprint(this.#shape);
    this.#shapeBuffer = device.createBuffer({
      size: this.#shape.byteLength,
      usage: BUFFER.VERTEX | BUFFER.COPY_DST,
    });
    device.queue.writeBuffer(this.#shapeBuffer, 0, this.#shape);
    this.#indexBuffer = device.createBuffer({
      size: this.#mesh.indices.byteLength,
      usage: BUFFER.INDEX | BUFFER.COPY_DST,
    });
    device.queue.writeBuffer(this.#indexBuffer, 0, this.#mesh.indices);
    this.#uniforms = device.createBuffer({ size: UNIFORM_FLOATS * 4, usage: BUFFER.UNIFORM | BUFFER.COPY_DST });
    this.#sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });

    const module = device.createShaderModule({ code: PAPER_WGSL });
    const vertex = (entryPoint: string): GPUVertexState => ({
      module,
      entryPoint,
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] },
        {
          arrayStride: VERTEX_FLOATS * 4,
          attributes: [
            { shaderLocation: 1, offset: 0, format: "float32x3" },
            { shaderLocation: 2, offset: 12, format: "float32x3" },
            { shaderLocation: 3, offset: 24, format: "float32" },
          ],
        },
      ],
    });
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 2, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
      ],
    });
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
    this.#paperPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: vertex("vsPaper"),
      fragment: { module, entryPoint: "fsPaper", targets: [{ format }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: DEPTH_STENCIL, depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: SAMPLES },
    });
    const shadowDepth: GPUDepthStencilState = {
      format: DEPTH_STENCIL,
      depthWriteEnabled: false,
      depthCompare: "always",
      stencilFront: SHADOW_ONCE,
      stencilBack: SHADOW_ONCE,
    };
    this.#shadowPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: vertex("vsShadow"),
      fragment: { module, entryPoint: "fsShadow", targets: [{ format, blend: SHADOW_TARGET_BLEND }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: shadowDepth,
      multisample: { count: SAMPLES },
    });
    this.#contactPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: { module, entryPoint: "vsContact", buffers: [] },
      fragment: { module, entryPoint: "fsContact", targets: [{ format, blend: SHADOW_TARGET_BLEND }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: shadowDepth,
      multisample: { count: SAMPLES },
    });
    this.#bindGroupLayout = layout;
  }

  static async create(canvas: HTMLCanvasElement, gpu: GpuProvider): Promise<PaperRenderer> {
    const device = await gpu.device();
    const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
    if (!context) throw new WebGpuUnavailableError("Couldn’t create a WebGPU canvas context.");
    const format = gpu.canvasFormat();
    // Premultiplied, so a transparent desk lets the page behind the canvas show through.
    context.configure({ device, format, alphaMode: "premultiplied" });
    // A pipeline the device rejects makes 3D unavailable, rather than drawing nothing.
    device.pushErrorScope("validation");
    const renderer = new PaperRenderer(canvas, device, context, format);
    const error = await device.popErrorScope();
    if (error) {
      renderer.destroy();
      throw new WebGpuUnavailableError(error.message);
    }
    gpu.onLost(device, renderer.#markLost);
    return renderer;
  }

  #markLost: () => void = () => {};
  readonly #lost = new Promise<void>((resolve) => {
    this.#markLost = resolve;
  });

  /** Settles when the GPU device behind this renderer is lost. */
  get lost(): Promise<unknown> {
    return this.#lost;
  }

  /** Upload a freshly painted page canvas as the paper texture. */
  setPage(source: HTMLCanvasElement | OffscreenCanvas): void {
    const { width, height } = source;
    if (!this.#pageTexture || this.#pageTexture.width !== width || this.#pageTexture.height !== height) {
      this.#pageTexture?.destroy();
      this.#pageTexture = this.#device.createTexture({
        size: [width, height],
        format: "rgba8unorm",
        usage: TEXTURE.TEXTURE_BINDING | TEXTURE.COPY_DST | TEXTURE.RENDER_ATTACHMENT,
      });
      this.#bindGroup = this.#device.createBindGroup({
        layout: this.#bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.#uniforms } },
          { binding: 1, resource: this.#pageTexture.createView() },
          { binding: 2, resource: this.#sampler },
        ],
      });
    }
    this.#device.queue.copyExternalImageToTexture({ source }, { texture: this.#pageTexture }, [width, height]);
  }

  /** Deform the paper to `pose` and upload its vertices. */
  setPose(pose: Pose): void {
    this.#pose = pose;
    this.#shape = deformAttributes(this.#mesh, pose, this.#paper);
    this.#footprint = restingFootprint(this.#shape);
    this.#device.queue.writeBuffer(this.#shapeBuffer, 0, this.#shape);
  }

  /** Change the sheet's size (A4, A5, or A6, in mm), keeping its pose. Returns whether it changed. */
  setPaper(paper: Paper): boolean {
    if (paper.w === this.#paper.w && paper.h === this.#paper.h) return false;
    this.#paper = { w: paper.w, h: paper.h };
    this.setPose(this.#pose);
    return true;
  }

  setView(view: View): void {
    this.#view = view;
  }

  /** CSS px per mm at the sheet, or null to fit. */
  setZoom(pxPerMm: number | null): void {
    this.#zoom = pxPerMm;
  }

  /** The desk's color, or null to clear to transparent over the page's own desk. */
  /**
   * Shade the page around a band of rows (the line focus's spotlight): `amount`
   * of the full shade, leaving `top` to `bottom` (mm down the paper) unshaded;
   * null shades nothing. Returns whether it changed, so the caller knows to
   * draw.
   */
  setShade(shade: { readonly amount: number; readonly top: number; readonly bottom: number } | null): boolean {
    const was = this.#shade;
    if (
      was === shade ||
      (was && shade && was.amount === shade.amount && was.top === shade.top && was.bottom === shade.bottom)
    ) {
      return false;
    }
    this.#shade = shade;
    return true;
  }

  setDeskColor(rgb: [number, number, number] | null): void {
    this.#desk = rgb;
  }

  /** Match the canvas backing store to its CSS size × devicePixelRatio. Returns whether it changed. */
  resize(): boolean {
    const dpr = pixelRatio(window.devicePixelRatio, PIXEL_RATIO_CAP.gpu);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width === w && this.canvas.height === h && this.#msaa) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    this.#msaa?.destroy();
    this.#depth?.destroy();
    this.#msaa = this.#device.createTexture({
      size: [w, h],
      format: this.#format,
      sampleCount: SAMPLES,
      usage: TEXTURE.RENDER_ATTACHMENT,
    });
    this.#depth = this.#device.createTexture({
      size: [w, h],
      format: DEPTH_STENCIL,
      sampleCount: SAMPLES,
      usage: TEXTURE.RENDER_ATTACHMENT,
    });
    return true;
  }

  /** The camera for the view, zoom, and a canvas of `aspect` and `cssHeight`. */
  #cameraFor(aspect: number, cssHeight: number): Camera {
    return camera({
      tilt: this.#view.tilt,
      yaw: this.#view.yaw,
      aspect,
      pxPerMm: this.#zoom,
      cssHeight,
      // Frame every sheet as an A4 sheet is framed, so a card looks like a card beside a page.
      paper: A4,
    });
  }

  render(): void {
    if (!this.#bindGroup || !this.#msaa || !this.#depth) return;
    this.#camera = this.#cameraFor(this.canvas.width / Math.max(1, this.canvas.height), this.canvas.clientHeight);
    const data = packUniforms({
      viewProj: this.#camera.viewProj,
      eye: this.#camera.eye,
      light: lightDirection(this.#view.lightAzimuth, this.#view.lightElevation),
      shadow: SHADOW,
      contact: CONTACT,
      paper: this.#paper,
      footprint: this.#footprint,
      shade: this.#shade,
    });
    this.#device.queue.writeBuffer(this.#uniforms, 0, data);

    const encoder = this.#device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.#msaa.createView(),
          resolveTarget: this.#context.getCurrentTexture().createView(),
          clearValue: this.#desk
            ? { r: this.#desk[0], g: this.#desk[1], b: this.#desk[2], a: 1 }
            : { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "discard",
        },
      ],
      depthStencilAttachment: {
        view: this.#depth.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
        stencilClearValue: 0,
        stencilLoadOp: "clear",
        stencilStoreOp: "discard",
      },
    });
    pass.setStencilReference(0);
    pass.setBindGroup(0, this.#bindGroup);
    pass.setVertexBuffer(0, this.#uvBuffer);
    pass.setVertexBuffer(1, this.#shapeBuffer);
    pass.setIndexBuffer(this.#indexBuffer, "uint32");
    pass.setPipeline(this.#shadowPipeline);
    pass.drawIndexed(this.#mesh.indices.length);
    pass.setPipeline(this.#contactPipeline);
    pass.draw(6);
    pass.setPipeline(this.#paperPipeline);
    pass.drawIndexed(this.#mesh.indices.length);
    pass.end();
    this.#device.queue.submit([encoder.finish()]);
  }

  /**
   * The posed paper's box in client coordinates, or null before the first
   * frame. The camera is built for the canvas's size now, so the box is right
   * even before the next frame after a resize.
   */
  clientBox(): { left: number; top: number; width: number; height: number } | null {
    if (!this.#camera) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const box = ndcBounds(
      this.#cameraFor(rect.width / rect.height, this.canvas.clientHeight),
      this.#shape,
      VERTEX_FLOATS,
    );
    if (!box) return null;
    const left = rect.left + ((box.left + 1) / 2) * rect.width;
    const top = rect.top + ((1 - box.top) / 2) * rect.height;
    return {
      left,
      top,
      width: ((box.right - box.left) / 2) * rect.width,
      height: ((box.top - box.bottom) / 2) * rect.height,
    };
  }

  /** Paper point (mm) under a client-space pointer, or null (desk, back side). */
  pick(clientX: number, clientY: number): PaperHit | null {
    if (!this.#camera) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const { origin, dir } = rayFromNdc(this.#camera, ndcX, ndcY);
    return raycast(this.#mesh, this.#shape, origin, dir, this.#paper, VERTEX_FLOATS);
  }

  destroy(): void {
    this.#pageTexture?.destroy();
    this.#msaa?.destroy();
    this.#depth?.destroy();
    this.#uvBuffer.destroy();
    this.#shapeBuffer.destroy();
    this.#indexBuffer.destroy();
    this.#uniforms.destroy();
    this.#context.unconfigure();
    // The device belongs to the GPU provider (shared across sheets); it is not destroyed here.
  }
}
