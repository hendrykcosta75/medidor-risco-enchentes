// npm run backend:setup: cria dashboard/.venv e instala backend/requirements.txt.
// Usa o uv se ele existir (mais rápido) e o venv + pip do Python se não.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WIN = process.platform === "win32";
const raiz = fileURLToPath(new URL("..", import.meta.url));
const pyVenv = fileURLToPath(new URL(WIN ? "../.venv/Scripts/python.exe" : "../.venv/bin/python3", import.meta.url));
const requisitos = "backend/requirements.txt";

function rodar(cmd, args, { opcional = false } = {}) {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: raiz });
  if (r.error?.code === "ENOENT") {
    if (opcional) return false;
    console.error(`\nNão achei "${cmd}". Instalem o Python 3 (python.org) e rodem de novo.`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
  return true;
}

const temUv = spawnSync("uv", ["--version"], { stdio: "ignore" }).status === 0;
if (temUv) {
  if (!existsSync(pyVenv)) rodar("uv", ["venv", ".venv"]);
  rodar("uv", ["pip", "install", "--python", pyVenv, "-r", requisitos]);
} else {
  if (!existsSync(pyVenv)) {
    const [cmd, ...pre] = process.env.PYTHON ? [process.env.PYTHON] : WIN ? ["py", "-3"] : ["python3"];
    rodar(cmd, [...pre, "-m", "venv", ".venv"]);
  }
  rodar(pyVenv, ["-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", requisitos]);
}
console.log("\nPronto. Agora: npm run dev:all (com o Arduino) ou npm run dev:mock (sem).");
