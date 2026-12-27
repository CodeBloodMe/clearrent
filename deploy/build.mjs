import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, renameSync } from "node:fs";
import { build } from "../node_modules/site-build/node_modules/esbuild/lib/main.js";

const id = process.argv[2];
if (!["hub","tenantlaw","hazards","livability"].includes(id)) throw Error("Unknown desk");
const root = ".hosting/" + id;
const src = "clearrent-" + id;
const read = path => readFileSync(path,"utf8");
const manifest = JSON.parse(read(root + "/.openai/hosting.json"));
delete manifest.static;
const assets = {};
for (const name of readdirSync(src,{recursive:true})) {
  const path = name.replaceAll("\\","/");
  if (/\.(html|css|js|mjs|json|hocon|txt|md)$/.test(path)) assets["/"+path] = read(src+"/"+path);
}
// The Worker only serves public application assets and a narrow, read-only API.
// A lease is never submitted to an HTTP endpoint, including in the live test.
const bundle = await build({
  entryPoints: ["deploy/worker.js"], platform: "browser", format:"esm", bundle:true,
  define:{ DESK: JSON.stringify(id) }, write:false, minify:true
});
const output = "const assets="+JSON.stringify(assets)+";\n"+bundle.outputFiles[0].text;
if (existsSync(root+"/dist/index.html") && !existsSync(root+"-static")) {
  renameSync(root+"/dist", ".hosting/"+id+"-static");
}
mkdirSync(root+"/dist/server",{recursive:true});
mkdirSync(root+"/dist/.openai",{recursive:true});
for(const folder of ["","/dist"]) writeFileSync(root+folder+"/.openai/hosting.json", JSON.stringify(manifest,null,2)+"\n");
writeFileSync(root+"/dist/server/index.js",output);
console.log(id, Object.keys(assets).length, output.length);
