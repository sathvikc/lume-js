import { createGraph } from '../graph/graph-mock.mjs';
const errs=[],g=createGraph({onError:e=>errs.push(e.message)}),s=g.cell(1),d=g.computed(()=>s.value*2),seen=[];
g.effect(()=>seen.push(d.value));d.dispose();s.value=2;await new Promise(r=>setTimeout(r,0));console.log(seen,errs,g.stats());
