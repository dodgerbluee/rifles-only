import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// three passes vColor as a vec4. Used whole where a vec3 is expected, the
// shader does not compile and everything painted with it disappears.
const src = join(dirname(fileURLToPath(import.meta.url)), "../src");
const whole = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".ts"))
  .flatMap((file) =>
    readFileSync(join(src, file), "utf8")
      .split("\n")
      .flatMap((line, i) => (/\bvColor\b(?!\.(rgb|a)\b)/.test(line) ? [`${file}:${i + 1}`] : [])),
  );
assert.deepEqual(whole, [], "write vColor.rgb or vColor.a");
console.log("Shaders read vColor by its parts.");
