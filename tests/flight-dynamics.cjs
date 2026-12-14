// Evaluate the real scene with a controlled simulation clock, including motion
// when the player reverses direction and when a portal hands off to combat.
module.exports = async function verifyFlight(browser, source) {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const errors = [];
  try {
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/flight-test.html", r => r.fulfill({
      body:source.replaceAll("requestAnimationFrame(loop);",""),contentType:"text/html"
    }));
    await page.goto("http://127.0.0.1:8765/flight-test.html");
    await page.evaluate(async () => {
      const check = (ok, message) => { if(!ok) throw Error(message); };
      await SF3D.ready;
      await Promise.all([document.fonts.load("700 20px Rajdhani"),document.fonts.load("700 20px Orbitron")]);
      check([...document.fonts].filter(face=>face.status==="loaded").length>=2,"Missing embedded flight fonts");
      check(!performance.getEntriesByType("resource").some(entry=>/^https?:/.test(entry.name)&&new URL(entry.name).origin!==location.origin),"External runtime request");
      render();
      const rect = sel => document.querySelector(sel).getBoundingClientRect();
      check(rect("#hero-ship").bottom <= rect(".ref-ship-info").top + 1, "Hero obscures loadout");
      check(rect(".ref-mission").bottom <= rect("#btn-play").top + 1, "Mission obscures Play");
      startRun(1);
      finishOnboarding();
      G.player.invuln=100;
      G.waveState="active";
      G.waveT=0;
      const gpu=SF3D.renderer, gl=gpu.gl, p=G.player;
      render();
      const arrivals=gpu.batches["inbound:diver"], live=gpu.batches["enemy:diver"];
      const player=gpu.batches["ship:"+p.ship], escort=gpu.batches["drone:"+p.droneType];
      const plume=gpu.batches.exhaust, storage=arrivals.records;
      let created=0;
      for(const key of ["createBuffer","createTexture","createProgram"]){
        const original=gl[key].bind(gl);
        gl[key]=(...args)=>{created++;return original(...args)};
      }
      // An incoming squad is visible before any of its combat bodies spawn.
      for(let i=0;i<27;i++) update(1/60);
      const baseline=JSON.stringify([G.spawnQueue,G.portals,G.enemies,G.player]);
      render();
      check(arrivals.count===3 && !live.count && !G.enemies.length,"Staged squad spawned early or absent");
      check(arrivals.source===SF3D.getGeometry("enemy:diver:lod"),"Staged hulls differ from the faction");
      check(baseline===JSON.stringify([G.spawnQueue,G.portals,G.enemies,G.player]),"Drawing altered gameplay");
      while(!G.portals.length&&G.waveT<.6) update(1/60);
      check(G.portals.length===1,"Missing first portal");
      const portal=G.portals[0];
      while(portal.t<portal.dur-1/60) update(1/60);
      render();
      const worldX=(a,i=0)=>W/2+a[i+12]/(1-a[i+14]/1050);
      const worldY=(a,i=0)=>H/2-a[i+13]/(1-a[i+14]/1050);
      const flightX=worldX(storage,48),flightY=worldY(storage,48);
      check(arrivals.count===3&&Math.abs(flightX-portal.x)<2,"Dive is off target");
      for(let n=0;n<2&&!G.enemies.length;n++)update(1/60);
      render();
      check(live.count===1&&arrivals.count===2&&G.enemies.length===1,"Approach rendered a duplicate enemy");
      check(Math.hypot(flightX-worldX(live.records),flightY-worldY(live.records))<10,"Enemy entrance jumped");
      check(Math.abs(worldX(live.records)-G.enemies[0].x)<.001,"Visible target separated from collision body");
      // Flight attitude must actually respond to changing enemy velocity.
      for(let n=0;n<8;n++){
        G.time+=1/60;
        G.enemies[0].x+=3;
        render();
      }
      check(live.records[2]>.05,"Diver did not bank into the turn");
      G.waveState="idle";G.enemies.length=G.spawnQueue.length=G.portals.length=0;
      p.muzzle=0;
      const x=p.x,y=p.y;
      function move(vx,vy){
        G.time+=1/60;
        p.x+=vx/60;p.y+=vy/60;
        p.dronePos[0].x+=vx/60;
        render();
      }
      const idle=Math.hypot(...plume.records.slice(4,7));
      for(let i=0;i<9;i++)move(370,-320);
      const bank=player.records[2], pitch=player.records[6];
      check(bank<-.12&&pitch<.20&&escort.records[2]<-.1,"Missing pilot or drone inertia");
      check(Math.hypot(...plume.records.slice(4,7))>idle*1.1,"Throttle did not change");
      check(Math.abs(worldX(player.records)-p.x)<.001&&Math.abs(worldY(player.records)-p.y)<.001,"Ship moved off hitbox");
      const held=Array.from(player.records.slice(0,16));
      render();
      check(held.every((v,i)=>v===player.records[i]),"Repeated render moved pilot");
      move(-370,320);
      check(player.records[2]<0,"Reversal snapped instead of conserving angular momentum");
      for(let i=0;i<8;i++)move(-370,320);
      check(player.records[2]>.12&&Math.hypot(x-p.x,y-p.y)<.01,"Reversed bank not following motion");
      for(let i=0;i<7;i++){G.time+=.1;render();}
      check(Math.abs(player.records[2])<.005,"Pilot did not settle");
      const oldShake=G.shake;
      G.shake=0;render();
      const offset=worldX(plume.records)-worldX(player.records);
      G.shake=10;render();
      check(Math.abs(worldX(plume.records)-worldX(player.records)-offset)<.2,"Camera shake detached plume");
      G.shake=oldShake;
      emitEbullets(100,250,30,80,6,false);
      render();
      const orb=gpu.batches.bullet;
      check(orb.source.count===6&&orb.count===1&&G.ebullets[0].r===6,"Projectile profile or radius");
      check(!created&&storage===arrivals.records,"Flight replaced prewarmed graphics resources");
      check(gl.getError()===gl.NO_ERROR,"Flight GL error");
      // A release replaces its full-charge cue even if both popups are still alive.
      const labels=[],draw=ctx.fillText;
      ctx.fillText=function(text,...args){labels.push(text);return draw.call(this,text,...args)};
      p.charge=1;
      addPopup(p.x,p.y-48,"CHARGED","#ff5d3d",true);
      render();
      check(labels.includes("CHARGED"),"Full-charge cue missing");
      labels.length=0;
      fireCharged(p.charge);
      p.charge=0;
      render();
      ctx.fillText=draw;
      check(!labels.includes("CHARGED")&&labels.includes("CHARGE SHOT"),"Stale charge cue after firing");
      spawnBoss();render();
      check(rect("#boss-card").top>rect("#bossbar").bottom&&!document.getElementById("banner").classList.contains("show"),"Duplicate boss warning");
      skipBossIntro();
      check(!document.getElementById("boss-card").classList.contains("show"),"Intro persisted after skip");
    });
    if(errors.length)throw Error(errors.join("\n"));
    console.log("Flight dynamics: formation handoff, inertia, hitbox alignment, exhaust, native energy bolts, briefing and GPU reuse passed");
  } finally {
    await page.close();
  }
};
