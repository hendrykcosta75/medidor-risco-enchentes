// npm run test:backend: roda o pytest do backend com o Python da .venv.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const WIN = process.platform === "win32";
const raiz = fileURLToPath(new URL("..", import.meta.url));
const py = fileURLToPath(new URL(WIN ? "../.venv/Scripts/python.exe" : "../.venv/bin/python3", import.meta.url));
const r = spawnSync(py, ["-m", "pytest", "-q", "backend/tests", ...process.argv.slice(2)], { cwd: raiz, stdio: "inherit" });
if (r.error) console.error("Rodem antes: npm run backend:setup");
process.exit(r.status ?? 1);
