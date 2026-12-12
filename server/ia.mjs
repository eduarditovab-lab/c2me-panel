import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { atender } from "../supabase/functions/_shared/logica.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function readEnv() {
  const text = readFileSync(join(ROOT, ".env"), "utf8");
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index), line.slice(index + 1)];
      })
  );
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 80_000) {
        reject(new Error("grande"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

async function responder(req, res, accion) {
  let env;
  try {
    env = readEnv();
  } catch {
    send(res, 500, { error: "Falta el archivo de configuración." });
    return;
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  let body = {};
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    send(res, 400, { error: "No entendí el pedido." });
    return;
  }
  const resultado = await atender(accion, body, env, token);
  send(res, resultado.status, resultado.payload);
}

export function handleIa(req, res) {
  return responder(req, res, "chat");
}

export function handleLanding(req, res) {
  return responder(req, res, "landing");
}

export function handleFlujo(req, res) {
  return responder(req, res, "flujo");
}
