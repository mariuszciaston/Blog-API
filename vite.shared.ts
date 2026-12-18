import type { UserConfig } from "vite";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import dotenv from "dotenv";
import { defineConfig, loadEnv } from "vite";

function apiProxy(port: number) {
  return {
    "/api": {
      changeOrigin: true,
      target: `http://localhost:${port}`,
    },
  };
}

function readPort(env: NodeJS.ProcessEnv, name: string) {
  const port = Number(env[name]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535`);
  }
  return port;
}

export function frontend(app: "CLIENT" | "DASHBOARD") {
  return defineConfig(({ command, isPreview, mode }) => {
    const config: UserConfig = {
      envDir: "../",
      plugins: [
        react({
          babel: {
            plugins: [["babel-plugin-react-compiler"]],
          },
        }),
        tailwindcss(),
      ],
    };

    if (command === "build") return config;

    const client = loadEnv(mode, "../", "VITE_");
    const server = { ...process.env };
    dotenv.config({ path: "../server/.env", processEnv: server, quiet: true });

    if (isPreview) {
      config.preview = {
        allowedHosts: true,
        host: "0.0.0.0",
        port: readPort(client, `VITE_${app}_PROD_PORT`),
        proxy: apiProxy(readPort(server, "SERVER_PROD_PORT")),
        strictPort: true,
      };
    } else {
      config.server = {
        port: readPort(client, `VITE_${app}_DEV_PORT`),
        proxy: apiProxy(readPort(server, "SERVER_DEV_PORT")),
        strictPort: true,
      };
    }

    return config;
  });
}
