/* Exemplos pneumáticos (Arquivo > Exemplos): abre cada um, simula a ação típica e confere o movimento do cilindro.
 * Uso: cd tests && node exemplos-pneumatica.js   (capturas em tests/saida/exemplosP/)
 */
const { chromium } = require('playwright-core');const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');
let falhas=0;
(async()=>{const b=await chromium.launch({channel:'chrome'});const pg=await b.newPage({viewport:{width:1400,height:900}});
const erros=[];pg.on('pageerror',e=>erros.push(e.message));pg.on('console',m=>{if(m.type()==='error')erros.push(m.text())});
await pg.goto(pathToFileURL(path.resolve(__dirname,'..','../PneumaticaWEB/index.html')).href);await pg.waitForSelector('.fw-tile');
const ids=await pg.evaluate(()=>FW.exemplos.lista('P').map(e=>e.id));
fs.mkdirSync(path.join(__dirname,'saida','exemplosP'),{recursive:true});
for(const id of ids){const r=await pg.evaluate((id)=>{FW.sim.parar();FW.exemplos.abrir(id);FW.editor.zoomFolha();FW.sim.iniciar();FW.sim.avancar(0.5);
const cs=FW.doc.atual.componentes;const by=(d)=>cs.find(c=>c.des===d);const cil=cs.filter(c=>/cilindro/.test(c.tipo));const pos=()=>cil.map(c=>FW.sim.estado[c.id].pos.toFixed(2)).join(',');
const out=['ini '+pos()];
const apertar=(d,trava,s)=>{const c=by(d);if(!c)return;FW.sim.pressionar(c.id,-1000,trava);FW.sim.avancar(s);out.push(d+(trava?'(trava)':'')+' '+pos());};
if(id==='pnSimples'){apertar('1V1',false,1);FW.sim.soltar();FW.sim.avancar(1);out.push('solta '+pos())}
if(id==='pnVelocidade'){apertar('1V1',false,2);FW.sim.soltar();FW.sim.avancar(2);out.push('solta '+pos())}
if(id==='pnIndireto'){apertar('1S1',false,0.3);FW.sim.soltar();FW.sim.avancar(1.5);out.push('solta '+pos());apertar('1S2',false,0.3);FW.sim.soltar();FW.sim.avancar(1.5);out.push('solta '+pos())}
if(id==='pnOu'){apertar('1S2',false,1);FW.sim.soltar();FW.sim.avancar(1);out.push('solta '+pos())}
if(id==='pnE'){apertar('1S1',false,1);FW.sim.soltar();apertar('1S1',true,0.1);apertar('1S2',false,1);}
if(id==='pnAutomatico'||id==='pnTemporizado'){const c=by('S1');FW.sim.pressionar(c.id,-1000,true);for(let i=0;i<10;i++){FW.sim.avancar(0.5);out.push((0.5*(i+1))+'s '+pos())}}
if(id==='pnEletro'){apertar('S1',false,1);FW.sim.soltar();FW.sim.avancar(1);out.push('solta '+pos())}
FW.sim.parar();return out.join(' | ')},id);
await pg.waitForTimeout(100);await pg.screenshot({path:path.join(__dirname,'saida','exemplosP',id+'.png'),clip:{x:300,y:130,width:1100,height:720}});
const esperado={pnSimples:/1V1 1.00 \| solta 0.00/,pnVelocidade:/1V1 1.00 \| solta 0.00/,pnIndireto:/1S1 1.00 \| solta 1.00 \| 1S2 0.00/,pnOu:/1S2 1.00 \| solta 0.00/,pnE:/1S1 0.00 .*1S2 1.00/,pnAutomatico:/0\.[0-9]+ \|.*0\.0[0-2]/,pnTemporizado:/1s 1.00 \| 1.5s 1.00 \| 2s 1.00/,pnEletro:/S1 1.00 \| solta 0.00/};
const ok=!esperado[id]||esperado[id].test(r);if(!ok)falhas++;console.log((ok?'ok    ':'FALHA ')+id.padEnd(14),r);}
if(erros.length)falhas++;console.log(erros.length?'ERROS '+erros.join(' | '):'sem erros');await b.close();console.log(falhas?falhas+' com problema.':'Tudo certo.');process.exit(falhas?1:0);})();
