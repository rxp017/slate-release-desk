(() => {
  const $ = (s) => document.querySelector(s);
  const VIBES = ["Cinematic","Lo-fi","Emotional","Dark","Hype","Dreamy","Nostalgic","Funny","Epic","Minimal"];
  const SURPRISE = [
    ["Original song","A lo-fi Telugu love song about missing the last metro in Hyderabad, rain on the window",["Lo-fi","Nostalgic"]],
    ["AI short film","A lighthouse keeper discovers the sea is sending him messages in Morse code, 3 minutes, shot with Runway",["Cinematic","Dark"]],
    ["Music video","Synthwave track for a robot DJ who plays her last set before shutdown",["Epic","Dreamy"]],
    ["Film trailer","Trailer for a sci-fi short where a village in Telangana gets its first AI teacher",["Cinematic","Emotional"]],
    ["Behind the scenes","How we made a full short film in one weekend with only AI tools and zero budget",["Hype","Funny"]]
  ];
  const picked = new Set();
  const vibesEl = $("#vibes");
  VIBES.forEach(v => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = v; b.setAttribute("aria-pressed","false");
    b.onclick = () => {
      if (picked.has(v)) picked.delete(v);
      else { if (picked.size >= 3) { toast("Three vibes max"); return; } picked.add(v); }
      sync();
    };
    vibesEl.appendChild(b);
  });
  function sync(){ [...vibesEl.children].forEach(b => b.setAttribute("aria-pressed", picked.has(b.textContent))); }

  const topic = $("#topic");
  topic.addEventListener("input", () => $("#count").textContent = topic.value.length + " / 500");

  function toast(m){ const t=$("#toast"); t.textContent=m; t.classList.add("on"); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove("on"),1500); }
  function setStatus(txt,busy){ $("#statusText").textContent=txt; $("#status").classList.toggle("busy",!!busy); }
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  async function copy(text, btn){
    try { await navigator.clipboard.writeText(text); }
    catch { const ta=document.createElement("textarea"); ta.value=text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
    if (btn){ const o=btn.textContent; btn.textContent="copied"; btn.classList.add("done"); setTimeout(()=>{btn.textContent=o;btn.classList.remove("done")},1200); }
    else toast("Copied");
  }

  // ---------- AI ----------
  function buildPrompt(i){
    return `You are a sharp YouTube packaging editor for an AI film and music studio. Write a release kit for this upload.

Format: ${i.kind}
Studio: ${i.studio || "(none given)"}
About: ${i.topic}
Vibe: ${i.vibes.join(", ") || "unspecified"}
Audience: ${i.aud}
Language: ${i.lang}

Rules:
- Return ONLY JSON, no markdown, with keys: titles (array of 6 objects {angle, text}), description (string), hashtags (array of 8 strings starting with #), thumbnails (array of 4 strings, max 4 words each, ALL CAPS), pinned_comment (string).
- Title angles in order: Curiosity, Emotion, Search, Bold claim, Short and punchy, Story. Each title max 70 characters. No clickbait lies. No emoji spam, at most one emoji per title.
- Description: first 2 lines are a hook that shows before "show more". Then 2-3 short lines on how it was made (mention tools only if the About text names them), a "Chapters" or "Credits" placeholder block with [00:00] style lines, and a one-line call to subscribe. Plain text, under 1200 characters.
- Write in ${i.lang}. Sound human, specific to the About text, never generic.`;
  }

  class Limit extends Error { constructor(sec){ super("limit"); this.sec=sec; } }
  async function askAI(i){
    const key = localStorage.getItem("slate.key")||"";
    const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 30000);
    const url = key ? "https://api.groq.com/openai/v1/chat/completions" : "https://text.pollinations.ai/openai";
    const body = key
      ? {model:"llama-3.3-70b-versatile", messages:[{role:"user",content:buildPrompt(i)}], response_format:{type:"json_object"}, temperature:0.9}
      : {model:"openai", messages:[{role:"user",content:buildPrompt(i)}], response_format:{type:"json_object"}, temperature:0.9};
    try{
      const r = await fetch(url,{method:"POST", signal: ctl.signal,
        headers:Object.assign({"Content-Type":"application/json"}, key?{Authorization:"Bearer "+key}:{}), body: JSON.stringify(body)});
      if (r.status===402 || r.status===429){
        let sec=45; try{ const m=(await r.text()).match(/after (\d+)s/); if(m) sec=+m[1]; }catch{}
        throw new Limit(sec);
      }
      if(!r.ok) throw new Error("http "+r.status);
      const j = await r.json();
      let txt = j.choices[0].message.content.trim().replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
      const s = txt.indexOf("{"), e = txt.lastIndexOf("}");
      return normalize(JSON.parse(txt.slice(s,e+1)));
    } finally { clearTimeout(to); }
  }

  function normalize(k){
    const titles = (k.titles||[]).map(t => typeof t==="string"?{angle:"Title",text:t}:{angle:t.angle||"Title",text:String(t.text||"").trim()}).filter(t=>t.text).slice(0,6);
    const tags = (k.hashtags||[]).map(h=>"#"+String(h).replace(/[^\p{L}\p{N}_]/gu,"")).filter(h=>h.length>1).slice(0,10);
    const th = (k.thumbnails||[]).map(x=>String(x).toUpperCase().trim()).filter(Boolean).slice(0,4);
    if (titles.length<3 || !k.description) throw new Error("bad shape");
    return {titles, description:String(k.description).trim(), hashtags:tags, thumbnails:th, pinned:String(k.pinned_comment||"").trim()};
  }

  // ---------- Offline writer ----------
  function pick(a,n){ return a[Math.floor(Math.random()*a.length)]; }
  function offline(i){
    const words = i.topic.replace(/[.,!?]/g,"").split(/\s+/);
    const core = words.slice(0,7).join(" ");
    const sub = i.topic.split(/[,.]/)[0].trim();
    const kind = i.kind.toLowerCase();
    const v = (i.vibes[0]||"Cinematic").toLowerCase();
    const studio = i.studio || "our studio";
    const clip = (s,n=70)=> s.length<=n ? s : s.slice(0,n-1).replace(/\s+\S*$/,"")+"…";
    const titles = [
      {angle:"Curiosity", text:clip(`What happens when ${sub.charAt(0).toLowerCase()+sub.slice(1)}?`)},
      {angle:"Emotion", text:clip(`This ${kind} will stay with you (${v})`)},
      {angle:"Search", text:clip(`${sub} | ${i.kind} ${new Date().getFullYear()}`)},
      {angle:"Bold claim", text:clip(`Made with AI. Feels human. ${i.kind}.`)},
      {angle:"Short and punchy", text:clip(core)},
      {angle:"Story", text:clip(`We tried to make a ${kind} about ${core.toLowerCase()}`)}
    ];
    const description = `${sub}.\nA ${v} ${kind} from ${studio}. Watch to the end.\n\nHow it was made: written, directed and edited by us, with AI tools doing the heavy lifting.\n\nCredits\n[00:00] Intro\n[00:30] Main\n[end] Credits\n\nSubscribe for the next release.`;
    const base = ["AIfilm","AImusic","NewRelease","IndieCreator",(i.kind.split(" ")[0]).replace(/\W/g,""),(i.vibes[0]||"Cinematic"),"MadeWithAI","Shorts"];
    const th = [words.slice(0,3).join(" ").toUpperCase(), "WATCH TILL END", (i.vibes[0]||"NEW").toUpperCase()+" VIBES", "MADE WITH AI"];
    return {titles, description, hashtags: base.map(x=>"#"+x), thumbnails: th, pinned:`Which moment hit hardest? Tell us the timestamp. We read every reply.`};
  }

  // ---------- Render ----------
  let current = null;
  function render(kit, input, mode){
    current = {kit,input,mode};
    const n = (JSON.parse(localStorage.getItem("slate.hist")||"[]").length)+1;
    const tt = kit.titles.map(t=>{
      const L=t.text.length, pct=Math.min(100,Math.round(L/70*100));
      return `<div class="t"><span class="angle">${esc(t.angle)}</span><div class="txt">${esc(t.text)}</div><button class="cp" data-copy="${esc(t.text)}">copy</button>
      <div class="meter ${L>70?"long":""}"><i style="width:${pct}%"></i></div><span class="len">${L}/70 chars</span></div>`;
    }).join("");
    const tags = kit.hashtags.map(h=>`<button class="tag" data-copy="${esc(h)}">${esc(h)}</button>`).join("");
    const thumbs = kit.thumbnails.map(h=>`<div class="thumb" data-copy="${esc(h)}" title="Click to copy">${esc(h)}</div>`).join("");
    $("#kit").innerHTML = `
      <div class="kitbar"><div class="meta">Take ${n} · writer: <b class="${mode==="ai"?"":"off"}">${mode==="ai"?"AI model":"built-in (offline)"}</b></div>
        <div class="btnrow"><button class="btn" id="copyAll">Copy everything</button><button class="btn sec" id="regen">Another take</button><button class="btn sec" id="dl">Download .txt</button></div></div>
      <article class="take"><header><b>TITLES</b><span>6 ANGLES</span></header><div class="body">${tt}</div></article>
      <article class="take" style="animation-delay:.08s"><header><b>DESCRIPTION</b><button class="cp" data-copy-id="desc">copy</button></header><div class="body"><pre class="desc" id="desc">${esc(kit.description)}</pre></div></article>
      <article class="take" style="animation-delay:.16s"><header><b>HASHTAGS</b><button class="cp" data-copy="${esc(kit.hashtags.join(" "))}">copy all</button></header><div class="body"><div class="tags">${tags}</div></div></article>
      <article class="take" style="animation-delay:.24s"><header><b>THUMBNAIL TEXT</b><span>CLICK TO COPY</span></header><div class="body"><div class="thumbs">${thumbs}</div></div></article>
      <article class="take" style="animation-delay:.32s"><header><b>PINNED COMMENT</b><button class="cp" data-copy="${esc(kit.pinned)}">copy</button></header><div class="body"><p class="quote">${esc(kit.pinned)}</p></div></article>`;
    $("#empty").hidden = true; $("#kit").hidden = false;
    $("#regen").onclick = () => run(true);
    $("#copyAll").onclick = () => copy(plain(kit), $("#copyAll"));
    $("#dl").onclick = () => {
      const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([plain(kit)],{type:"text/plain"}));
      a.download="release-kit.txt"; a.click(); URL.revokeObjectURL(a.href);
    };
  }
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-copy],[data-copy-id]"); if(!el) return;
    const txt = el.dataset.copy ?? document.getElementById(el.dataset.copyId).textContent;
    copy(txt, el.classList.contains("cp")?el:null); if(!el.classList.contains("cp")) toast("Copied");
  });
  function plain(k){
    return "TITLES\n"+k.titles.map((t,i)=>`${i+1}. ${t.text}`).join("\n")+"\n\nDESCRIPTION\n"+k.description+"\n\nHASHTAGS\n"+k.hashtags.join(" ")+"\n\nTHUMBNAIL TEXT\n"+k.thumbnails.join(" / ")+"\n\nPINNED COMMENT\n"+k.pinned+"\n";
  }

  function skeleton(){
    $("#empty").hidden = true; $("#kit").hidden = false;
    $("#kit").innerHTML = '<div class="skel"></div>'.repeat(3)+'<div class="skel" style="height:140px"></div><div class="skel"></div>';
  }

  // ---------- History ----------
  function saveHist(input, kit){
    const h = JSON.parse(localStorage.getItem("slate.hist")||"[]");
    h.unshift({input, kit, at:Date.now()}); localStorage.setItem("slate.hist", JSON.stringify(h.slice(0,8)));
    drawHist();
  }
  function drawHist(){
    const h = JSON.parse(localStorage.getItem("slate.hist")||"[]");
    $("#histWrap").hidden = !h.length;
    $("#hist").innerHTML = h.map((x,i)=>`<button class="hi" data-i="${i}"><small>${esc(x.input.kind)} · ${new Date(x.at).toLocaleDateString()}</small><span>${esc(x.kit.titles[0].text)}</span></button>`).join("");
  }
  $("#hist").addEventListener("click", e => {
    const b = e.target.closest(".hi"); if(!b) return;
    const x = JSON.parse(localStorage.getItem("slate.hist"))[b.dataset.i];
    render(x.kit, x.input, "ai"); window.scrollTo({top:$(".out").offsetTop-10,behavior:"smooth"});
  });
  $("#clear").onclick = () => { localStorage.removeItem("slate.hist"); drawHist(); };

  // ---------- Run ----------
  function readInput(){
    return {studio:$("#studio").value.trim(), kind:$("#kind").value, topic:topic.value.trim(), vibes:[...picked], aud:$("#aud").value, lang:$("#lang").value};
  }
  let busy=false;
  async function run(again){
    const input = again && current ? current.input : readInput();
    if (input.topic.length < 8){ toast("Tell me a bit more about it"); topic.focus(); return; }
    if (busy) return; busy=true; $("#go").disabled=true; setStatus("writing…",true); skeleton();
    if (window.innerWidth<860) $(".out").scrollIntoView({behavior:"smooth"});
    let kit, mode="ai", note="done";
    try { kit = await askAI(input); }
    catch(err){
      if (!(err instanceof Limit)) { try{ kit = await askAI(input); }catch(e2){ err = e2; } }
      if (!kit){ kit = offline(input); mode="offline";
        note = err instanceof Limit ? `free AI limit hit, retry in ${err.sec}s` : "AI busy, used built-in writer";
        toast(note); }
    }
    render(kit,input,mode); saveHist(input,kit);
    setStatus(mode==="ai"?"done":"offline writer",false); busy=false; $("#go").disabled=false;
  }
  $("#form").addEventListener("submit", e => { e.preventDefault(); run(false); });
  document.addEventListener("keydown", e => { if ((e.metaKey||e.ctrlKey) && e.key==="Enter") run(false); });
  $("#surprise").onclick = () => {
    const s = SURPRISE[Math.floor(Math.random()*SURPRISE.length)];
    $("#kind").value = s[0]; topic.value = s[1]; picked.clear(); s[2].forEach(v=>picked.add(v)); sync();
    topic.dispatchEvent(new Event("input"));
  };
  const keyEl = $("#key");
  keyEl.value = localStorage.getItem("slate.key")||"";
  keyEl.addEventListener("change", () => { const v=keyEl.value.trim(); v?localStorage.setItem("slate.key",v):localStorage.removeItem("slate.key"); toast(v?"Key saved on this device":"Key removed"); });
  drawHist();
})();
