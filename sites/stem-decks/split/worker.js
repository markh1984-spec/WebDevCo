import separate from '@audio/neural-separate';
import * as ort from 'onnxruntime-web/wasm';
let session;
onmessage=async({data:m})=>{try{
  if(m.wasm){ort.env.wasm.wasmBinary=m.wasm;ort.env.wasm.numThreads=1;const s=await ort.InferenceSession.create(new Uint8Array(m.model),{executionProviders:['wasm']});
    session={inputs:[{name:s.inputNames[0],dims:[1,4,2049,476]}],outputs:s.outputNames.map(name=>({name})),free(){},async run(f){const g={};for(const k in f)g[k]=new ort.Tensor(f[k].type,f[k].data,f[k].dims);const r=await s.run(g),o={};for(const k in r)o[k]={data:r[k].data,dims:[...r[k].dims],type:r[k].type};return o}};
    postMessage({ready:true});return}
  const{stems}=await separate([m.L,m.R],{sampleRate:44100,model:'scnet',step:1,standardize:false,session:()=>session});
  const out=['drums','bass','other','vocals'].map(k=>stems[k]);postMessage({id:m.id,out},out.flat().map(x=>x.buffer));
}catch(e){postMessage({id:m.id,error:String(e&&e.stack||e)})}};
