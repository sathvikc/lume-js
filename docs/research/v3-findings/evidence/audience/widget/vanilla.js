const r=document.querySelector('#w');r.innerHTML='<label>Name <input></label><p>Hi <b></b></p><button>Send</button><p></p>';
const i=r.querySelector('input'),b=r.querySelector('b'),n=r.querySelector('button'),m=r.lastElementChild;i.addEventListener('input',()=>b.textContent=i.value);n.addEventListener('click',()=>{n.disabled=true;m.textContent='Thanks '+i.value});
