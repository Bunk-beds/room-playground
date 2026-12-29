import * as THREE from "three";
import type { Design } from "@/types/room";
import { clamp } from "@/engine/geometry";

// Procedural CanvasTexture factories for plan.design patterns. Pure: they only
// draw on a canvas and wrap it; testable headless by stubbing getContext("2d").

const SIZE = 256;

/** Lighten/darken a #rrggbb color by delta per channel (clamped). */
function shade(hex: string, delta: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + delta, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + delta, 0, 255);
  const b = clamp((n & 0xff) + delta, 0, 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function drawWall(ctx: CanvasRenderingContext2D, pattern: Design["wallPattern"], color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (pattern === "plain") return;
  const line = shade(color, -18);
  if (pattern === "stripe") {
    ctx.fillStyle = line;
    for (let x = 32; x < SIZE; x += 64) ctx.fillRect(x, 0, 5, SIZE);
  } else if (pattern === "dot") {
    ctx.fillStyle = line;
    for (const [x, y] of [
      [64, 64],
      [192, 64],
      [64, 192],
      [192, 192],
    ] as [number, number][]) {
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // panel: recessed rectangle outline (dark outer edge, light inner bevel)
    ctx.strokeStyle = line;
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, SIZE - 48, SIZE - 48);
    ctx.strokeStyle = shade(color, 14);
    ctx.strokeRect(36, 36, SIZE - 72, SIZE - 72);
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, pattern: Design["floorPattern"], color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (pattern === "plain") return;
  if (pattern === "wood") {
    // Plank bands (floor UV spans the whole room, so keep planks coarse and
    // high-contrast so grain reads at gameplay distance), bold wavy grain,
    // dark seams + staggered butt joints.
    const PLANK = SIZE / 4;
    for (let p = 0; p < 4; p++) {
      ctx.fillStyle = shade(color, p % 2 === 0 ? -28 : 14);
      ctx.fillRect(0, p * PLANK, SIZE, PLANK);
    }
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = shade(color, i % 2 === 0 ? -62 : -38);
      const y = Math.floor(i / 6) * PLANK + 8 + (i % 6) * 9 + ((i * 7) % 3) - 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(SIZE / 2, y + ((i % 3) - 1) * 3);
      ctx.lineTo(SIZE, y + (((i + 1) % 3) - 1) * 3);
      ctx.stroke();
    }
    ctx.strokeStyle = shade(color, -78);
    ctx.lineWidth = 5;
    for (let y = 0; y <= SIZE; y += PLANK) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(SIZE, y);
      ctx.stroke();
    }
    for (let p = 0; p < 4; p++) {
      const x = ((p * 97 + 53) % (SIZE - 20)) + 10;
      ctx.beginPath();
      ctx.moveTo(x, p * PLANK);
      ctx.lineTo(x, (p + 1) * PLANK);
      ctx.stroke();
    }
  } else if (pattern === "tile") {
    ctx.strokeStyle = shade(color, -30);
    ctx.lineWidth = 3;
    for (const p of [0, SIZE / 2, SIZE - 1]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(SIZE, p);
      ctx.stroke();
    }
  } else {
    // concrete: fine noise specks (deterministic LCG so tests are stable)
    let s = 42;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = shade(color, rand() > 0.5 ? 12 : -12);
      ctx.fillRect(Math.floor(rand() * SIZE), Math.floor(rand() * SIZE), 2, 2);
    }
  }
}

function textureFrom(draw: (ctx: CanvasRenderingContext2D, color: string) => void, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  draw(canvas.getContext("2d")!, color);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function wallTexture(pattern: Design["wallPattern"], color: string): THREE.CanvasTexture {
  return textureFrom((ctx, c) => drawWall(ctx, pattern, c), color);
}

export function floorTexture(pattern: Design["floorPattern"], color: string): THREE.CanvasTexture {
  return textureFrom((ctx, c) => drawFloor(ctx, pattern, c), color);
}