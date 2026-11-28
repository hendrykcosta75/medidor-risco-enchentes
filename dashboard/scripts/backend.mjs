// Sobe o backend Python (python -m backend) com o Python da .venv. Os
// argumentos passam direto: `node scripts/backend.mjs --mock`. Sem a .venv,
// tenta python3 (py -3 no Windows); PYTHON=... força outro.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WIN = process.platform === "win32";
const raiz = fileURLToPath(new URL("..", import.meta.url));
const venv = fileURLToPath(new URL(WIN ? "../.venv/Scripts/python.exe" : "../.venv/bin/python3", import.meta.url));
const [cmd, ...pre] = process.env.PYTHON ? [process.env.PYTHON] : existsSync(venv) ? [venv] : WIN ? ["py", "-3"] : ["python3"];

const filho = spawn(cmd, [...pre, "-m", "backend", ...process.argv.slice(2)], { cwd: raiz, stdio: "inherit" });
filho.on("error", (e) => {
  console.error(e.code === "ENOENT" ? `[backend] não achei o Python (${cmd}). Instalem o Python 3 e rodem: npm run backend:setup` : `[backend] ${e.message}`);
  process.exit(1);
});
filho.on("exit", (codigo, sinal) => {
  if (codigo === 1 && !existsSync(venv)) console.error("[backend] faltam as dependências do Python? Rodem: npm run backend:setup");
  process.exit(codigo ?? (sinal ? 0 : 1));
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => filho.kill(s));
