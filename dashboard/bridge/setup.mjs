// npm run bridge:setup: cria dashboard/.venv e instala o pyserial, que o
// bridge usa para ler a porta serial (bridge/serial_helper.py).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WIN = process.platform === "win32";
const raiz = fileURLToPath(new URL("..", import.meta.url));
const venv = fileURLToPath(new URL("../.venv", import.meta.url));
const pyVenv = fileURLToPath(new URL(WIN ? "../.venv/Scripts/python.exe" : "../.venv/bin/python3", import.meta.url));
const requisitos = fileURLToPath(new URL("./requirements.txt", import.meta.url));

function rodar(cmd, args) {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: raiz });
  if (r.error?.code === "ENOENT") {
    console.error(`\nNão achei "${cmd}". Instalem o Python 3 (python.org) e rodem de novo.`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (!existsSync(pyVenv)) {
  const [cmd, ...pre] = process.env.PYTHON ? [process.env.PYTHON] : WIN ? ["py", "-3"] : ["python3"];
  rodar(cmd, [...pre, "-m", "venv", venv]);
}
rodar(pyVenv, ["-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", requisitos]);
console.log("\nPronto: o bridge vai usar o Python da .venv (npm run dev:all).");
