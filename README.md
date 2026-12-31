# TRUCK SIMULATOR — Heavy Haul Edition

![An articulated truck crossing a rain-slick alpine viaduct in Truck Simulator](public/preview.png)

Take a loaded semi from Alpine switchbacks to the freight docks of Porto Stella. Manage your gears and downhill speed, keep the load intact, and finish the job by docking the trailer and shutting down the tractor. The 9 km route runs in your browser and supports keyboard, gamepad, and touch controls.

## Key Features

### Truck and trailer

- **12-speed transmission.** Choose the automated manual or shift through six gates in two ranges. Low covers gears 1–6 and High covers 7–12. The same gate serves both ranges, so 3H is ninth gear.
- **Heavy-vehicle controls.** Manage the air brakes, use the Jake brake to slow the rig while coasting, and select one of three retarder stages for descents. Lock the differential for better traction on slippery roads.
- **Articulated freight.** The trailer pivots at the fifth wheel and can be left parked. To reconnect it, reverse slowly until the coupling prompt appears, then press **T**. Use **Enter** to start or stop the engine. Stop the tractor before switching it off.
- **European cab-over inspired interior.** Read gear, air pressure, fuel, and speed from the dashboard. The cab has side mirrors, working controls, rain-sensitive automatic wipers, and low beams that come on near tunnel entrances. Manual wiper and headlamp settings are available.

### Route and deliveries

| Distance | Region | Landmarks |
| --- | --- | --- |
| 0–2.25 km | High Alpine Pass | Snowy switchbacks, the gondola lift, and alpine viaduct |
| 2.25–4.5 km | Pine & Autumn Forest | Timber barriers, waterfall, and the forest fuel stop |
| 4.5–6.75 km | Terraced Valley & Canyon | Hillside terraces and an arched viaduct |
| 6.75–9 km | Coastal Highway & Harbor | Coastal fuel stop, bridges, and the Porto Stella docks |

| Contract | Cargo | Base pay |
| --- | ---: | ---: |
| Light Express Freight | 8 t | €1,200 |
| Alpine Timber Load | 18 t | €2,400 |
| Heavy Industrial Turbine | 30 t | €4,200 |

Cargo condition and docking accuracy add to the payout. For the turbine, accelerate in Low range and engage the Jake brake while coasting above 10 km/h at least once. Turn right into Porto Stella Harbor Freight Terminal just before the 9 km finish. Pull past **BAY 01**, reverse into the marked space, stop and press **T** to uncouple. Drive across the yard to the cyan **Truck Parking** slot. Stop inside the lines and press **E** or **Enter** to switch off the engine and complete the delivery.

Refuel at **3.466 km** or **7.000 km**. Stop in the green zone below 2 km/h and press **F** to operate the pump. Diesel costs €1 per started 2% of tank capacity. The garage also offers refueling, engine tunes, heavy-duty air brakes, a stronger retarder, and cab paint. Fuel, earnings, and upgrades are stored in the browser.

### Driving, graphics, and radio

- **Drive your way.** Free drive lets you explore with two-way traffic and optional autopilot. Manual driving input returns control to you. Autopilot is disabled in timed events and disengages before final freight docking. Time trial offers ghosts, Road race adds AI opponents, and the optional online service supports invitation-only two-player drives.
- **See the whole rig.** Cycle through chase, wide, hood, bumper, and cab cameras. Photo mode freezes the scene for exterior or cabin shots and exports PNGs. Weather affects grip and visibility, while incidents can damage tyres, bodywork, and lights.
- **Tune the rendering.** Select Auto, Low, Medium, High, X-High, or Ultra, with adaptive resolution and a live FPS display. High uses 8× asphalt anisotropy, ACES Filmic tone mapping, and detailed shadows. Low and Medium use simplified chase-camera wheels and staggered reflection updates.
- **Indian highway FM radio.** Press **M** to tune through 91.1 Desi Highway, 98.3 GT Road Bhangra, 104.0 Retro Nights, 94.2 Alpine Lo-Fi, and Off. The in-game stations are synthesized locally in the browser.

## Controls & Settings

| Keyboard | Action |
| --- | --- |
| **W / ↑**, **S / ↓** | Accelerate, or brake and hold to reverse from a stop |
| **A / ←**, **D / →** | Steer left or right |
| **Space** | Parking brake |
| **Z**, **X** | Downshift or upshift. These keys engage Manual after you start driving forward. |
| **U** | Switch Low and High ranges |
| **J**, **K**, **L** | Toggle the Jake brake, cycle retarder stages 0–3, and toggle differential lock |
| **T**, **E / Enter** | Couple or uncouple the trailer, and start or stop the engine at rest |
| **O** | Cycle wipers through Auto, Off, Intermittent, Low, and High |
| **I**, **Shift + I** | Toggle high beams, and switch low beams between Auto and On |
| **Comma**, **Period**, **Y**, **G** | Left signal, right signal, hazards, and hold for the air horn |
| **P**, **R** | Toggle autopilot, and recover or repair the truck |
| **C**, **Q / Shift+E / B** | Change camera, and look left, right, or behind. E also looks right while moving. |
| **H**, **V**, **Esc** | Toggle the HUD, open or close Photo mode, and pause or go back |
| **F** | Start or stop refueling in a fuel zone, or toggle fullscreen elsewhere |
| **M**, **Shift + M**, **N** | Cycle FM stations, toggle sound, and play the next soundtrack track |

| Settings tab | Options |
| --- | --- |
| **Driving** | Auto or Manual 12-speed, Tour or Sport handling, road traffic, time-trial rival, crash camera, and controller vibration |
| **Video** | Graphics preset, adaptive resolution, 30 FPS, 60 FPS, display refresh, motion blur, Show FPS, and fullscreen |
| **View** | Camera, driving gloves, lighting, weather, standard or minimal instruments, and mph or km/h |
| **Audio** | Sound toggle, engine and road volume, music and FM volume, and soundtrack selection |
| **Touch** | Slider or buttons for steering, steering travel, pedal side, control size, and contrast |

On a standard gamepad, use the left stick to steer, the triggers to brake and accelerate, and the right stick to look around. In Manual, use the bumpers to shift. In Photo mode, drag to frame the shot, use **C** to change view, **F** for aperture, **G** for focus, and **Enter** to save.

## Quick Start

Use Node.js 22.12 or later on a supported release line and a current browser with WebGL 2 and hardware acceleration. From the repository root, install the dependencies and start the development server.

~~~sh
npm install
npm run dev
~~~

Open the local address printed by Vite. To create the production build in the dist directory, run the following.

~~~sh
npm run build
~~~

### Cloudflare Pages from GitHub

Connect the repository's `main` branch with the repository root as the build directory. Use `npm run build` and publish `dist`. The build includes the Draco decoder from Three.js alongside the game.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Pages build environment for production and any previews that need global data. Git excludes `.env.local`. Redeploy after changing these variables. After signing in at `/#/admin` or `/?admin=1`, check that both events and comments show **Supabase**.

### Game portal and public Driver Log

Select **Play Truck Simulator** to start and **Expand** or **F11** to enlarge the stage. **Back to page** pauses the game and unlocks scrolling. The standalone game at `game.html` also powers the offline build.

For global comments, run [supabase/comments.sql](supabase/comments.sql) in the project’s SQL Editor. This lets visitors read all existing driver notes, add notes and receive live updates. Only use a table intended for public comments.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a root `.env.local` file or your build environment. Use the project’s public URL and publishable or anonymous key. Never put a secret or service-role key in a Vite client variable. Restart Vite or rebuild after changing these values.

With no configuration or an unavailable initial feed, notes stay on the device and never post automatically. The form limits notes to 500 characters, waits 15 seconds between submissions and rejects immediate duplicates. These browser controls only apply to the form.

The dashboard reads all comments in pages and uses the existing Supabase `reply_to_comment(target_id, reply_text)` RPC. It must update `admin_reply` and `replied_at` on the matching row. The schema script adds these columns and leaves the project-specific RPC and its permissions intact. The dashboard login only gates the UI. If the RPC accepts anonymous writes, anyone with the public key can publish a developer reply. Enforce developer authorization on the server for trusted replies.

Offline, the dashboard can use its last cached comment list. Replies to global comments stay on the device until you select **Send Reply** again while online. Replies to local notes stay local.

### Portal analytics

Run [supabase/analytics.sql](supabase/analytics.sql) once in the same Supabase SQL Editor. It creates the event table and the `portal_analytics` function for all-time totals. The anonymous client can insert events and request aggregate counts. Individual events are private. No service key is needed in the browser.

Open the portal with `#/admin`, `//#/admin` or `?admin=1`. Changing the hash to include `admin` also opens the dashboard without a refresh. The dashboard uses `VITE_ADMIN_USER` and `VITE_ADMIN_PASS`, with built-in defaults when unset. Rebuild after changing the variables. The sign-in flag lasts for the tab session. **This is a client-side UI gate.** The browser checks a salted password verifier and requires HTTPS or localhost for login. Anyone with the public API key can query the totals or submit events. Use server-side authentication and authorization before relying on confidential data or trusted counts.

- A visit is one tab session, including reloads. Opening the admin route directly adds no visit. The player split counts each session once, even after multiple launches. Playtime counts complete 30-second intervals of active embedded gameplay. The dashboard shows averages across all visitors and across players.
- A QR view is counted the first time at least half the QR is visible on a page. Tip clicks are self-reported. Log each verified UPI payment manually. This counter stays in the current browser.
- Offline events queue in local storage and retry when the connection returns, on subsequent visits or events, and on dashboard refresh. When unavailable, global metrics and comments independently fall back to this browser’s data. The dashboard identifies each source.

Run `node tools/check-admin.mjs` for the mocked browser checks. As with `tools/check-driver-log.mjs`, set `BROWSER_CHANNEL` if using a browser other than Edge.

## MIT License & Attribution

TRUCK SIMULATOR — Heavy Haul Edition builds on Leon Lin’s open-source [STRADA — Passo Sera](https://github.com/Leonxlnx/Strada). The original copyright is **Copyright (c) 2026 Leonxlnx and Strada contributors**.

The [MIT License](LICENSE) permits use, modification, and redistribution, including commercial use, provided copies or substantial portions carry the copyright and permission notices. The software is provided as is, without warranty. See the separate MIT notices for [Three.js](THREE-LICENSE.txt) and [QR Code Generator](QR-LICENSE.txt).
