# STRADA · Passo Sera

**[Play Strada in your browser](https://strada-passo-sera.lexn8.chatgpt.site/)** · [Quick start](#development) · [Film notes](FILMS.md) · [MIT license](LICENSE)

[![Verona Corsa 6S driving through the forest in Strada](media/Strada.png)](https://strada-passo-sera.lexn8.chatgpt.site/)

One continuous mountain road, 9 km (5.6 mi) from Passo delle Aquile to the freight docks of Porto Stella. You can explore at your own pace, run a timed point-to-point drive with a ghost, or race five other cars. The solo game runs locally in the browser. The AI drivers use the same driving simulation. The online edition also has an invitation-only [private drive](#private-drive) for two people.

## First drive

Open the link above or double-click `play/Strada.html` in the offline edition. A current desktop browser with WebGL 2, graphics acceleration and gzip decompression is recommended. The first launch loads the landscape and compiles shaders. The gallery of five truck scenes closes as soon as the first frame is ready.

Choose a freight contract or **Free drive**, then press **W** to set off. Browser audio starts with an input. Press **Esc** for **Freight contracts**, **Change car**, **Route**, **Photo mode**, **Controls**, **Settings**, **Road race** and **Time trial**. Race and trial rules limit some actions after launch.

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake and reverse |
| A D / ← → | Steer |
| Space | Handbrake |
| Z / X | Shift down / up in Manual mode |
| C | Cycle chase, wide, hood, bumper and driver views |
| Q / E / B | Look left, right or behind |
| R | Recover and repair |
| T | Stop and uncouple the trailer. Reverse slowly until TRAILER shows COUPLE, then press T to lock the kingpin. |
| U | Switch between low and high gearbox ranges |
| J | Toggle the Jake Brake. Lift off the accelerator to engage it at speed. |
| O or WIP | Cycle Auto, Off, Intermittent, Low and High. Auto changes speed with the rain and finishes the last sweep after three dry seconds. |
| I or BEAM | Toggle high beams. Switching them off restores the low-beam setting. |
| Shift + I | Switch low beams between Auto and On. Auto lights the tunnel approach and switches off in daylight. |
| P | Toggle Autopilot in free drive. Steering, throttle or braking returns control to you. |
| M / Shift+M / N | Cycle FM stations through OFF / toggle sound / play next soundtrack track |
| H / F | Toggle instruments / fullscreen. Inside a fuel zone, F starts or stops refueling. |
| V | Open or close Photo mode |
| Esc | Pause or go back |

Once you’re driving forward, **Z** or **X** engages Manual. You can also select Manual under **Settings → Transmission**. In exterior views, the H-pattern above the speedometer shows the knob moving through neutral into gates 1–6 or reverse. Press **U** to switch ranges. High uses the same six gates for gears 7–12, so **3H** means ninth gear.

Cycle to the cab with **C** to see the dashboard lever and its moving range switch. The H-pattern stays hidden in the cab and in Auto. In Auto the lever moves between Drive, Neutral and Reverse and stays in Drive through forward gear changes.

A standard gamepad uses the left stick for steering, triggers for braking and acceleration, the right stick for looking around, the bottom face button for the handbrake and the top face button for the camera. The two bumpers shift gears with Paddles enabled. On a touch screen, drag the steering wheel horizontally while pressing the accelerator with the other thumb. You can slide from the accelerator onto the brake without lifting. **Settings → Touch** switches between thumb steering and two buttons, swaps the pedal side and adjusts steering travel, size and visibility. Landscape orientation leaves more room for the road.

**Photo mode** freezes the simulation. Use C for the chase, three-quarter, nose, driver, passenger, steering-wheel and centre-console cameras. Drag to reframe. Use the wheel or plus and minus to zoom. F changes aperture and G sets the focus target. Press Enter or choose **Save photo** to export a PNG.

### Freight deliveries

Choose the fragile 8,000 kg express load (€1,200), 18,000 kg timber (€2,400) or 30,000 kg turbine (€4,200). For the turbine, accelerate in gears 1–6 and use the Jake Brake during the haul. Watch the integrity bar under the route. Impacts, hard cornering and emergency stops reduce the condition bonus. Recovery keeps your load and its damage.

At Porto Stella, continue past the 9 km line until the HUD asks you to reverse. Hold **S** or the brake pedal to back into Bay 01. When the outline turns green, stop, press **T** or **TRAILER**, then drive into the illuminated Truck Parking space ahead. Stop below 1 km/h and switch off the engine with **Enter** or **ENGINE** to complete the delivery. Use the same control to restart after an early shutdown. The scorecard adds up to 25% of base pay for cargo condition and up to €500 for centring and straightening the trailer. Earnings accumulate in this browser's local storage. **Take next contract** returns to the selection screen for a fresh run from the pass.

### Fuel and upgrades

Solo drives share a fuel tank and the freight wallet in this browser. The tank starts full. Consumption scales with throttle, RPM and attached payload, with the range compressed for the 9 km route. The cab cluster and exterior HUD turn amber below 15%. At zero fuel the truck slows to about 18 km/h. **R** provides a tow and a 25% emergency reserve when empty.

Pull off to the right at **3.466 km** in the forest or **7.000 km** on the coast. Stop inside the green rectangle below 2 km/h, then press **F** or tap the refuel prompt. Diesel costs €1 per started 2% of tank capacity. Press again to stop or drive away. Filling stops automatically when the tank is full or the wallet is empty.

Open **GARAGE** from the contract screen to fill up before departure or buy upgrades. The 420 HP stock engine upgrades to 540 HP (€900) and then 750 HP V8 (€1,800). Heavy-duty air brakes (€700) respond faster and the retarder upgrade (€550) adds downhill braking. Each custom cab color costs €250 once. Switch between owned colors for free. Purchases and fitted paint persist across reloads. Races, time trials and private drives retain their original power and braking settings.

### Private drive

The public site is open for solo driving. A private host pass unlocks one invitation at a time. Anyone with the pass can act as the host, so keep the original file and its QR code private.

1. The host opens the pass on their own computer or scans its QR code with their phone. Choose a car and a starting region, then select **Create invitation**.
2. Share only the new invitation link or 12-character code with the other driver. That driver can open the link, scan the new QR code, or choose **Pause → Private drive** and enter the code. Select a car and **Request to join**.
3. Compare the four digits shown on both devices. The host selects **Start together** when they match. If someone unexpected requests the seat, cancel the invitation and make another.
4. **Regroup** moves your car behind the other driver. Pausing your car leaves your partner free to drive. **End private drive** closes the session for both drivers.

The two cars share the weather, lighting and road. Each driver chooses their own camera, controls, graphics and units. AI traffic and crash slow motion are off for this mode. The game uses a direct WebRTC connection when available, with Cloudflare STUN for connection discovery. Connection setup can reveal network addresses to the other driver. There is no voice chat. On networks that block the direct connection, the game switches to a slower same-origin relay.

The invitation lasts 15 minutes. A session expires after two hours from creation or two minutes without a heartbeat from either active seat. Refreshing the same tab can restore that seat while it is valid. When the page is hidden, the tab saves the last car snapshot in session storage. After a reload, the car restarts parked at the latest valid position from the tab or server. **Remember this device** saves the host pass in this browser. **Forget host pass** removes the saved copy from the current browser and tab.

The service stores one room record with hashed credentials, connection times, the four-digit check, encrypted connection offers and each car’s latest snapshot. It keeps no driving history. Leaving removes the record. An expired record is inaccessible and is overwritten by the next room.

### Garage

| Verona | Engine | Character |
| --- | --- | --- |
| Corsa 6S | Twin-turbo flat six | Broad torque and a traditional analogue cluster |
| Falco R | Naturally aspirated V10 | Fast shifts, high revs and a digital race instrument |
| Strale 82 | Turbocharged V6 | Light, rear-led handling and mechanical instruments |

Paint, wheels and trim are saved per car. New profiles start in mph. Use **Settings → View → Speed & distance** for km/h. The game stores preferences, previous times and a free-drive bookmark in the current browser profile. The public site and the local file can have different saves.

### Route

The top-left HUD names the landscape. Lighting, terrain and planting blend across 250 m centred on each boundary. The distance and progress bar track the entire drive to Porto Stella. Each landscape is also a timing sector.

| Distance | Region | Look for |
| --- | --- | --- |
| 0–2.25 km | High Alpine Pass | Snowy switchbacks, gondolas and the observatory |
| 2.25–4.5 km | Pine & Autumn Forest | Evergreens, copper maples, timber rails and a waterfall |
| 4.5–6.75 km | Terraced Valley & Canyon | Terracotta cliffs, cypresses and the ten-arch viaduct |
| 6.75–9 km | Coastal Highway & Harbor | Palms, open water and container cranes beside the last bridge |

The route menu lets you revisit locations. A clean time trial starts at the beginning. Hits and recovery cost time. In free drive, press **R** or tap the repair warning to recover. Each tyre has its own pressure, tread heat, abrasion and fatigue. A wheel-arch strike can rupture a tyre immediately. A smaller cut can start a leak and eventually tear the sidewall under load. A damaged tyre changes rolling resistance, grip and steering. The warning shows which wheel failed. Body panels, lights, glass and barriers react to contact. Damage is an approximation for real-time play.

### Performance

Use the top-right graphics button to cycle **Low**, **Medium** and **High**. The game starts on Medium and saves your choice. Low keeps soft contact shadows and wet highlights. Medium and High add mapped shadows and planar road reflections. Cab mirrors alternate each frame, giving each side 30 updates per second at 60 FPS. Exterior views skip both mirrors.

**Settings → Video → Graphics** also offers Auto, X-High and Ultra. Low and a 30 FPS limit can help on phones. Adaptive changes the internal shading resolution, shadow resolution and reflection workload during driving. The chosen road and forest distances stay in place. The display is reconstructed across frames. Parked views and photos return to the preset’s full budget. Disabling adaptive resolution holds that preset’s pixel budget while moving and can be much slower.

On smaller touchscreens, Auto and Low cap the main render at 1.28 and 0.96 megapixels respectively. Supported browsers also load smaller versions of sky, building and distant landscape textures into graphics memory at these two settings. Road markings, signs, dashboard instruments and car textures keep their original detail. The download size stays the same. Switching to Medium or higher restores the larger textures progressively.

The frame rate display measures presented game frames during motion. It can show a dash when stopped. Leave the frame limit at 60 or above to test 60 Hz. Other GPU applications, the weather, the camera and power settings affect the result. The films use a fixed simulation step. Measure performance in the game on your own device.

## Development

The source archive includes the runtime files, original editable Blender projects, procedural geometry and sound scripts, tests and film tools. It omits generated builds, dependencies, temporary captures and external music files. The game already includes its own two playable tracks.

Use Node.js 22.22 or a compatible recent Node.js release. Run these commands from the extracted project root. On Windows PowerShell, `npm.cmd` also works.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Run `npm run build` to create the static website in `dist/`. Run `npm run portable` to build the standalone HTML file in `play/`. That file embeds all geometry, surfaces, music, gallery images and executable code. It can be copied to another computer as a single file.

```sh
npm test
npm run verify:route
node tools/check-biomes.mjs
npm run verify:portable
node tools/check-canopy.mjs
node tools/check-signs.mjs long
node tools/check-audio.mjs --quick
```

`npm run verify:shaders` requires the Khronos `glslangValidator` executable on PATH or in `GLSLANG_VALIDATOR`. The optional browser checks use the installed Google Chrome and Playwright. `node tools/drive-check.mjs` tests the offline version silently. Set `WEBSITE` to a game URL to check a hosted build instead.

After `npm run build`, `node tools/check-biomes.mjs` serves the production build locally and checks the HUD, linked WebGL programs and console. It measures six short autopilot runs at a 1280 × 720 viewport with adaptive resolution. Set `BROWSER_CHANNEL=msedge` to use Edge or `QUALITY=1` to test Low.

Run `node tools/check-truck-systems.mjs` against the same build to check both wiper views, rain sensing, manual controls and all ten tunnels. Run `node --test tests/truck-systems.test.js` for blade clearance and sensor timing checks.

### Road traffic

Both directions draw from five equally likely bodies. Compact hatchbacks, family sedans, SUVs and delivery vans make up 80% of spawns. Rigid box trucks account for the remaining 20% and allow more space for braking. Race entrants and time-trial ghosts have separate models.

`node --test tests/fleet.test.js` checks the mix, lane tracking, wheel sizes and lamp placement. After building, run `node tools/check-traffic.mjs` to sample the browser spawner and inspect shared meshes and lights in daylight, a tunnel and a rain front.

### Running a private server

The portable file and a plain static host support solo play. To exercise multiplayer on one development machine, run the following after `npm ci`.

```sh
npm run build
node tools/drive-preview.mjs
```

Open the temporary host URL printed in your terminal, then use a second browser profile for the invitation. The preview listens on the loopback interface and uses an in-memory SQLite database. Closing it clears test credentials. The checks below each start an isolated preview with disposable credentials. Run them one at a time after the build with Chrome installed. The interface and two-driver checks use hardware-accelerated WebGL.

```sh
# Seat admission, third-player rejection, network interruption and recovery
node tools/check-link.mjs
# Phone and desktop menus, audio sliders, touch layout and QR code size
node tools/check-interface.mjs
# Manual invitation entry, same-model cars, high-DPI phone, collision and repair
node tools/check-duo.mjs --same --code --retina --reload-host --impact
# Server relay without WebRTC, reload during play, impact and tyre damage
node tools/check-duo.mjs --relay --reload --impact
```

For a separate deployment, serve `dist/` and the Worker in `server/index.js` from the same HTTPS origin. Bind the asset service as `ASSETS` and a D1 database as `DB`. Apply `server/drizzle/0000_private_drive.sql` once. Generate your own private launcher with `node tools/host-access.mjs https://your-site.example`. The command creates `STRADA-Privat.html` in your home directory and prints the digest for the server secret `STRADA_HOST_SHA256`. Keep the launcher outside the repository and deployment. Changing that secret invalidates the old host pass. Existing sessions keep their own seat credentials until closed or expired.

The shipped Sites deployment uses the same content with an additional lossless geometry packing step. `tools/site-static.mjs` expects a separately initialized Sites checkout. `tools/check-site.mjs` verifies unpacked model and asset hashes against `dist/`. A standard static web server can use the regular `dist/` output directly.

### Editing the world

- `art/Verona.blend` contains the three player cars. `art/Lampglass.blend` holds the lamp optics. `art/Cockpits.blend` contains the three interiors. The corresponding Python scripts construct meshes in metres. Blender 5.2 was used to generate them.
- `src/route.js` defines the road and terrain. A landscape worker streams 80 m packets. `src/renderer.js` coordinates light, road reflections, cabin mirrors and camera views. `src/fidelity.js` defines the six presets.
- `src/drive.js` advances the simulation. `src/damage-core.js` computes panel deformation. `src/contact-trails.js` follows tyre contact positions. `src/engine.js` connects the real-time synthesizers to the AudioWorklet.
- `src/instrument-type.js` holds the original vector legends. `src/cockpit-dials.js` draws the working instruments. `public/loading/` contains the five freight scenes rendered by `tools/gallery.mjs`.
- Regenerate affected terrain tables with `node tools/crinale.mjs`, `node tools/riva.mjs` and `node tools/relief.mjs` after changing the route. Recheck pre-positioned props and bridges.
- Scripts in `art/` include tool requirements. Some surface and music generators use a separate Python environment with NumPy, Pillow, SciPy, Numba, ModernGL or FFmpeg. They are unnecessary for playing or building from the included assets.

To regenerate the cabins, run the following in a working copy. These commands recreate the editable scene and runtime export from the scripts, replacing manual edits to those outputs.

```sh
node tools/cockpit-layout.mjs
blender -b --factory-startup --threads 1 --python-exit-code 1 --python art/cockpit.py --
```

## Films

The 40-second trailer uses all three cars, race cameras, a staged guardrail impact driven by the collision solver, the mountain pass and the final coastal road. The revised 30-second Falco cut has its own soundtrack. See [Film workflow](FILMS.md) for reproduction and credits. Include the relevant music credit and links when posting either film.

## License

The game code, original assets, procedural generators and Blender scenes are released under the [MIT license](LICENSE). The two separately licensed film tracks are not bundled. See [FILMS.md](FILMS.md) for the corresponding credits and links.

Three.js and other libraries retain their own licences. The source kit includes [Three.js](THREE-LICENSE.txt) and [QR Code Generator](QR-LICENSE.txt) licence notices. The offline HTML and hosted edition include both notices.
