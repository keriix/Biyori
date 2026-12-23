// Run manually with a downloaded AniBridge mappings.min.json (schema 3).
import {readFileSync, writeFileSync} from "node:fs";
const input = JSON.parse(readFileSync(process.argv[2],"utf8"));
if(!input.$meta.schema_version.startsWith("3.")) throw Error("Check AniBridge schema");
const index = {};
for (const [key, entries] of Object.entries(input)) {
 const series = /^tvdb_show:(\d+):s(\d+)$/.exec(key);
 if (!series) continue;
 for (const [id,ranges] of Object.entries(entries)) {
  if (!id.startsWith("anilist:")) continue;
  for (const [source,target] of Object.entries(ranges)) {
   const pattern = /^(\d+)(?:-(\d*))?$/;
   const a = pattern.exec(source), b = pattern.exec(target);
   if (!a || !b) continue;
   const end = Number(a[2] ?? a[1]) || 9999;
   if (end!==9999 && end-a[1] !== (Number(b[2] ?? b[1]) || 9999)-b[1]) continue;
   ((index[series[1]] ??= {})[series[2]] ??= []).push([+a[1],end,+id.slice(8),+b[1]]);
  }
 }
}
if (!Object.keys(index).length) throw Error("Empty mappings");
writeFileSync(new URL("../apps/biyori/resources/bridge/map.json",import.meta.url),JSON.stringify(index));
