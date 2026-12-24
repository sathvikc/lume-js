import {signal,effect} from '@preact/signals-core';
const r=document.querySelector('#w');r.innerHTML='<label>Name <input></label><p>Hi <b></b></p><button>Send</button><p></p>';const q=s=>r.querySelector(s),name=signal(''),sent=signal(false);
effect(()=>{q('b').textContent=name.value});effect(()=>{q('button').disabled=sent.value;r.lastElementChild.textContent=sent.value?'Thanks '+name.value:''});q('input').addEventListener('input',e=>{name.value=e.target.value});q('button').addEventListener('click',()=>{sent.value=true});
