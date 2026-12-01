import { cpSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
mkdirSync("src/vendor", { recursive: true });
cpSync(
  "node_modules/astronomy-engine/astronomy.browser.min.js",
  "src/vendor/astronomy.browser.min.js",
);
cpSync("src", "dist", { recursive: true });
const vendor = readFileSync("src/vendor/astronomy.browser.min.js", "utf8");
writeFileSync(
  "dist/vendor/LICENSE.txt",
  vendor.slice(0, vendor.indexOf("*/") + 2) + "\n",
);
