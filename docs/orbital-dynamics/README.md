# STARFALL · Orbital Dynamics

[Watch the campaign in motion with the new stereo score](flight.mp4)

![Vanguard on the flight deck, assault, Void Mothership and the jump to wave two](review.jpg)

The capture follows Vanguard from Home through the first assault, the Void Mothership and the jump to the Ember Nebula. It uses the shipping browser renderer with assisted steering, invulnerability and a fixed clock. The edit shortens the encounter and sets the game footage to an offline mix of the new score. The 24 fps recording is for visual review.

## What to try

- Move sideways, brake and reverse. Watch the bank, changes in engine length and the braking jets. Steering stays on the original combat plane. Lighter ships turn into their bank faster than heavily armored hulls.
- Watch the horizon in the first wave. The three distant ships are a preview of enemies already in the queue. Each ship dives toward its scheduled entry point and hands off to the combat model as it becomes hittable. In reduced motion the landing cue remains.
- Try the Hangar, then fly the same rig. Recessed panels and reflected light should stay visible as you roll. Check that the muzzle, engine jets and ship shake together.
- Tap the boss briefing or press Space to skip it. The warning sits below the ship, leaving the reactor visible. Beat the boss to see its hull break apart. Tap during the jump to shorten the flight.
- Listen to the score during the assault, flagship fight, pause and jump. Three synchronized stereo tracks change level and filtering without restarting.

## Five flagships in flight

![The Void Mothership, Ember Dreadnought, Rift Leviathan, Cryo Warden and Eclipse Titan in their own sectors](flagships.jpg)

These frames were captured from the extracted build by starting each boss fight directly, skipping its briefing and advancing the simulation with invulnerability. Each scene uses a different playable ship and drone wing. The five loadouts, from left to right, are Vanguard with Scout, Aegis with Wasp, Tempest with Phantom, Solaris with Twin and Sovereign with Swarm.

## Physics and compatibility

Flight attitude uses a damped angular spring driven by measured velocity, acceleration and recoil. Debris has independent linear and angular motion and moves in depth. Hyperspace projects the start and end of each streak from its travel distance. World positions, hitboxes, launch times and the existing five boss kits still use the original simulation. This remains an arcade shooter with constrained movement.

The game embeds its existing typefaces and all required model, material and sound data. No package installation or build step is needed to play. Both WebGL 2 and WebGL 1 use the new presentation. A device without WebGL can still use the simpler Canvas fallback.

## Verification

Run the following from the repository with Playwright and Chromium available. Start the server in one terminal.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Run the checks in a second terminal.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
node tests/verify.cjs
node tests/bosses-modes.cjs
node tests/graphics-playthrough.cjs
git show d1b966c:index.html > /tmp/starfall-main.html
STARFALL_WIDTH=390 STARFALL_HEIGHT=844 STARFALL_WARMUP=120 STARFALL_FRAMES=600 \
  node tests/benchmark.cjs index.html /tmp/starfall-main.html
```

[Full verification log](verify.log)

The balance hashes and browser suite passed, including WebGL 1 fallback, context recovery, pooled GPU storage, control layouts, flight, jumps and stereo playback. The separate modes suite covered all five boss encounters and Boss Rush in both motion settings. The assisted 390 × 844 playthrough used the Play and Launch controls, steered, cleared the opening assault, paused and resumed, then destroyed the Void Mothership. It accelerated the simulation and enabled invulnerability for the test page.

The extracted game package launched through a loopback HTTP server with every outside request blocked. Both fonts loaded, the native WebGL 2 player rendered and tapping Play and Launch entered combat with no browser errors. The managed browser blocks direct file URLs.

### Frame timing

The seeded wave-five fight runs Eclipse, a level-five weapon, three drones and repeated explosions. Chromium used ANGLE SwiftShader software rendering on a two-CPU quota at 390 × 844, device scale 1, with the Ultra preset. Both runs submitted full source geometry. Ultra now drops extra supersampling under load. This test ended at 1× in the new build and 1.5× on main.

| Build | Frames after warmup | CPU work median / p95 | Browser frame interval median / p95 |
| --- | ---: | ---: | ---: |
| main (`d1b966c`) | 600 | 0.8 / 3.0 ms | 83.3 / 116.6 ms |
| Orbital Dynamics (`a11e5a6`) | 600 | 0.7 / 3.2 ms | 66.6 / 83.4 ms |

[Both benchmark logs](timing.txt) include the maximums and final render settings. The longer comparison ran the new build first with 120 warmup frames. An initial 90-frame check with main first and 30 warmup frames had more variance. Its median / p95 frame intervals were 83.3 / 116.7 ms for main and 66.8 / 166.6 ms for Orbital Dynamics. The benchmark predates the final warp camera and charge-label changes. It does not enter hyperspace or issue charge inputs.

CPU work includes simulation and render submission. Frame intervals measure browser animation callbacks and include time waiting on software rendering. Neither build reached the 16.7 ms budget for 60 fps here. A physical phone with GPU acceleration is still needed to assess the target in play.
