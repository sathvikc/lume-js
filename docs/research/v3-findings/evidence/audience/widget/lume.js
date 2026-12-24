import { state, bindDom } from 'lume-js';
const r=document.querySelector('#w');r.innerHTML='<label>Name <input data-bind="name"></label><p>Hi <b data-bind="name"></b></p><button data-disabled="sent">Send</button><p data-bind="msg"></p>';
const s=state({name:'',sent:false,msg:''});bindDom(r,s);r.querySelector('button').addEventListener('click',()=>{s.sent=true;s.msg='Thanks '+s.name});
