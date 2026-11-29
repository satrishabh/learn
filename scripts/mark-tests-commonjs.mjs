#!/usr/bin/env node
// tsc emits the learning-test helpers as CommonJS into .cache/learning-tests. The repo root's package.json says
// "type": "module", so mark that folder as CommonJS or Node would load the helpers as ES modules.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", ".cache", "learning-tests");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "package.json"), '{ "type": "commonjs" }\n');
