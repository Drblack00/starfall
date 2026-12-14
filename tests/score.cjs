// Use the shipping score in isolation so OfflineAudioContext can render its mix.
module.exports = async function verifyScore(browser, source) {
  const page = await browser.newPage();
  try {
    const from = source.indexOf("      var Music = {");
    const to = source.indexOf("Music.prepare();", from);
    if (from < 0 || to < 0) throw Error("Missing score initialization");
    await page.addScriptTag({ content: source.slice(from, to) });
    await page.evaluate(async () => {
      const check = (ok, label) => { if (!ok) throw Error(label); };
      const rate = 24000;
      const ctx = new OfflineAudioContext(2, rate * 8, rate);
      window.Sfx = { ctx, ensure() {} };
      window.G = { mode: "start" };
      // Simulate a user who hits Play while synthesis is still in progress.
      let task;
      window.requestIdleCallback = fn => { task = fn; };
      const idle = { timeRemaining: () => 0 };
      Music.prepare();
      task(idle);
      Music.ensure();
      task(idle);
      check(!Music.writer && !Music.ready, "Launch left a duplicate synthesis job");
      const cold = Music.createScore(ctx);
      for (const [i, { buffer }] of Music.stems.entries()) {
        check(buffer.numberOfChannels === 2, "Missing stereo stem");
        let spread = 0;
        const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
        const ref = cold[i].getChannelData(1);
        for (let j = 0; j < left.length; j++) {
          spread += Math.abs(left[j] - right[j]);
          check(right[j] === ref[j] && Math.abs(right[j]) < .8, "Idle and cold audio differ");
        }
        check(!right[0] && !right.at(-1) && spread > 1, "Right channel seam or missing stereo detail");
      }
      Music.gain.gain.value = .32;
      const sources = Music.stems.map(s => s.source);
      const mix = (time, mode, waveState, boss) => {
        Sfx.ctx = { currentTime: time };
        Object.assign(G, { mode, waveState, boss });
        Music.schedule();
        return Music.stems.map(s => s.level);
      };
      const menu = mix(0, "start");
      const flight = mix(1, "playing", "active");
      const cutoff = Music.stems[2].cutoff;
      mix(3, "playing", "active");
      check(cutoff !== Music.stems[2].cutoff, "Arrangement did not follow the audio clock");
      const boss = mix(4, "playing", "boss", true);
      const jump = mix(6, "playing", "warp");
      check(menu[1] < flight[1] && boss[2] > flight[2], "Missing combat or flagship build");
      check(jump[1] < .1 && jump[0] > flight[0], "Jump did not clear space for the engines");
      check(Music.stems.every((s, i) => s.source === sources[i]), "Adaptive music replaced sources");
      const rendered = await ctx.startRendering();
      for (let ch = 0; ch < 2; ch++) {
        const data = rendered.getChannelData(ch);
        let peak = 0;
        for (const sample of data) peak = Math.max(peak, Math.abs(sample));
        check(peak > .05 && peak < 1, "Mixed score is silent, invalid or clipping");
      }
    });
    console.log("Score: stereo loop seams, idle launch, adaptive arrangement and rendered headroom passed");
  } finally {
    await page.close();
  }
};
