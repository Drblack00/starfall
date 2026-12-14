// Check the actual native GL passes while stepping the shipping simulation.
module.exports = async function verifyJumpDynamics(browser, source) {
  const html = source.replaceAll("requestAnimationFrame(loop);", "");
  for (const reduced of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    try {
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.route("**/jump-test.html", r => r.fulfill({ body: html, contentType: "text/html" }));
      await page.goto("http://127.0.0.1:8765/jump-test.html");
      await page.evaluate(async reduced => {
        const check = (value, name) => { if (!value) throw Error(name); };
        await SF3D.ready;
        startRun(1);
        G.waveState = "boss";
        spawnBoss();
        skipBossIntro();
        G.player.invuln = 100;
        render();
        const gpu = SF3D.renderer, gl = gpu.gl;
        const hull = gpu.batches["boss:" + G.boss.kind], debris = gpu.batches.cube;
        const lasers = gpu.batches.laser.records, pieces = debris.records;
        const transit = VisualFX.transit;
        const tunnel = () => gl.getUniform(gpu.skyProgram, gpu.skyTransit)[0];
        const counts = ["createBuffer", "createTexture", "createProgram"];
        let allocations = 0;
        for (const name of counts) {
          const original = gl[name].bind(gl);
          gl[name] = (...args) => { allocations++; return original(...args); };
        }
        G.boss.hp = 0;
        killBoss();
        for (let i = 0; i < 6; i++) update(1 / 60);
        render();
        check(!G.boss && G.waveState === "bossdown", "Visual wreck retained a live target");
        check(hull.count === (reduced ? 0 : 1), "Defeat should retain only the animated hull");
        if (!reduced) {
          check(debris.count >= 30, "Missing three fragment bursts");
          check(pieces[14] !== pieces[38], "Debris stays on a flat plane");
        }
        for (let i = 0; i < 9; i++) update(1 / 60);
        render();
        const shock = () => gl.getUniform(gpu.skyProgram, gpu.skyTransit)[3];
        check((shock() > 0) === (!reduced && SETTINGS.flash), "Wrong refractive shockwave state");
        SETTINGS.flash = false;
        render();
        check(shock() === 0, "Disabled flash still produces refraction");
        for (let i = 0; i < 220 && G.waveState === "bossdown"; i++) {
          update(1 / 60);
          VisualFX.tick();
        }
        check(G.waveState === "warp" && G.resultsShown, "Results and jump sequence");
        render();
        check(hull.count === 0, "Wreck persists into the jump");
        const jets = gpu.batches.exhaust.records;
        const plume = () => Math.hypot(jets[4], jets[5], jets[6]);
        const startLength = plume();
        let previous = 0;
        for (let i = 0; i < 200 && G.waveState === "warp"; i++) {
          update(1 / 60);
          VisualFX.tick();
          if (G.waveState !== "warp") break;
          check(transit.distance >= previous, "Flight reverses as the tunnel decelerates");
          previous = transit.distance;
          if (G.warpP >= .21 && G.warpP <= .23) {
            render();
            check(Math.abs(1 - gpu.zoom - .045 * transit.strength) < 1e-6, "Camera lags warp ignition");
            if (!reduced) check(plume() > startLength * 1.5, "Engine thrust dips at warp ignition");
          }
          if (i === 90) {
            render();
            check(tunnel() === (reduced ? 0 : 1), "Wrong mid-flight tunnel strength");
            if (reduced) continue;
            const pixel = new Uint8Array(4);
            gl.readPixels(gl.drawingBufferWidth / 2, gl.drawingBufferHeight * .58, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            check(pixel[1] > 205 && pixel[2] > 205, "Missing luminous tunnel core");
            let stars = 0;
            for (let i = 0; i < gpu.batches.laser.count * 24; i += 24) {
              if (lasers[i+14] !== -30) continue;
              const x = lasers[i+12], y = lasers[i+13] - H * .08 * (1 + 30 / 1050);
              const cross = x * lasers[i+5] - y * lasers[i+4];
              check(Math.abs(cross) < .02, "Streak misses the vanishing point");
              stars++;
            }
            check(stars >= 75, "Missing projected star stream");
          }
        }
        render();
        check(G.sector === 2 && tunnel() === 0, "Arrival failed to restore the sky");
        if (!reduced) check(gl.getUniform(gpu.skyProgram, gpu.skyBlend) === 1, "Departure sky returns after arrival");
        startWarp(3);
        VisualFX.skip();
        for (let i = 0; i < 75 && G.waveState === "warp"; i++) {
          update(1 / 60);
          VisualFX.tick();
        }
        render();
        check(G.sector === 3 && tunnel() === 0, "Skipped jump failed to settle");
        check(!allocations && gpu.batches.laser.records === lasers && debris.records === pieces,
          "Defeat or warp created GPU resources");
        check(gl.getError() === gl.NO_ERROR, "Jump GL error");
      }, reduced);
      if (errors.length) throw Error(errors.join("\n"));
    } finally {
      await page.close();
    }
  }
  console.log("Jump dynamics: native wreckage, perspective streaks, monotonic flight, arrival, skip, reduced motion and buffer reuse passed");
};
