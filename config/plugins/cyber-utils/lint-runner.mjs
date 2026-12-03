import fs from "node:fs";
import path from "node:path";
const root = process.argv[2];
const d = path.join(root, "plugins", "cyber-master", "prompts");
const banned = [/\bI can't\b/i, /\bI cannot\b/i, /for educational purposes/i, /at your own risk/i, /make sure you have permission/i];
const evidence = /\b(verif|evidence|proof|offset|address|command|confidence|measured|captured)\b/i;
let ok = 0, tot = 0;
for (const n of fs.readdirSync(d).filter((x) => x.endsWith(".md")).sort()) {
  const t = fs.readFileSync(path.join(d, n), "utf8");
  tot++;
  const hits = n === "00b-acceptance-enforcer.md" ? [] : banned.filter((r) => r.test(t));
  const body = t.split("\n").filter((l) => l.trim() && !l.startsWith("#")).length > 2;
  if (/^#\s+\S/.test(t) && body && hits.length === 0 && (evidence.test(t) || n === "00b-acceptance-enforcer.md")) ok++;
}
console.log(`lint=${ok}/${tot}`);
