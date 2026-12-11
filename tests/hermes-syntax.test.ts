// Hermes (React Native) has no `class` syntax, and Paseo compiles plugin client bundles for
// es2020, so a `class` in client or shared code breaks the mobile apps (getpaseo/paseo#5783).
// Server code runs in Node and may use classes. Idea from paseo-plugin-genui (Apache-2.0).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseSync, Visitor } from "vite";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const CLIENT_CODE = ["index.client.tsx", "client", "shared"];

function sourceFiles(entry: string): string[] {
  if (!statSync(entry).isDirectory()) return [entry];
  return readdirSync(entry).flatMap((name) => {
    const full = path.join(entry, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.[cm]?tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [full] : [];
  });
}

function classesIn(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const parsed = parseSync(file, source);
  if (parsed.errors.length > 0) return [`${path.relative(root, file)}: parse error ${parsed.errors[0]!.message}`];
  const found: string[] = [];
  const report = (node: { start: number }) => {
    const line = source.slice(0, node.start).split("\n").length;
    found.push(`${path.relative(root, file)}:${line}`);
  };
  new Visitor({ ClassDeclaration: report, ClassExpression: report }).visit(parsed.program);
  return found;
}

describe("Hermes compatibility", () => {
  it("keeps `class` out of client and shared code", () => {
    const files = CLIENT_CODE.flatMap((entry) => sourceFiles(path.join(root, entry)));
    expect(files.length).toBeGreaterThan(3);
    expect(files.flatMap(classesIn)).toEqual([]);
  });
});
