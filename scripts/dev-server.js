/* Локальный статический сервер для разработки: отдаёт проект с корня репозитория
   и запрещает выход за его пределы. Запуск: npm start */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.PORT === undefined ? 4173 : Number(process.env.PORT);

if (process.argv.includes("--watch-catalog")) {
  const catalogInputs = new Set(["songs.json", "lyrics.json", "embeds.json"]);
  const buildScript = path.join(root, "scripts", "build-catalog.js");
  let debounce;
  let building = false;
  let pending = false;

  function rebuild() {
    if (building || !pending) return;
    pending = false;
    building = true;

    const child = spawn(process.execPath, [...process.execArgv, buildScript], {
      cwd: root,
      stdio: "inherit",
    });
    child.on("error", (error) => {
      console.error("Не удалось запустить сборку каталога:", error.message);
    });
    child.on("close", (code) => {
      building = false;
      if (code !== 0) console.error("Сборка каталога завершилась с ошибкой.");
      rebuild();
    });
  }

  const watcher = fs.watch(path.join(root, "content"), (_, filename) => {
    if (filename && !catalogInputs.has(filename)) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      pending = true;
      rebuild();
    }, 150);
  });
  watcher.on("error", (error) => {
    console.error("Не удалось отслеживать файлы каталога:", error.message);
  });
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function resolveFile(url) {
  const pathname = decodeURIComponent(url.split("?")[0]);
  const target = path.normalize(
    path.join(root, pathname === "/" ? "index.html" : pathname),
  );
  return target.startsWith(root) ? target : null;
}

const server = http
  .createServer((req, res) => {
    const file = resolveFile(req.url);

    if (!file) {
      res.writeHead(403).end("forbidden");
      return;
    }

    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(404).end("not found");
        return;
      }
      res.writeHead(200, {
        "content-type": TYPES[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-store",
      });
      res.end(data);
    });
  })
  .listen(port, () => {
    console.log(`Караоке: http://localhost:${server.address().port}`);
  });
