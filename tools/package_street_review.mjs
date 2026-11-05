import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
const out=resolve('outputs/street-poster-site-review');
let html=readFileSync(resolve('artifacts/street-poster-audit/index.html'),'utf8');
const mime={'.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.otf':'font/otf'};
const resources=new Map();
function embed(url){
  if(!resources.has(url))resources.set(url,`data:${mime[extname(url)]};base64,${readFileSync(resolve('public',url.slice(1))).toString('base64')}`);
  return resources.get(url);
}
html=html.replace(/src="(\/(?:campaign|fonts)\/[^"\s]+)"/g,(_,url)=>`src="${embed(url)}"`)
  .replace(/url\(['"]?(\/(?:campaign|fonts)\/[^)'"\s]+)['"]?\)/g,(_,url)=>`url("${embed(url)}")`)
  .replace('<title>Street Poster · Actual screen audit</title>','<title>MMA MAC · Street Poster · Site review</title>');
if(/(?:src=["']\/(?:campaign|fonts)\/|url\(["']?\/(?:campaign|fonts)\/)/.test(html))throw new Error('Unbundled review resources');
if(/<form\b|fixture-only-not-a-token/.test(html))throw new Error('Review must remain inert');
mkdirSync(out,{recursive:true});
const file=resolve(out,'MMA-MAC-Street-Poster-Site-Review.html');writeFileSync(file,html);
console.log(JSON.stringify({file,bytes:Buffer.byteLength(html),embeddedResources:resources.size}));
