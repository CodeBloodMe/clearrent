# Publishing the four ClearRent sites

Each origin is an independent Worker. The build reads the public browser files from one clearrent-* directory and bundles the shared Worker entry point. The browser uses framed actions. The HTTPS demo runs against built-in examples only.

For each of hub, tenantlaw, hazards and livability, use a dedicated Sites checkout under .hosting with that site's .openai/hosting.json. Preserve its project_id. Run the build from the workspace root before packaging that checkout with the Sites source helper.

~~~powershell
npm install --prefix ./node_modules/site-build --ignore-scripts esbuild@0.25.12
node deploy/build.mjs tenantlaw
node deploy/build.mjs hazards
node deploy/build.mjs livability
node deploy/build.mjs hub
~~~

The build emits dist/server/index.js and dist/.openai/hosting.json. Keep credentials, private data and model files outside the public directories. When changing domains, update the manifest allowlist, both network definitions, lib/peers.js and the live checks. Sync the hub's rules.json with StatuteBook after any rules update. It lets local Q&A load without contacting a partner before consent.

Run node tests/public-sites.mjs after publication. Check the live example in a browser and review each payload before allowing the three desks. Stage 1 conformance is a separate check.
