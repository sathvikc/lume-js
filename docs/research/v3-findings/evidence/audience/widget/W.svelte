<script>let name=$state(''),sent=$state(false)</script>
<label>Name <input bind:value={name}></label><p>Hi <b>{name}</b></p><button disabled={sent} onclick={()=>sent=true}>Send</button><p>{sent?'Thanks '+name:''}</p>
