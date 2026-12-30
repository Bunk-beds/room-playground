import { createServer } from "node:http";
import { MAX_REQUEST_BODY_BYTES } from "@/types/room";
import { handleAnalyze } from "./analyze";

const rawPort = Number(process.env.PORT?.trim());
const port = Number.isFinite(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3001;

const server = createServer((req, res) => {
  const send = (status: number, json: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify(json));
  };
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }
  if (req.url !== "/api/analyze") {
    console.log(`${req.method} ${req.url} 404`);
    send(404, { error: "not found" });
    return;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  req.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_REQUEST_BODY_BYTES) {
      console.log(`${req.method} ${req.url} 400`);
      send(400, { error: "request body too large" });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on("end", async () => {
    const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || req.socket.remoteAddress;
    const { status, json } = await handleAnalyze({ method: req.method ?? "", bodyText: Buffer.concat(chunks).toString("utf8"), ip });
    console.log(`${req.method} ${req.url} ${status}`);
    send(status, json);
  });
});

server.listen(port, () => console.log(`api listening on ${port}`));
