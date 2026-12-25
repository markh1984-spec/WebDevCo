# Stem splitter worker

`worker.js` is the source of the minified `#splitSrc` block in `../index.html`.
To rebuild it, run this in a scratch folder with `worker.js` copied in, then
paste `out.js` into the block:

```bash
npm i @audio/neural-separate@0.7.1 onnxruntime-web@1.31.1 esbuild
npx esbuild worker.js --bundle --minify --format=iife --charset=ascii --platform=browser --outfile=out.js '--define:import.meta.url="https://localhost/w.js"' '--external:node:*' --external:onnxruntime-web/webgpu --external:onnxruntime-web/webgl --external:onnxruntime-node
```

It must be a classic (iife) worker: Chrome refuses module workers when the page
is opened as a local file. The runtime version must match the `.wasm` URL in
`index.html`.

Licences: @audio/neural-separate (MIT, with ports of MIT-licensed code by Meta,
Inria, ZFTurbo and others), ONNX Runtime Web (MIT, Microsoft), SCNet model and
weights (MIT, starrytong), int8 export by audiojs.
