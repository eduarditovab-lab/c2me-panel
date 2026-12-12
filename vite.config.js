import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { handleFlujo, handleIa, handleLanding } from "./server/ia.mjs";

function iaLocal() {
  const attach = (server) => {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url || "").split("?")[0];
      const handler =
        path === "/api/ia" ? handleIa : path === "/api/landing" ? handleLanding : path === "/api/flujo" ? handleFlujo : null;
      if (!handler || req.method !== "POST") return next();
      try {
        await handler(req, res);
      } catch {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "No se pudo responder." }));
      }
    });
  };

  return {
    name: "ia-local",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig({
  plugins: [react(), iaLocal()],
  server: {
    port: 5173,
    host: true,
  },
});
