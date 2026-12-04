import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const filePath = input?.tool_input?.file_path;

if (!filePath || !/\.(ts|tsx)$/.test(filePath)) {
  process.exit(0);
}

const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const relative = path.relative(projectDir, path.resolve(filePath));
const packageName = relative.split(path.sep)[0];

if (packageName !== "backend" && packageName !== "frontend") {
  process.exit(0);
}

const packageDir = path.join(projectDir, packageName);
const eslintBin = path.join(packageDir, "node_modules", "eslint", "bin", "eslint.js");

if (!existsSync(eslintBin)) {
  // Odvisnosti niso nameščene, hooka ne izvajamo.
  process.exit(0);
}

const result = spawnSync(
  process.execPath,
  [eslintBin, "--fix", path.relative(packageDir, path.resolve(filePath))],
  { cwd: packageDir, encoding: "utf8" }
);

if (result.status !== 0) {
  process.stderr.write(
    `ESLint je našel napake v ${relative}:\n${result.stdout}${result.stderr}`
  );
  process.exit(2);
}

process.exit(0);
