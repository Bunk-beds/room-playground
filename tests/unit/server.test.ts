// @vitest-environment node
// Exercises the REAL dev server (api/server.ts) as a child process on an
// ephemeral port. server.ts listens on import with no exported start/stop,
// so we spawn `tsx api/server.ts` with PORT set and kill it in afterAll.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

let child: ChildProcess | undefined;
let baseUrl = "";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url: string, attempts = 50): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 405) return; // server is answering
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`api server did not become ready at ${url}`);
}

function minimalValidAnalyzeRequest() {
  const wall = (wallId: string, x1: number, y1: number, x2: number, y2: number) => ({
    wallId,
    startMm: { x: x1, y: y1 },
    endMm: { x: x2, y: y2 },
  });
  return {
    plan: {
      schemaVersion: 1,
      unitsDisplay: "cm",
      walls: [
        wall("w1", 0, 0, 4000, 0),
        wall("w2", 4000, 0, 4000, 4000),
        wall("w3", 4000, 4000, 0, 4000),
        wall("w4", 0, 4000, 0, 0),
      ],
      architecturalElements: [],
      furniture: [],
      context: { occupants: 1, roomType: "bedroom", style: "minimal", notes: "" },
    },
    deterministic: {
      engineVersion: "test/1.0",
      ergonomics: 20,
      formSchool: 15,
      findings: [],
    },
  };
}

beforeAll(async () => {
  const port = await freePort();
  child = spawn("npx", ["tsx", "api/server.ts"], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stderr: string[] = [];
  child.stderr?.on("data", (d: Buffer) => stderr.push(d.toString()));
  baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(`${baseUrl}/api/analyze`);
  } catch (err) {
    throw new Error(`${(err as Error).message}\nserver stderr:\n${stderr.join("")}`, { cause: err });
  }
});

afterAll(() => {
  child?.kill();
});

describe("api/server.ts routing", () => {
  it("GET /api/analyze returns 405", async () => {
    const res = await fetch(`${baseUrl}/api/analyze`);
    expect(res.status).toBe(405);
    expect(await res.json()).toEqual({ error: "method not allowed" });
  });

  it("POST /api/analyze with invalid JSON returns 400", async () => {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid JSON" });
  });

  it("unknown path returns 404", async () => {
    const res = await fetch(`${baseUrl}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
  });

  it("valid AnalyzeRequest returns 200 with FengShuiReport shape", async () => {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(minimalValidAnalyzeRequest()),
    });
    expect(res.status).toBe(200);
    const report = (await res.json()) as Record<string, unknown>;
    expect(report.engineVersion).toBe("analyze-api/1.0");
    expect(typeof report.totalScore).toBe("number");
    expect(Array.isArray(report.findings)).toBe(true);
    expect(typeof report.degraded).toBe("boolean");
  });
});