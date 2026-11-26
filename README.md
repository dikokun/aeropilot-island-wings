# AeroPilot 3D: Island Wings

A complete 3D flight simulator that runs in the browser with no build step
and no network: open `game/index.html` (or `node serve.ts`) and fly.

Command a twin-engine regional turboprop across a tropical archipelago.
Take off from Emerald Bay (RWY 09), thread six sky rings over volcanic
islands, and land on Coral Atoll (RWY 27) — or chase ten gates against the
clock in the timed slalom, or explore freely in the sandbox.

## What's inside

- **Flight model** — throttle/RPM spool, gear and brake drag, ground
  steering and rotation, banked coordinated turns, a stall model with
  warnings, and full landing evaluation (sink rate, bank, gear state).
- **World** — two airports with painted runways, PAPI lights, towers and
  hangars; six scenic islands with lighthouses; drifting clouds; a
  shimmering ocean. All textures are painted procedurally at runtime.
- **Glass cockpit HUD** — airspeed/altitude/vertical-speed tapes, heading
  compass with waypoint bug, artificial horizon, projected waypoint
  marker, stall/sink/gear warning banners, and a live mini radar.
- **Cameras** — dynamic chase (speed-sensitive FOV), cockpit, and a
  drag-orbit inspection view.
- **Sound** — a fully synthesized Web Audio soundscape: turboprop drone
  and wind rush that track the flight model, ring chimes, gear servo,
  warning beeps, touchdown and crash voices. No audio files.
- **Controls** — keyboard (W/S pitch, A/D roll, Shift/Ctrl throttle,
  G gear, B brakes, C camera, M mouse yoke, I invert pitch, Q/E rudder),
  a mouse yoke mode, and a draggable on-screen throttle for touch.

## Layout

- `game/index.html` — markup for HUD, menu and debrief overlays
- `game/src/` — the game modules: audio, textures, state, world, effects,
  terrain, missions, physics, view, input, main loop
- `game/vendor/` — three.js r128 and the Tailwind runtime, vendored so the
  game works offline
- `main.ts` — the hand-in program that assembles the scored dossier
