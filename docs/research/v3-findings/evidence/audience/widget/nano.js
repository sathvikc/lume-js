import { atom } from 'nanostores';
const r=document.querySelector('#w');r.innerHTML='<label>Name <input></label><p>Hi <b></b></p><button>Send</button><p></p>';const q=s=>r.querySelector(s),name=atom(''),sent=atom(false);
name.subscribe(v=>q('b').textContent=v);sent.subscribe(v=>{q('button').disabled=v;r.lastElementChild.textContent=v?'Thanks '+name.get():''});q('input').addEventListener('input',e=>name.set(e.target.value));q('button').addEventListener('click',()=>sent.set(true));
