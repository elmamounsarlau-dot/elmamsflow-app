(function(){
/* ============ SETTINGS: fill these in before going live ============ */
var CONFIG = {
  submitUrl: 'https://app.elmamsflow.com/api/roadmap',   // the Elmamsflow app receives the answers
  bookingUrl: 'https://calendly.com/elmamounsarlau/30min',   // your Calendly / Cal.com link
  realCount: null,          // real number of roadmaps requested so far (set by the backend). null = demo.
  showCountFrom: 500,       // the "500+ owners" line only shows once the real count reaches this
  assets: 'https://app.elmamsflow.com/roadmap/'   // logo, stage previews and fonts (served by the app)
};
/* ================================================================== */

var STAGES = [
 {n:0,name:'Idea',sub:'No product yet',con:"Your idea isn't a product yet. It's a description.",moves:['Write a one-page spec','Set a target cost per unit','Ask every factory the same questions'],tools:['Spec sheet starter','Budget before you start'],unlock:'your spec fits on one clear page, you know your target cost, and your budget covers samples and a first order'},
 {n:1,name:'Sample',sub:'Factory and samples',con:"You're comparing suppliers you can't verify.",moves:["Check if it's a factory or a trader",'Approve one "golden sample"',"Don't pay a big deposit before sample approval"],tools:['10 questions to ask every supplier','Golden sample sign-off'],unlock:'you have one supplier you trust, a golden sample approved in writing, and a confirmed production quote'},
 {n:2,name:'Launch',sub:'First production run',con:'Your first order carries all the risk.',moves:['Agree payment terms tied to milestones','Check goods before they leave the factory','Work back from your launch date'],tools:['Production timeline planner','Pre-shipment QC checklist'],unlock:'your first order passed QC, stock arrived when you planned, and you are taking real orders'},
 {n:3,name:'Traction',sub:'Up to ~20 orders a day',con:'Your sales are growing faster than your supply chain.',moves:['Set a reorder point for your hero SKU','See your live stock every day','Sync tracking to your store automatically'],tools:['Reorder planner','Are you ready for a 3PL?'],unlock:'you do 20+ orders a day for 4 weeks in a row and two reorders arrive on time, matching your sample'},
 {n:4,name:'Growth',sub:'~20–100 orders a day',con:'Your growth is limited by stock, not by demand.',moves:['Track weeks of cover per SKU','Agree a reorder rhythm with your factory','Set safety stock for best-sellers'],tools:['Weeks of cover','Stockout prevention check'],unlock:'you do 100+ orders a day for 4 weeks with no stockouts on best-sellers for 2 months'},
 {n:5,name:'Scale',sub:'~100–500 orders a day',con:'Your business depends on one factory.',moves:['Qualify a backup factory for hero products','Write quality standards per SKU','Forecast 3 to 6 months ahead'],tools:['Backup supplier plan','Capacity check before big orders'],unlock:'you do 500+ orders a day over a full quarter and your hero products have a tested backup factory'},
 {n:6,name:'Expand',sub:'500+ orders a day',con:"Your next growth needs a supply chain you haven't built yet.",moves:['Launch new categories like a first product','Qualify specialist factories per category','Separate DTC and wholesale fulfillment'],tools:['New product launch checklist','New market checklist'],unlock:''}
];

/* Questions. id = saved field name. */
var Q = [
 {id:'name',type:'name',q:"What's your <b>full name</b>?",btn:"LET'S START"},
 {id:'brand',type:'brand',q:'What is your <b>brand</b> called?',hint:"Leave the link blank if you don't have one yet."},
 {id:'product',type:'text',q:'What <b>product</b> do you sell, or want to sell?',hint:'One line is enough.',ph:'e.g. Vitamin C serum, one hero product'},
 {id:'where',type:'single',q:'Where is your brand <b>right now</b>?',hint:'Pick the one that fits best.',opts:[['idea','I have an idea','No product or supplier yet'],['factory',"I'm finding a factory",'Talking to suppliers or testing samples'],['production','My first production is coming','Sample approved'],['selling',"I'm already selling",'Customers are buying']]},
 {id:'orders',type:'single',two:true,q:'About how many <b>orders a day</b>?',hint:'An average over the last month.',opts:[['1-5','1–5'],['5-20','5–20'],['20-50','20–50'],['50-100','50–100'],['100-500','100–500'],['500+','500+']],when:function(a){return a.where==='selling'}},
 {id:'made',type:'single',q:'Where is your product <b>made</b>?',opts:[['none','Not made yet'],['alibaba','A supplier from Alibaba'],['agent','Through a sourcing agent'],['own','My own factory contact']]},
 {id:'shipping',type:'single',q:'How do you <b>ship</b> orders today?',opts:[['self','I pack and ship myself'],['dropship','A dropshipping agent'],['3pl','A 3PL warehouse'],['none','Not shipping yet']]},
 {id:'markets',type:'multi',q:'Where are your <b>customers</b>?',hint:'Pick all that apply.',opts:['United Kingdom','Europe','United States','Canada','Australia','Other']},
 {id:'frustration',type:'long',q:"What's your <b>biggest frustration</b> right now?",hint:'In your own words. This shapes your roadmap the most.',ph:'e.g. I ran out of stock last month and lost two weeks of sales.'},
 {id:'budget',type:'single',two:true,q:"What's your budget for your <b>next production run</b>?",hint:'A rough range is fine.',opts:[['<2k','Under $2,000'],['2-5k','$2,000–5,000'],['5-15k','$5,000–15,000'],['15-50k','$15,000–50,000'],['50k+','$50,000+'],['unsure','Not sure yet']]},
 {id:'contact',type:'contact',q:'Where should we <b>send</b> your roadmap?',btn:'GET MY ROADMAP'}
];

var A = {markets:[]}, i = 0;
var $ = function(id){return document.getElementById(id)};
var esc = function(s){return String(s||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var img = function(f){return CONFIG.assets + f};

/* logo paths for the preview header */
document.querySelectorAll('#emr .emr-site img').forEach(function(el){el.src = img('logo-dark.png')});

/* hand-drawn stops */
function drawStops(on){
  var xs=[250,318,386,454,522,590,658], g='';
  xs.forEach(function(x,k){
    var hl = (on==null ? k===3 : k===on);
    if(hl){ g+='<circle cx="'+x+'" cy="122" r="21" fill="none" stroke="#f7931a" stroke-width="3.2"/><circle cx="'+x+'" cy="122" r="13" fill="#fff" stroke="#0b1b34" stroke-width="2.6"/><path d="M'+(x-5)+' 116 l3 6 M'+(x+4)+' 115 l-2 7 M'+(x-1)+' 126 l2 5" stroke="#0b1b34" stroke-width="2" stroke-linecap="round"/>'; }
    else g+='<circle cx="'+x+'" cy="122" r="12" fill="#fff" stroke="#0b1b34" stroke-width="2.6"/>';
    g+='<text x="'+x+'" y="160" text-anchor="middle" font-family="Caveat" font-weight="700" font-size="21" fill="#0b1b34">'+k+'</text>';
  });
  $('emr-stops').innerHTML = g;
  var k = (on==null?3:on); $('emr-ptr').setAttribute('transform','translate('+(xs[k]-454)+',0)');
}
drawStops();

/* social proof line: real number only */
function showCount(c){
  var el = $('emr-count');
  if(c === null){ return; }                     // preview: keep sketch text
  if(c >= CONFIG.showCountFrom){ el.textContent = (Math.floor(c/100)*100) + '+ owners have requested their roadmap'; }
  else if(c > 0){ el.textContent = 'Join ' + c + ' brand owners who got their roadmap'; }
  else { $('emr-proof').classList.add('emr-hide'); }
}
if(CONFIG.submitUrl){ fetch(CONFIG.submitUrl).then(function(r){return r.json()}).then(function(d){ showCount(typeof d.count==='number'?d.count:0) }).catch(function(){ showCount(0) }); }
else showCount(CONFIG.realCount);
if(!CONFIG.submitUrl){ var d=document.createElement('div'); d.className='emr-demo'; d.textContent='Preview mode: answers are not sent anywhere yet'; $('emr').insertBefore(d, $('emr').firstChild); }

function active(){ return Q.filter(function(q){ return !q.when || q.when(A) }); }

function steps(n){
  var it=[['Get your roadmap','Takes 2 minutes'],['Find your stage','On the next page'],['Free call with Yasser','If you qualify']];
  $('emr-steps').innerHTML = it.map(function(s,k){
    var cls = (k+1===n)?'on':(k+1<n?'done':(k===2?'cta':''));
    return '<div class="'+cls+'"><em>'+(k+1<n?'✓':k+1)+'</em><div><b>'+s[0]+'</b><span>'+s[1]+'</span></div></div>';
  }).join('');
}

function render(){
  var list = active(), q = list[i], n = i+1, tot = list.length, h = '';
  steps(1);
  h += '<div class="emr-body"><span class="emr-k">QUESTION '+n+' OF '+tot+'</span><div class="emr-q">'+q.q+'</div>';
  if(q.hint) h += '<div class="emr-hint">'+q.hint+'</div>';
  if(q.type==='name') h += '<div class="emr-row2 emr-fields"><input class="emr-in" id="f1" placeholder="First name" autocomplete="given-name" value="'+esc(A.first)+'"><input class="emr-in" id="f2" placeholder="Last name" autocomplete="family-name" value="'+esc(A.last)+'"></div>';
  if(q.type==='brand') h += '<div class="emr-fields"><input class="emr-in" id="f1" placeholder="Brand name" value="'+esc(A.brand)+'"><input class="emr-in" id="f2" placeholder="Website or Instagram (optional)" value="'+esc(A.link)+'"></div>';
  if(q.type==='text') h += '<div class="emr-fields"><input class="emr-in" id="f1" placeholder="'+q.ph+'" value="'+esc(A[q.id])+'"></div>';
  if(q.type==='long') h += '<div class="emr-fields"><textarea class="emr-in" id="f1" placeholder="'+q.ph+'">'+esc(A[q.id])+'</textarea></div>';
  if(q.type==='single') h += '<div class="emr-opts'+(q.two?' two':'')+'">'+q.opts.map(function(o){return '<button type="button" class="emr-opt'+(A[q.id]===o[0]?' on':'')+'" data-v="'+o[0]+'"><em></em><div>'+o[1]+(o[2]?'<small>'+o[2]+'</small>':'')+'</div></button>'}).join('')+'</div>';
  if(q.type==='multi') h += '<div class="emr-chips">'+q.opts.map(function(o){return '<button type="button" class="emr-chip'+(A.markets.indexOf(o)>-1?' on':'')+'" data-v="'+o+'">'+o+'</button>'}).join('')+'</div>';
  if(q.type==='contact') h += '<div class="emr-fields"><input class="emr-in" id="f1" type="email" placeholder="Email" autocomplete="email" value="'+esc(A.email)+'"><input class="emr-in" id="f2" type="tel" placeholder="WhatsApp number, with country code (+44…)" autocomplete="tel" value="'+esc(A.whatsapp)+'"></div><label class="emr-cons"><input type="checkbox" id="f3"'+(A.optin?' checked':'')+'><span>Also send me a short email when I move up a stage, with my next roadmap. Unsubscribe anytime.</span></label>';
  h += '<div class="emr-err" id="emr-err"></div><button type="button" class="emr-btn" id="emr-go">'+(q.btn||'CONTINUE')+'</button>';
  if(i>0) h += '<button type="button" class="emr-prev" id="emr-back">← Previous</button>';
  h += '<div class="emr-free">Free. Takes about 2 minutes.</div></div>';
  $('emr-slot').innerHTML = h;

  document.querySelectorAll('#emr-slot .emr-opt').forEach(function(b){ b.onclick=function(){ A[q.id]=b.dataset.v; document.querySelectorAll('#emr-slot .emr-opt').forEach(function(x){x.classList.toggle('on',x===b)}); setTimeout(next,220); }; });
  document.querySelectorAll('#emr-slot .emr-chip').forEach(function(b){ b.onclick=function(){ var v=b.dataset.v, k=A.markets.indexOf(v); if(k>-1)A.markets.splice(k,1); else A.markets.push(v); b.classList.toggle('on'); }; });
  $('emr-go').onclick = next;
  if($('emr-back')) $('emr-back').onclick = function(){ i--; render(); };
  var f = $('f1'); if(f && window.innerWidth>720) f.focus();
  $('emr-slot').onkeydown = function(e){ if(e.key==='Enter' && e.target.tagName!=='TEXTAREA'){ e.preventDefault(); next(); } };
}

function err(msg, ids){ $('emr-err').textContent = msg; (ids||[]).forEach(function(id){ $(id).classList.add('err') }); }

function save(){
  var q = active()[i], v = function(id){ return ($(id)&&$(id).value||'').trim() };
  document.querySelectorAll('#emr-slot .emr-in').forEach(function(x){x.classList.remove('err')});
  if(q.type==='name'){ A.first=v('f1'); A.last=v('f2'); if(!A.first||!A.last){ err('Please add your first and last name.', [!A.first?'f1':'f2']); return false; } }
  if(q.type==='brand'){ A.brand=v('f1'); A.link=v('f2'); if(!A.brand){ err("Please add your brand name (or a working name).",['f1']); return false; } }
  if(q.type==='text'||q.type==='long'){ A[q.id]=v('f1'); if(A[q.id].length<3){ err('Please write a few words.',['f1']); return false; } }
  if(q.type==='single' && !A[q.id]){ err('Pick one option to continue.'); return false; }
  if(q.type==='multi' && !A.markets.length){ err('Pick at least one.'); return false; }
  if(q.type==='contact'){ A.email=v('f1'); A.whatsapp=v('f2'); A.optin=$('f3').checked;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(A.email)){ err('Please check your email address.',['f1']); return false; }
    if(A.whatsapp.replace(/\D/g,'').length<8){ err('Please add your WhatsApp number with country code.',['f2']); return false; } }
  return true;
}

function next(){
  if(!save()) return;
  if(i < active().length-1){ i++; render(); if(window.innerWidth<=720 && i===1) $('emr-card').scrollIntoView({behavior:'smooth',block:'start'}); return; }
  submit();
}

function stageOf(a){
  if(a.where==='idea') return 0; if(a.where==='factory') return 1; if(a.where==='production') return 2;
  return {'1-5':3,'5-20':3,'20-50':4,'50-100':4,'100-500':5,'500+':6}[a.orders];
}

var LEAD = null; // {id, key} from the server
function submit(){
  var s = stageOf(A), p = new URLSearchParams(location.search);
  var payload = Object.assign({}, A, {website:$('emr-hp').value, utm_source:p.get('utm_source'), utm_medium:p.get('utm_medium'), utm_campaign:p.get('utm_campaign'), utm_content:p.get('utm_content'), page:location.href});
  var anim = building(s), req;
  if(CONFIG.submitUrl){
    req = fetch(CONFIG.submitUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      .then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d.error||'Something went wrong. Please try again.'); return d; }); });
  } else { console.log('[Brand Roadmap preview] would send:', payload); req = Promise.resolve({ok:true, stage:s}); }
  Promise.all([req, anim]).then(function(res){ var d=res[0]; LEAD = d.id ? {id:d.id, key:d.key} : null; done(typeof d.stage==='number'?d.stage:s); })
    .catch(function(e){ i = active().length-1; render(); err(e.message || 'Something went wrong. Please try again.'); });
}

function building(s){
  steps(2);
  var items = ['Answers received', 'You\'re at Stage '+s+' · '+STAGES[s].name, 'Finding your main constraint', 'Picking your 12 moves for Stage '+s, 'Writing your situation onto page 1', 'Adding your 2 tools', 'Sending it to your email'];
  $('emr-slot').innerHTML = '<div class="emr-build"><div class="emr-spin"></div><div class="emr-q" style="margin-top:18px">Building your <b>Stage '+s+'</b> roadmap, '+esc(A.first)+'</div>'
    + '<div class="emr-bar"><i id="emr-barfill"></i></div>'
    + '<div class="emr-bs" id="emr-bs">' + items.map(function(t, n){ return '<div' + (n === 0 ? ' class="d"' : '') + '><i></i>' + esc(t) + '</div>'; }).join('') + '</div></div>';
  var rows = document.querySelectorAll('#emr-bs div'), k = 1, fill = $('emr-barfill');
  fill.style.width = (100 / rows.length) + '%';
  return new Promise(function(res){
    var t = setInterval(function(){
      if(k < rows.length){ rows[k].classList.add('d'); k++; fill.style.width = (k * 100 / rows.length) + '%'; }
      else { clearInterval(t); setTimeout(res, 700); }
    }, 1300);
  });
}

function done(s){
  var st = STAGES[s];
  $('emr-pilltxt').textContent = 'YOUR STAGE · STAGE '+s+' · '+st.name.toUpperCase();
  $('emr-ttl').innerHTML = esc(A.first)+', your <b>roadmap</b> is on its way';
  $('emr-lede').textContent = 'It will reach your email and WhatsApp in a few minutes. Start with this short video from Yasser.';
  drawStops(s); $('emr-proof').classList.add('emr-hide');
  steps(2);
  var st7 = STAGES.map(function(x){ return '<div class="'+(x.n===s?'on':'')+'"><b>'+x.n+'</b><span>'+x.name+'</span></div>' }).join('');
  $('emr-slot').innerHTML = '<div class="emr-body"><span class="emr-k">YOU\'RE AT STAGE '+s+' · '+st.name.toUpperCase()+'</span><div class="emr-q">'+esc(st.con)+'</div>'
    +'<div class="emr-st7" style="margin-top:16px">'+st7+'</div>'
    +'<button type="button" class="emr-vid"><em>WATCH THIS FIRST</em><span>3 min · Yasser, founder of Elmamsflow</span></button>'
    +'<div class="emr-mail"><img src="'+img('cover-'+s+'.png')+'" alt=""><div><b>Your Brand Roadmap · Stage '+s+'</b><span>PDF · 4 pages · on its way to '+esc(A.email)+'</span></div></div>'
    +'<a class="emr-btn" href="'+CONFIG.bookingUrl+'" target="_blank" rel="noopener">BOOK MY FREE CALL</a><div class="emr-free">Optional. We\'ll go through your roadmap together.</div></div>';
  nextPreview(s);
  window.scrollTo({top:0,behavior:'smooth'});
}

function nextPreview(s){
  var box = $('emr-next'), h;
  if(s < 6){
    var nx = STAGES[s+1];
    h = '<h2>Coming next: <b>Stage '+nx.n+' · '+nx.name+'</b></h2><p>Here\'s what\'s waiting for you at the next stage. Want it now? It\'s one click.</p>'
      +'<div class="emr-nx"><div class="emr-peek"><img src="'+img('inside-'+nx.n+'.png')+'" alt=""><div class="lk"><i>👀</i><b>SNEAK PEEK · STAGE '+nx.n+'</b></div></div>'
      +'<div class="emr-nxb"><span class="emr-k">INSIDE THE STAGE '+nx.n+' ROADMAP</span><h3>'+esc(nx.con)+'</h3>'
      +'<div class="emr-lst">'+nx.moves.map(function(m){return '<div><i></i>'+esc(m)+'</div>'}).join('')+'<div class="lock"><i></i>+ 9 more moves, 4 mistakes to avoid, 2 tools and a new video</div></div>'
      +'<div class="emr-tools">'+nx.tools.map(function(t){return '<span>🧰 '+esc(t)+'</span>'}).join('')+'</div>'
      +'<button type="button" class="emr-tease"><div class="tv"></div><div><b>Stage '+nx.n+' in 30 seconds</b><span>A quick preview from Yasser</span></div></button>'
      +'<div class="emr-unl"><b>You\'ll need it when</b> '+esc(st(s).unlock)+'. Our tip: finish Stage '+s+' first. Reading ahead is fine, but working on both at once slows you down.</div>'
      +'<div id="emr-ask"><button type="button" class="emr-btn navy" id="emr-sendnext" style="width:100%;margin-top:14px">SEND ME STAGE '+nx.n+' NOW</button></div></div></div>';
    var later = STAGES.filter(function(x){return x.n>s+1});
    if(later.length) h += '<div class="emr-ladder">'+later.map(function(x){return '<div><b>LATER · STAGE '+x.n+' · '+x.name.toUpperCase()+'</b><p>'+esc(x.con)+'</p></div>'}).join('')+'</div>';
  } else {
    h = '<h2>What comes <b>after Stage 6</b></h2><p>Every new product line starts its own roadmap at Stage 0: spec, factory, sample, launch.</p>'
      +'<div class="emr-ladder"><div class="me"><b>NEW LINE · STAGE 0</b><p>'+esc(STAGES[0].con)+'</p></div><div><b>NEW LINE · STAGE 1</b><p>'+esc(STAGES[1].con)+'</p></div><div><b>NEW LINE · STAGE 2</b><p>'+esc(STAGES[2].con)+'</p></div></div>';
  }
  box.innerHTML = h; box.classList.remove('emr-hide');
  var sb = $('emr-sendnext');
  if(sb) sb.onclick = function(){
    var ev = {event:'next_stage_requested', id:LEAD&&LEAD.id, key:LEAD&&LEAD.key};
    if(CONFIG.submitUrl && LEAD){ fetch(CONFIG.submitUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ev)}).catch(function(){}); }
    else { console.log('[Brand Roadmap preview] would send:', ev); }
    $('emr-ask').innerHTML = '<div class="emr-unl" style="background:#eefaf3;border-color:#bfe8d0;margin-top:14px"><b style="color:#1f8a52">On its way.</b> Stage '+(s+1)+' will reach '+esc(A.email)+' right after your Stage '+s+' roadmap.</div>';
  };
}
function st(n){ return STAGES[n]; }

render();
})();
