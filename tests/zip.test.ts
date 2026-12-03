import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, zip } from "../src/core/zip";

const text = (s: string) => new TextEncoder().encode(s);

test("crc32 matches the standard check value", () => {
  expect(crc32(text("123456789"))).toBe(0xcbf43926);
  expect(crc32(new Uint8Array())).toBe(0);
});

test("the archive lists and extracts with unzip", () => {
  const archive = zip([
    { name: "statistics.csv", data: text("Sample,Count\na.fcs,10\n") },
    { name: "a.fcs/Lymphocytes – CD3+.png", data: new Uint8Array([137, 80, 78, 71]) },
  ]);
  const file = join(mkdtempSync(join(tmpdir(), "zip-")), "t.zip");
  writeFileSync(file, archive);
  const run = Bun.spawnSync(["unzip", "-p", file, "statistics.csv"]);
  expect(run.exitCode).toBe(0);
  expect(run.stdout.toString()).toBe("Sample,Count\na.fcs,10\n");
  const list = Bun.spawnSync(["unzip", "-Z1", file]).stdout.toString();
  expect(list).toMatch(/^a\.fcs\/Lymphocytes .+ CD3\+\.png$/m); // some unzip builds print non-ASCII as "?"
  expect(Buffer.from(archive).includes(Buffer.from("Lymphocytes – CD3+"))).toBe(true); // stored as UTF-8
  expect(Bun.spawnSync(["unzip", "-tq", file]).exitCode).toBe(0);
});
