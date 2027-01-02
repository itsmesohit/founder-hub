'use strict'
const $=s=>document.querySelector(s)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const I=name=>icons[name]||''
const nav=[['Home','house'],['Workers','bot'],['Connections','key-round'],['Code review','git-pull-request'],['System checks','monitor-check']]
const cfg=[['API format','Chat Completions'],['Request URL','https://apiclaw.biz/chat/completions'],['Starter model','claude-opus-5-6'],['Managed key','FH_KEY_APICLAW']]
const kOptions=['FH_KEY_SLACK_SIGN','FH_KEY_TELEGRAM_HOOK','FH_KEY_WHATSAPP_SIGN','FH_KEY_WHATSAPP_VERIFY','FH_KEY_ANALYTICS','FH_KEY_CONSOLE','FH_KEY_ADSENSE','FH_KEY_TAVILY','FH_KEY_SERPER','FH_KEY_REACH','FH_KEY_QUICKROUTER','FH_KEY_SEARCH','FH_KEY_PULL','FH_KEY_GITHUB','FH_KEY_GMAIL','FH_KEY_GMAIL_REFRESH','FH_KEY_GOOGLE_ID','FH_KEY_GOOGLE_SECRET','FH_KEY_SLACK','FH_SLACK_CHANNEL','FH_KEY_TELEGRAM','FH_TELEGRAM_CHAT','FH_KEY_WHATSAPP','FH_WHATSAPP_TO','FH_WHATSAPP_PHONE_ID','FH_WHATSAPP_VERSION','FH_WHATSAPP_LANGUAGE','FH_WHATSAPP_TEMPLATE']
let archiveMessage=""
let data={profiles:[]}, tab=0,id='',dt=[],rev=[],notice,version=0,selReview=''
const current=()=>data.profiles.find(p=>p.business===id)
const stamp=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
function toast(m,bad=false){if(!m)return;const t=$('#toast');t.hidden=false;t.className=bad?'error':'';t.textContent=m;clearTimeout(notice);notice=setTimeout(()=>t.hidden=true,bad?8100:3600)}
async function call(op,p){const r=await window.founder[op](p);if(r.error)throw new Error(r.error);return r.data}
function button(op,txt,icon,cls='',disabled=false,attrs=''){return '<button data-do="'+op+'" class="'+cls+'" '+(disabled?'disabled ':'')+attrs+'>'+I(icon)+esc(txt)+'</button>'}
const go=(n,txt)=>'<button class="link" data-tab="'+n+'">'+esc(txt)+'</button>'
const label=(text,cls='')=>'<span class="pill '+cls+'">'+esc(text)+'</span>'
function item(ic,head,body,right=''){return '<div class="item"><div class="symbol">'+I(ic)+'</div><div class="grow"><h3>'+esc(head)+'</h3><small>'+esc(body)+'</small></div>'+right+'</div>'}
const heading=(h,p)=>'<h1>'+esc(h)+'</h1><p>'+esc(p)+'</p>'
const guide=(name,text)=>'<button class="link" data-guide="'+name+'-guide">'+esc(text)+'</button>'
const picker=()=>'<div class="title"><div class="row"><strong>Business</strong><select aria-label="Business" id="pick">'+data.profiles.map(p=>'<option value="'+esc(p.business)+'" '+(p.business===id?'selected':'')+'>'+esc(p.status.name||p.business)+'</option>').join('')+'</select></div>' +button('hub','Open dashboard','layout-dashboard')+'</div>'
function usage(){
 const s=data.claw
 const count=data.profiles.reduce((n,p)=>n+p.roles.filter(a=>a.claw).length,0)
 const blocked=s.reason&&s.saved
 return '<div class="panel claw"><div class="line"><h2>APIClaw Pro</h2>'+label(s.saved?'Key saved':'Key needed',s.saved?'ok':'warn')+'</div>'+
 '<p class="mini">$39 / month · '+count+' roles · shared across this PC</p>'+
 '<div class="meterTitle"><strong>'+s.left.toLocaleString('en-US')+'</strong> requests left on this PC</div>'+
 '<progress aria-label="Daily APIClaw requests used" max="'+(s.cap||1)+'" value="'+Math.min(s.cap,s.used)+'"></progress>'+
 '<div class="line"><small>'+s.used+' used of '+s.cap.toLocaleString('en-US')+'</small><small>Resets 05:30 IST</small></div>'+
 (s.saved?'<div class="line"><small>Last API request</small>'+label(s.inflight?'Waiting for response':s.outcome?s.outcome.result+' · '+stamp(s.outcome.at):'No result in 24h',s.outcome?.result==='Response received'?'ok':'')+'</div>':'')+
 (blocked?'<div class="note">'+esc(s.reason)+'</div>':'')+
 '<p class="help">Counts attempts in this app, including tests, follow-up calls and reviews. Other apps such as Cursor share the provider limit of 1,000 per day.</p>'+
 (tab===2?'<div class="limit"><label>Daily app limit<input type="number" id="dailycap" min="0" max="1000" step="1" required value="'+s.cap+'"></label>'+button('clawLimit','Save limit','check')+'</div><small>Use 0 to pause APIClaw. Resets at 00:00 UTC.</small>':go(2,'Manage key and daily limit'))+
 '<details><summary>Model settings</summary>'+cfg.map(([k,v],i)=>'<div class="field"><div><small>'+k+'</small><code>'+esc(v)+'</code></div><button class="icon" aria-label="Copy '+k+'" data-copy="'+i+'">'+I('copy')+'</button></div>').join('')+
 '<p class="mini">Change a model in Team &amp; agents. Check your subscription with APIClaw. This counter is local.</p></details></div>'
}
function sharedKey(){
 const s=data.claw
 return '<div class="cols shared"><div class="panel claw"><div class="line"><h2>Shared API key</h2>'+label('All businesses')+'</div>'+
 '<p class="help">Save once for agents and subagents using APIClaw. Their requests go to apiclaw.biz. Your key is encrypted for this Windows account.</p>'+
 '<label class="block">APIClaw key<input id="clawKey" type="password" autocomplete="off" spellcheck="false" maxlength="8192" placeholder="'+(s.saved?'Paste a replacement key':'Paste your API key')+'"></label>'+
 '<details><summary>Optional benchmark model</summary><label class="block">Exact APIClaw model ID<input id="labModel" maxlength="150" value="'+esc(s.model)+'"></label><small>Uses ten synthetic cases at most. Check the provider price first. Your saved default stays unchanged.</small></details>'+
 '<div class="row actions">'+button('clawSave',s.saved?'Replace key':'Save for all','shield-check','primary',!data.protection)+button('clawTest','Test · 1 request','play','',!!s.reason||s.inflight)+button('modelLab','Benchmark · up to 10','play','',!!s.reason||s.inflight)+(s.saved?button('clawForget','Forget','trash-2','bad'):'')+'</div>'+
 '<div class="note"><b>'+esc(s.model)+'</b><br>New roles use this model. For existing QuickRouter roles, open Team &amp; agents → Worker settings.</div></div>'+usage()+'</div>'
}
function home(){
 return heading('Workspace on this PC','Your local dashboard, tasks, agent memory and files work without signing in.')+
 '<div class="hero"><div class="intro"><div class="over">'+I('monitor-check')+'THIS WINDOWS ACCOUNT</div><h2>'+data.profiles.length+' local businesses</h2><p>Manage your companies and review work in the dashboard. Provider calls and online tools need their own connections.</p><div class="row actions">'+button('hub','Open dashboard','layout-dashboard','primary')+'</div></div><img src="art.svg" alt=""></div>'+
 '<div class="cols"><div class="stack"><div class="panel"><h2>Encrypted backup & recovery</h2><p class="help">Save current records, role memory and files to a second drive. Keep your passphrase separately. You will need it to restore. No API keys, live jobs, logs or checkouts.</p>'+
 '<label class="block">Passphrase<input id="archivePass" type="password" minlength="12" maxlength="256" autocomplete="off" placeholder="At least 12 characters"></label>'+
 '<label class="block">Confirm for new backup<input id="archiveAgain" type="password" maxlength="256" autocomplete="off"></label>'+
 '<div class="row actions">'+button('backup','Save backup','file-up','primary')+button('verifyBackup','Verify','shield-check')+button('restoreBackup','Restore copies','folder-open')+'</div><div class="row actions">'+button('nightly',data.nightly?.enabled?'Change schedule key':'Enable nightly backups','shield-check')+(data.nightly?.enabled?button('disableNightly','Turn off','pause'):'')+'</div><small>After 02:00 IST when open and idle. Save your key separately. Windows protects the scheduled copy of your passphrase. Latest backup · '+esc(data.nightly?.last||'None')+' · Restore drill · '+esc(data.nightly?.restore||'Due')+'</small><p>'+esc(data.nightly?.warning|| (data.nightly?.rotate?'Review backup key rotation.':''))+'</p><small>Up to 160 MB of attachments. Restore keeps existing records and puts all copies on pause.</small>'+(archiveMessage?'<p class="note" role="status">'+esc(archiveMessage)+'</p>':'')+' </div>'+
 '<div class="panel"><h2>Copy from the online Hub</h2><p class="help">Optional, once per business. Keep the sign-in window open, return here and copy. Each business is added separately, paused and without credentials or queued actions. No continuous sync.</p><div class="row actions">'+button('online','1. Online sign-in','external-link')+button('copyOnline','2. Copy records','folder-open')+'</div><p class="help">Or choose a private JSON export from Workspace options in the online Hub. Use online sign-in if you have attachments.</p>'+button('importFile','Import exported records','file-up')+'</div></div>'+usage()+'</div>'
}
function need(){return '<div class="panel"><h2>Check the business profiles</h2><p>Open System checks and inspect Local profiles. Your dashboard data stays separate.</p>'+button('hub','Open dashboard','layout-dashboard')+'</div>'}
function capacityPanel(){
 const x=data.capacity
 if(!x)return ''
 return '<div class="panel"><div class="line"><h2>Adaptive parallel workers</h2>'+label(x.running+' active','ok')+'</div><p class="help">'+x.cores+' CPU threads'+(x.load==null?'':' · '+x.load+'% busy')+' · '+x.free+' of '+x.ram+' GB RAM free · '+(x.disk??'Unknown')+' GB disk free</p><p>Available now · '+x.light+' drafts or '+x.browser+' searches or '+x.heavy+' heavy jobs</p><p>Session peak · '+x.peaks.jobs+' jobs · CPU '+(x.peaks.cpu??'unknown')+' · Lowest free RAM '+(x.peaks.free?.toFixed(1)??'unknown')+' GB · Lowest free disk '+(x.peaks.disk?.toFixed(1)??'unknown')+' GB</p><small>Estimates for a single workload type. The scheduler checks live headroom and shared resources before each launch. Manual operations wait for exclusive access.</small></div>'
}
function workers(){
 const p=current()
 const start=capacityPanel()+heading('Local workers','Version '+data.build+' · Check the worker, then use Run once for a single queued job.')+
 '<div class="panel fleet"><div class="line"><h2>Automatic jobs</h2>'+label(data.autoPaused?'Paused':'On',data.autoPaused?'warn':'ok')+'</div><p class="help">Approved drafts, research, code and isolated jobs can run together while the app is open. See Agent logs on the dashboard. Pause holds automatic jobs in every queue, including Run once and Start drafts. Manual jobs and active runs are unaffected.</p><div class="row actions">'+button('pauseAuto',data.autoPaused?'Resume automatic starts':'Pause automatic starts',data.autoPaused?'play':'power')+button('hub','Open dashboard','layout-dashboard')+'</div></div>'+
 '<div class="panel fleet"><div class="line"><h2>APIClaw drafts · all businesses</h2>'+label(data.drafts?'Watching':'Off',data.drafts?'ok':'')+'</div><p class="help">Run queued Ask model tasks in turn, including new ones. No other tools or external alerts. Results go to Decisions.</p><div class="row actions">'+button(data.drafts?'draftStop':'draftStart',data.drafts?'Stop drafts':'Start drafts',data.drafts?'power':'play','primary',!data.drafts&&!!data.claw.reason)+go(2,data.claw.saved?data.claw.left.toLocaleString('en-US')+' requests left':'Set up APIClaw')+'</div>'+
 (data.draftMessage?'<small>'+esc(data.draftMessage)+'</small>':'')+'</div>'
 if(!p)return start+need()
 const s=p.status, working=s.watch||s.active, block=data.drafts||data.stopped
 return start+picker()+'<div class="stack"><div class="panel"><div class="title"><h2>'+esc(s.name||id)+'</h2>'+label(s.held||s.stagePaused?'Paused':s.active?'Busy':s.watch?'Polling':'Stopped',working?'ok':'')+'</div><p id="wstate">'+esc(s.last)+(s.when?' · '+stamp(s.when):'')+'</p><div class="row actions">'+button('check','Check worker','link-2','',working||block)+button('once','Run once','play','',working||!s.verified||s.held||s.stagePaused||block)+button(working?'stop':'watch',working?'Stop after job':'Start worker',working?'power':'activity','primary',!working&&(!s.verified||s.held||s.stagePaused||block))+button('businessPause',s.held?'Resume business':'Pause business',s.held?'play':'power','',s.stagePaused||data.stopped)+button('folder','Policy folder','folder-open')+'</div>'+
 '<div class="note">Check worker verifies the local process without running any tasks or testing paid APIs. Add model keys in '+go(2,'Connections')+'. Read results in Decisions. Keep the PC awake while working.</div>'+
 '</div><div class="cols"><div class="panel"><div class="title"><h2>Agents</h2>'+label(p.roles.length+' roles')+'</div>'+p.roles.map(a=>item('bot',a.name,(a.model||a.format)+(a.tools.length?' · '+a.tools.join(', '):''),a.claw?label('APIClaw','ok'):a.qr?label('QuickRouter','ok'):'')).join('')+
 '</div><div class="stack"><div class="panel"><h2>Local access</h2><p class="mini">Your trusted worker.json controls the resources each role can use.</p>'+item('code-xml','Repositories',p.repos.join(', ')||'None configured')+item('search','Web access',p.origins+' research sites · '+p.web+' browser sites')+item('activity','Decision alerts',p.notifications.join(', ')||'None configured')+
 '<div class="note">Refreshes keep existing local restrictions. Review new grants in the policy folder before starting again.</div></div><div class="panel"><h2>Setup guides</h2><div class="stack">'+guide('engineering','Code, search and PRs')+guide('computer','Isolated desktop')+guide('integrations','MCP and CodeGraph')+guide('worker','Gmail and notifications')+'</div></div></div></div></div>'
}
function researchAccess(p){
 return '<section class="panel statusPanel"><h2>Permitted research pages</h2><p class="help">One public HTTPS origin per line for this business. A blank list allows snippets only. Page access also requires the agent’s search permission.</p><textarea id="pageOrigins" class="origins" rows="4" placeholder="https://example.org">'+esc(p.researchOrigins.join('\n'))+'</textarea><div class="row actions">'+button('setOrigins','Save page permissions','shield-check')+'</div></section>'
}
function proofPanel(p){
 return '<section class="panel statusPanel"><div class="title"><h2>Connection evidence</h2><select id="proofRole" aria-label="Evidence for agent">'+p.roles.map(r=>'<option>'+esc(r.name)+'</option>').join('')+'</select></div><div id="proofRows">Checking local settings…</div></section>'
}
async function loadProof(){
 const box=$('#proofRows'),role=$('#proofRole')?.value
 if(!box||!role)return
 const target=id
 let rows
 try{rows=await call('toolStatus',{id:target,role})}
 catch(e){box.textContent=e.message;return}
 if(!box.isConnected||target!==id||$('#proofRole')?.value!==role)return
 const search=rows.find(r=>r.action==='research')
 const show=r=>'<div class="proofrow"><div class="line"><h3>'+esc(r.name)+'</h3>'+label(r.status+(r.at?' · '+stamp(r.at):''),r.status==='Operation returned'?'ok':r.status==='No evidence'?'':'warn')+'</div><div class="facts">'+
  [['Runtime',r.installed],['Configured',r.setup?'Yes':'No'],['Allowed',r.allowed?'Yes':'No'],['Authentication',r.auth]].map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div><small>'+esc(r.account)+' · '+esc(r.next)+'</small></div>'
 box.innerHTML='<p class="help">Local evidence from this session, up to 24 hours. An accepted request confirms the credential used, not who owns the account or whether a deployment is healthy.</p>'+
  rows.filter(r=>r.allowed||['model','research'].includes(r.action)).map(show).join('')+
  (search?.allowed&&search.brave?button('searchTest','Test Brave · 1 search','search'):'')+
  '<details><summary>Other tools</summary>'+rows.filter(r=>!r.allowed&&!['model','research'].includes(r.action)).map(show).join('')+'</details>'
}
function openHumanPanel(p){
 const h=p.openhuman
 const count=p.roles.filter(a=>a.tools.includes('openhuman')).length
 return '<section class="panel" id="ohPanel"><div class="line"><h2>OpenHuman Core</h2>'+label(h?'Registered · '+count+' roles':'Optional',h?'good':'')+'</div>'+
 '<p class="help">Use a separate OpenHuman workspace for each role. Enable OpenHuman specialists in Team &amp; agents. Web search also needs research permission and local SearXNG on port 8080.</p>'+
 '<p class="mini">'+(h?(h.distro?'WSL · '+esc(h.distro)+' · ':'Native · ')+'Pinned SHA-256 · '+esc(h.digest)+' · Delegation '+(h.delegate?'enabled':'off'):'No executable selected. Your saved AI provider stays in place.')+'</p>'+
 '<details><summary>Register or change Core</summary><p>Choose one route. Use a trusted WSL 2 distribution with Python 3 or a reviewed Windows Core. The desktop installer is a different file. Keep Windows protections on.</p>'+

 '<label class="ohCheck"><input type="checkbox" id="ohAll"> Register for all current businesses with delegation off</label>'+
 '<label class="ohCheck"><input type="checkbox" id="ohDelegate"> Allow manual specialist requests for this business only. Core provider costs may apply.</label>'+
 '<label class="block">WSL distribution name<input id="ohDistro" value="'+esc(h?.distro||'Ubuntu')+'" maxlength="50"></label>'+
 '<p class="mini">Use the Linux x64 tar.gz from the setup guide. The app verifies it and provisions Core in your WSL home. No administrator access.</p>'+
 '<div class="row actions">'+button('openHumanWSL','Choose verified Linux archive','shield-check','primary')+'</div>'+
 '<label class="block">Native Windows alternative · independent Core SHA-256<input id="ohDigest" autocomplete="off" maxlength="64" placeholder="64 hexadecimal characters"></label>'+
 '<div class="row actions">'+button('openHumanLink','Choose Core and verify','shield-check','primary')+'</div></details>'+
 '<div class="row actions"><button data-guide="openhuman-guide">Open setup guide</button>'+(h?button('openHumanRemove','Disconnect this business','trash-2','bad'):'')+'</div></section>'
}
function connections(){
 const p=current()
 const start=heading('Connections','Manage AI usage here. Other services have separate credentials for each business.')+sharedKey()
 if(!p)return start+need()
 const opts=[...new Set([...kOptions,...p.roles.map(a=>a.variable).filter(k=>k&&k!=='FH_KEY_APICLAW')])]
 return start+'<h2>Other connections</h2>'+picker()+'<section class="panel"><h2>Private team dashboard</h2><p>Use a private network and enrolled devices. This is separate from the read-only review link.</p>'+button('team','Start or stop team dashboard','monitor-check')+'</section><section class="panel"><h2>Conversations</h2><p>Choose a separate loopback port per business. Configure a verified HTTPS relay and signing keys before connecting chats.</p><div class="row actions"><input id="hookPort" type="number" min="1024" max="65535" value="8870">'+button('webhook','Start or stop listener','refresh-cw')+button('inbox','Review replies','refresh-cw')+'</div><div id="chatInbox"></div></section><section class="panel"><h2>Google reports</h2><p>Use a read-only access token under FH_KEY_ANALYTICS, FH_KEY_CONSOLE or FH_KEY_ADSENSE. Only totals are kept. Check the dates and currency before comparing.</p><div class="row actions"><select id="service"><option>Analytics</option><option>Search Console</option><option>AdSense</option></select><input id="property" placeholder="Property, URL or pub-ID"><input type="date" id="fromDay"><input type="date" id="toDay">'+button('totals','Import totals','refresh-cw')+'</div><h3>Daily Google reports</h3><p>Choose a service and property above, then select your Google Desktop client file. Read one day of totals with a three-day delay. Each schedule expires in 30 days. Global automatic pause suspends reads.</p>'+button('googleLink','Connect and schedule','calendar')+(p.reports||[]).map(r=>'<p>'+esc(r.source)+' · '+esc(r.resource)+' · '+esc(r.state)+' · '+esc(r.last||'Awaiting first read')+' '+button('googleForget','Disconnect','trash-2','',false,'data-source="'+esc(r.source)+'"')+'</p>').join('')+'</section>'+openHumanPanel(p)+researchAccess(p)+proofPanel(p)+'<div class="cols"><div class="panel"><div class="title"><h2>Business credential</h2>'+label(p.locked?'Locked':'This PC',p.locked?'warn':'')+'</div>'+
 '<label class="block">Variable<select id="keyname">'+opts.map(k=>'<option '+(k==='FH_KEY_QUICKROUTER'?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>'+
 '<label class="block">Value<input type="password" autocomplete="off" id="key" placeholder="Paste a key here" maxlength="8192"></label><div class="row actions">'+button('saveKey','Save securely','shield-check','primary',p.locked||!data.protection)+'</div>'+
 '<div class="note">No worker key needed. Add your provider key for the selected business. Search keys are FH_KEY_SEARCH for Brave, FH_KEY_TAVILY, FH_KEY_SERPER and FH_KEY_REACH for your Agent Reach bridge. Local SearXNG uses port 8080.</div></div>'+
 '<div class="panel"><h2>Saved on this PC</h2>'+(p.locked?button('reset','Clear locked keys','trash-2'):(p.keys.map(k=>item('key-round',k,'Saved',button('forget','','trash-2','icon bad',false,'aria-label="Forget '+esc(k)+'" data-key="'+esc(k)+'"'))).join('')||'<p class="mini">No business-specific credentials yet.</p>'))+'</div></div>'
}
function review(){
 const start=heading('Code review','Inspect a tested candidate before requesting a draft pull request in Dashboard.')
 if(!current())return start+need()
 return start+picker()+'<section class="panel"><h2>Engineering studio</h2><p>Edit a file in Monaco, preview a page, or follow a running guest.</p>'+button('studio','Open studio','file-code-2')+'</section><div class="panel"><div class="title"><h2>Local candidates</h2>'+button('refresh','Refresh','refresh-cw')+'</div>'+
 (rev.map(r=>item('git-pull-request',r.repo,r.agent+' · '+r.sha.slice(0,12)+' · '+stamp(r.time),button('diff','View diff','file-code-2','',false,'data-job="'+esc(r.job)+'"'))).join('')||'<p>No local review yet. Choose Write and test code on an authorized task. Passing candidates will appear here.</p>'+guide('engineering','Set up a Git repository'))+
 '</div><div id="detail"></div>'
}
function checks(){
 return capacityPanel()+heading('System checks','Run a local test for this installation. No model, email, cloud or deployment requests are made.')+
 '<div class="stack"><div class="panel"><div class="title"><h2>Device readiness</h2>'+button('diagnose','Run checks','refresh-cw','primary')+'</div>'+
 (dt.length?dt.map(([n,ok,v],i)=>item(ok?'circle-check':'settings-2',n,v,label(ok?'Ready':i>=6&&i<10?'Optional':'Check',ok?'ok':'warn'))).join(''):'<p>Checks the worker, Windows key storage, Edge, Git, Docker and VS Code.</p>')+'<div class="note">The dashboard runs entirely on this PC. Docker is for isolated desktops and code tests. Start with a small project and keep the laptop awake during active jobs.</div></div>'+
 '<div class="panel"><h2>Local inventory</h2><p class="help">Build '+esc(data.build)+' · '+esc(data.freeDisk??'Unknown')+' GB disk free. Models and repository aliases only.</p>'+data.profiles.map(p=>item('bot',p.status.name||p.business,[...new Set(p.roles.map(a=>a.model||a.format))].join(', ')+' · Repositories · '+(p.repos.join(', ')||'None'))).join('')+'</div>'+
 '<div class="panel"><h2>Desktop preferences</h2><label class="row actions"><input type="checkbox" id="startUp" '+(data.startup?'checked':'')+'>Open the desktop app when I sign in to Windows</label><label class="row actions"><input type="checkbox" id="trayLogin" '+(data.trayLogin?'checked':'')+'>Start in the tray without the dashboard</label><p>Estimated gaps between app heartbeats · '+esc(data.nightly?.lost||0)+' minutes</p>'+button('reviewFeed',data.feed?'Turn off review snapshots':'Enable private review snapshots','shield-check')+'<small>Marked assignments can start automatically. Continuous polling starts manually.</small><div class="row actions">'+button('profiles','Local profiles','folder-open')+guide('Windows','Read setup guide')+'</div><p class="mini">Founder Hub Desktop '+esc(data.build)+' · 64-bit</p></div></div>'
}
function draw(){
 $('#crumb').textContent=nav[tab][0]
 $('#nav').innerHTML=nav.map(([n,i],idx)=>'<button data-tab="'+idx+'" class="'+(tab===idx?'active':'')+'">'+I(i)+n+'</button>').join('')
 $('#page').innerHTML=(data.stopped?'<div class="panel halt"><div class="line"><h2>Emergency stop is on</h2>'+button('unlock','Unlock workers','shield-check','',data.emergencyPending||data.running>0||data.claw?.inflight)+'</div><p>Check interrupted jobs and remote activity before retrying. Unlocking leaves automatic starts paused.</p><small>'+esc(data.stopWarning)+'</small></div>':'')+(data.issues.length?'<p class="note">Fix unreadable policies in System checks · Local profiles. '+esc(data.issues.join(', '))+'</p>':'')+[home,workers,connections,review,checks][tab]()
 if(tab===2)void loadProof()
}
async function update(redraw=true){
 const ver=++version
 const next=await call('state')
 if(ver!==version)return
 const meterChanged=JSON.stringify(data.claw)!==JSON.stringify(next.claw)
 const same=data.stopped===next.stopped&&data.emergencyPending===next.emergencyPending&&data.autoPaused===next.autoPaused&&data.drafts===next.drafts&&data.draftMessage===next.draftMessage&&JSON.stringify(data.profiles)===JSON.stringify(next.profiles)
 const latchChanged=data.stopped!==next.stopped||data.emergencyPending!==next.emergencyPending||next.stopped&&(data.running!==next.running||data.stopWarning!==next.stopWarning||data.claw?.inflight!==next.claw?.inflight)
 data=next
 $('#panic').textContent=next.stopped?'Stopped':'Stop all'
 $('#panic').disabled=!!next.stopped
 $('#panic').title='Stop local workers now and keep them stopped after restart'
 if(!current())id=data.profiles[0]?.business||''
 $('#capacity').textContent=data.free+' GB RAM free'
 $('#summary').textContent=data.capacity?.running?data.capacity.running+' jobs active':data.profiles.some(p=>p.status.active)?'Worker active':data.drafts?'Watching APIClaw drafts':data.profiles.filter(p=>p.status.watch).length+' workers polling'
 $('#device').textContent=data.total+' GB RAM · x64'
 if(tab===2&&!redraw&&(!same||meterChanged))void loadProof()
 if(redraw||latchChanged||(tab===1&&meterChanged)||(!same&&(tab===1||tab===0&&!$('#archivePass')?.value&&!$('#archiveAgain')?.value)))draw()
 else if(meterChanged&&(tab===2||tab===0)&&$('#page .claw:last-child')&&!$('#dailycap:focus')){
  const panel=tab===2?$('.shared .claw:last-child'):$('#page .claw')
  if(panel)panel.outerHTML=usage()
  const test=$('[data-do="clawTest"]')
  if(test)test.disabled=!!next.claw.reason||next.claw.inflight
 }
}
async function select(n){
 tab=n;rev=[]
 if(tab===3&&id)rev=await call('reviews',{id})
 draw();$('main').scrollTop=0
}
document.addEventListener('change',async e=>{
 try{
  if(e.target.id==='proofRole')await loadProof()
  if(e.target.id==='pick'){id=e.target.value;await select(tab)}
  if(['startUp','trayLogin'].includes(e.target.id)){
   await call('shortcut',{on:$('#startUp').checked||e.target.id==='trayLogin'&&e.target.checked,tray:$('#trayLogin').checked});await update()
  }
 }catch(err){toast(err.message,true)}
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b||b.disabled)return
 const d=b.dataset,op=d.do
 b.disabled=true
 try{
  if(d.tab!==undefined)return await select(+d.tab)
  if(d.guide)return await call('guide',{guide:d.guide})
  if(d.copy!==undefined){await navigator.clipboard.writeText(cfg[+d.copy][1]);return toast('Copied '+cfg[+d.copy][0])}
  if(op==='team')return toast(await call('team',{}))
  if(op==='webhook')return toast(await call('webhook',{id,port:Number($('#hookPort').value)}))
  if(op==='reply')return toast(await call('reply',{id,item:d.item,text:b.parentElement.querySelector('textarea').value}))
  if(op==='inbox'){
   const r=await call('inbox',{id})
   $('#chatInbox').innerHTML='<p>'+esc(r.port?'Listening on '+r.port:'Listener off')+'</p>'+r.items.map(m=>'<div class="panel"><b>'+esc(m.channel)+' · '+esc(m.recipient)+'</b><p>'+esc(m.text)+'</p>'+(m.faq?'<small>Suggested from approved FAQ v'+esc(m.faq)+' · review before sending</small>':'')+(m.status?'<p>'+esc(m.status)+' · '+esc(m.reply)+'</p>':'<textarea maxlength="2800">'+esc(m.draft||'')+'</textarea>'+button('reply','Review and send','mail','',false,'data-item="'+esc(m.id)+'"'))+'</div>').join('')
   return
  }
  if(op==='googleLink'||op==='googleForget'){
   toast(await call(op,{id,source:d.source||$('#service').value,resource:$('#property').value.trim()}))
   await update();return
  }
  if(op==='totals')return toast(await call('totals',{id,source:$('#service').value,resource:$('#property').value.trim(),start:$('#fromDay').value,end:$('#toDay').value}))
  if(op==='studio')return await call('studio',{id})
  if(op==='disableNightly'){toast(await call('nightly',{disable:true}));await update();return}
  if(['nightly','backup','verifyBackup','restoreBackup'].includes(op)){
   const pass=$('#archivePass').value
   if(pass.trim().length<12)throw Error('Enter at least 12 characters.')
   if(['backup','nightly'].includes(op)&&pass!==$('#archiveAgain').value)throw Error('The two passphrases must match.')
   $('#archivePass').value='';$('#archiveAgain').value=''
   archiveMessage=''
   try{archiveMessage=await call(op,{pass})}catch(e){archiveMessage=e.message}
   await update();return
  }
  if(op==='openHumanLink'||op==='openHumanWSL'||op==='openHumanRemove'){
   const input=op!=='openHumanRemove'?{id,distro:$('#ohDistro').value.trim(),digest:$('#ohDigest').value.trim().toLowerCase(),all:$('#ohAll').checked,delegate:$('#ohDelegate').checked}:{id}
   toast(await call(op,input));await update();return
  }
  if(op==='setOrigins'){
   const origins=$('#pageOrigins').value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
   toast(await call(op,{id,origins}));await update();return
  }
  if(op==='searchTest'){
   try{toast(await call(op,{id,role:$('#proofRole').value}))}finally{await loadProof()}
   return
  }
  if(op==='businessPause'){toast(await call(op,{id,paused:!current().status.held}));return await update()}
  if(op==='pauseAuto'){toast(await call(op,{paused:!data.autoPaused}));return await update()}
  if(op==='hub'||op==='online')return await call(op,{id:tab===0?'':id})
  if(op==='folder'||op==='profiles')return await call('folder',op==='profiles'?{}:{id})
  if(op==='refresh')return await select(3)
  if(op==='diagnose'){b.textContent='Checking…';try{dt=await call(op);return}finally{draw()}}
  if(op==='modelLab'){
   const result=await call(op,{model:$('#labModel')?.value.trim()||data.claw?.model})
   if(result){
    const el=document.createElement('div')
    el.className='note';el.setAttribute('role','status')
    el.textContent=result.model+' · '+result.passed+'/10 passed · '+result.requests+' attempts · Median '+result.median+' ms · '+result.rows.map(x=>x.name+' '+(x.pass?'✓':'failed')).join(' · ')
    b.parentElement.after(el)
   }
   return
  }
  if(op==='diff'){
   const txt=await call('diff',{id,job:d.job})
   selReview=d.job
   $('#detail').innerHTML='<br><div class="panel"><div class="title"><h2>Verified staged changes</h2>'+button('editor','Open in VS Code','code-xml')+'</div><pre>'+txt.split('\n').map(l=>'<span class="'+(l.startsWith('+')?'plus':l.startsWith('-')?'minus':'')+'">'+esc(l)+'</span>').join('')+'</pre><p class="mini">Confirm the exact commit in Dashboard to queue a draft PR. Edits require a new check.</p></div>'
   $('#detail').scrollIntoView({block:'nearest'});return
  }
  if(op==='editor')return await call(op,{id,job:selReview})
  let msg
  if(op==='clawSave'){
   const value=$('#clawKey').value
   $('#clawKey').value=''
   msg=await call(op,{value})
  }else if(op==='clawLimit'){
   if(!$('#dailycap').reportValidity())return
   msg=await call(op,{cap:$('#dailycap').valueAsNumber})
  }else if(op==='saveKey'){
   msg=await call('saveKey',{id,key:$('#keyname').value,value:$('#key').value})
   if($('#key'))$('#key').value=''
  }else if(op==='forget'||op==='reset')msg=await call('forget',{id,key:d.key,reset:op==='reset'})
  else if(op==='watch'||op==='once')msg=await call('run',{id,loop:op==='watch'})
  else msg=await call(op,{id})
  toast(msg)
  await update()
 }catch(err){toast(err.message,true);if(tab===1||op?.startsWith('claw'))await update()}
 finally{b.disabled=b.id==='panic'&&data.stopped}
})
window.addEventListener('show-controls',async e=>{
 try{const o=JSON.parse(e.detail);if(o.id)id=o.id;await update();await select(o.tab)}catch(e){toast(e.message,true)}
})
document.querySelectorAll('[data-i]').forEach(n=>n.innerHTML=I(n.dataset.i))
update().catch(e=>toast(e.message,true))
setInterval(()=>update(false).catch(()=>{}),3500)
