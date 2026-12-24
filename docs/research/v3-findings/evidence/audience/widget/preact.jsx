import { h, Fragment, render } from 'preact'; import { useState } from 'preact/hooks';
function W(){const [name,setName]=useState(''),[sent,setSent]=useState(false);return <><label>Name <input value={name} onInput={e=>setName(e.target.value)}/></label><p>Hi <b>{name}</b></p><button disabled={sent} onClick={()=>setSent(true)}>Send</button><p>{sent?'Thanks '+name:''}</p></>}
render(<W/>,document.querySelector('#w'));
