# Tsagaan Sar

A browser game about hosting guests during Tsagaan Sar. Welcome three groups,
serve milk tea and buuz, and wash dishes before guests leave. Fulfill **3, 5,
and 8 service requests** across the three visits to win. The player automatically
walks to her seat when the run ends.

## Run the game

**No API keys, account, environment variables, database, or backend are needed.**
The game engine and generated assets are included in this repository.

1. Download the repository using **Code → Download ZIP** on GitHub, then extract
   it, or clone it with Git.
2. Keep `index.html`, `main.js`, `audio.js`, `vendor/`, and `assets/` together.
3. Open `index.html` in a current desktop browser such as Chrome, Firefox, Edge,
   or Safari. Click **Start the day**.

Opening `index.html` directly requires **only a browser**. You do not need to run
`npm install` or build anything to play the checked-in version.

### Run through a local web server

If you prefer a local URL, install **Python 3.10 or newer** from
[python.org/downloads](https://www.python.org/downloads/). On Windows, enable the
installer's option to add Python to PATH.

Open a terminal in the extracted project folder—the folder containing
`index.html` and `package.json`—and run:

**macOS / Linux:**

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

**Windows PowerShell:**

```powershell
py -3 -m http.server 8765 --bind 127.0.0.1
```

Visit **http://127.0.0.1:8765/** in your browser and click **Start the day**.
Leave the terminal running while you play. Press **Ctrl+C** to stop the server.
This server serves static files; the game still runs in your browser.

## Controls and goals

| Action | Control |
| --- | --- |
| Move | WASD or arrow keys |
| Greet, collect food, serve, pick up dishes, or wash | E when nearby |
| Set aside the last carried food item | Q |
| Pause / resume | P or the Pause button |
| Mute / unmute | M or the Sound button |

Click the game canvas if movement keys are not responding.

- Press E at the doorway to perform a short zolgoh greeting with each guest.
  Guests face the player sideways during the gesture and take their seats afterward. Gameplay countdowns freeze during the
  gesture, and any carried items are preserved.
- Carry up to two items. The empty hand slots show available capacity.
- The dombo and steamer refill automatically in ten-second batches. Their
  circular timers appear only while refilling.
- Serve matching requests before their patience bars empty. Dirty dishes have
  a pickup deadline; after collection, wash them at the sink before the visit
  ends. Picking up dishes triggers the guest’s happy reaction; washing has no
  separate countdown or guest reaction.
- Tea, buuz, refills, and completed dish washing each count once toward the
  visit goal. Greetings do not count. There is no money or tipping system.
- Falling short of a visit's goal loses the run. Reach all three goals to win.
  Use **Try again** or **Play again** to start a new day.

## Audio

The game includes an original synthesized pentatonic melody with plucked and
sustained string-like tones. Quiet effects accompany door knocks, zolgoh,
ceramic pickups, tea serving, dish washing, footsteps, refill completion, and
win/loss outcomes. The music softens as the day becomes night.

Audio starts after clicking **Start the day**, as required by browser autoplay
rules. Use **M** or the **Sound** button to mute everything; the preference is
remembered when browser storage is available. Pausing the game or hiding the
browser tab suspends audio. Music stops at the ending, leaving the result cue
and the player’s final footsteps. Restarting clears old sounds and starts one
fresh music loop with the new day.

Audio uses the browser’s Web Audio API. No audio downloads, additional packages,
API keys, microphone permissions, or setup are needed. The game remains playable
in a browser without Web Audio support.

## Develop or rebuild assets

This section is only needed after changing source artwork, or if the generated
asset files are missing. Editing `main.js` or `index.html` only requires a browser
reload.

Install:

- **Node.js 22 LTS or newer**, including npm, from
  [nodejs.org](https://nodejs.org/). The Sharp dependency requires Node 20.9 or newer.
- **Python 3.10 or newer** from [python.org](https://www.python.org/downloads/).
- **Pillow**, installed into a Python virtual environment with the commands below.

Run all commands from the folder containing `package.json`.

**macOS / Linux:**

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install Pillow
npm ci
npm run build:assets
```

Keep the virtual environment activated when running `npm run build:assets`;
that command invokes `python3 scripts/build_assets.py`.

**Windows PowerShell:**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install Pillow
npm ci
.\.venv\Scripts\python.exe scripts\build_assets.py
```

The Windows commands use the virtual environment's Python directly, so you do
not need to change PowerShell's script execution policy. The Python builder
calls `node scripts/render_svgs.cjs`, which uses the Sharp package installed by
`npm ci`.

The build regenerates `assets/generated/` and these browser-ready files:

- `assets/backgrounds/tsagaan-sar-apartment-data.js`
- `assets/backgrounds/tsagaan-sar-sprites-data.js`

The game uses `assets/backgrounds/apartment.svg` for the vector interior and
`assets/backgrounds/skyline.svg` for the independently animated window views.
The skyline moves from daylight through dusk to night as visits progress;
pausing and zolgoh freeze its progression. It finishes at night on either outcome
and resets to daylight for a new run.

Edit those SVGs and run the normal asset build to update the game. The original
`assets/backgrounds/apartment.png` is retained as a reference. To vector-trace
that PNG again and regenerate both SVGs, run the following **before** rebuilding
assets. This overwrites edits to the two SVG files.

**macOS / Linux, with the virtual environment activated:**

```sh
npm run build:backgrounds
npm run build:assets
```

**Windows PowerShell:**

```powershell
.\.venv\Scripts\python.exe scripts\build_backgrounds.py
.\.venv\Scripts\python.exe scripts\build_assets.py
```

The apartment SVG preserves the pixel-art style using native colored paths,
transparent window cutouts and the original bedroom doorframe. Skyline artwork
extends three pixels under the frame to cover scaled and blended pane edges. The bedroom is
walkable through this doorway; separate SVG foregrounds let the player pass
behind the frame, bed, wardrobe, and kitchen counter. Background regeneration
also regenerates these doorway and foreground layers. The skyline SVG provides `sky-day`, `sky-dusk`, and
`sky-night` groups, plus stars and building lights. It is aligned to the same
688×384 coordinate system as the room.

Reload the browser after rebuilding. Commit the generated files along with
changed source artwork so someone else can play without building assets.

To refresh the bedroom doorway and foregrounds from the current apartment SVG,
run `npm run build:bedroom` (macOS/Linux with the virtual environment activated)
or `.\.venv\Scripts\python.exe scripts\build_bedroom.py` (Windows), then rebuild
assets. This restores the original PNG frame and refreshes five foreground SVG files
while retaining the rest of the apartment vector artwork. Frame foreground
pixels are copied at their original coordinates, without new trim or a lintel.

### Guest profile artwork

Each guest has an editable `guest-0N-idle-right.svg` in their `idle/` folder.
The profiles use the existing standing side pose and side-facing heads as
references, retaining each guest’s outfit colors and age details. Zolgoh mirrors
these profiles to face the player on the left. Normal asset builds read these
SVG files directly.

To regenerate all four right-profile source SVGs from the reference art, run
`npm run build:guest-profiles` on macOS/Linux with the virtual environment
activated, or `.\.venv\Scripts\python.exe scripts\build_guest_profiles.py` on
Windows. Then rebuild assets. Regeneration overwrites edits to the four source
profile files.

### Run the smoke tests

After the development setup above (`npm ci` installs Sharp for the window-rendering checks), run:

```sh
node tests/game-smoke.cjs
node tests/audio-smoke.cjs
node tests/window-coverage.cjs
```

The tests check gameplay logic, goals and outcomes, collision routes, carrying,
request and refill timers, reactions, the zolgoh greeting animation, the
automatic walk to the seat, and skyline progression.
The audio checks cover unlocking, loop scheduling, effect playback, mute, pause,
hidden tabs, restart, and unavailable audio support. Window-rendering checks
verify complete skyline coverage at five display sizes in day, dusk, and night. All tests run without a
server; gameplay checks use the checked-in generated assets.

## Project files

| Path | Purpose |
| --- | --- |
| `index.html` | Game page and interface styling |
| `main.js` | Gameplay, movement, collision, timers, and outcomes |
| `audio.js` | Original browser-synthesized soundtrack and sound effects |
| `vendor/kaboom.js` | Locally bundled game engine; required to play |
| `assets/` | Source artwork, vector apartment and skyline, and generated browser-ready assets |
| `scripts/` | Asset builder and SVG rendering helper |
| `tests/game-smoke.cjs` | Automated gameplay smoke checks |
| `tests/audio-smoke.cjs` | Automated audio behavior checks |
| `tests/window-coverage.cjs` | Skyline coverage at different display sizes |
| `TSAGAAN_SAR_GAME_BRIEF.md` | Game design and mechanics |

## Troubleshooting

- **The server shows a file listing instead of the game:** stop it with Ctrl+C,
  change to the folder containing `index.html`, and run the server command again.
- **Port 8765 is already in use:** replace `8765` with `8766` in the command and
  visit `http://127.0.0.1:8766/`.
- **Python or Node is not found:** install the required program, then close and
  reopen your terminal so it picks up the updated PATH.
- **The asset builder reports `No module named PIL`:** install Pillow using the
  virtual environment commands above and run the builder with that environment.
- **Creating a virtual environment fails on Debian/Ubuntu:** install the Python
  support packages with `sudo apt install python3-venv python3-pip`, then retry
  the setup commands.
- **The asset builder reports a Sharp error:** run `npm ci` from the project
  folder, confirm your Node version with `node --version`, and rebuild.
- **The game is blank or artwork is missing:** verify that `vendor/kaboom.js`
  and both generated `*-data.js` files are present. If necessary, follow the
  rebuild instructions. Check the browser's developer console for missing files.
- **No sound:** click **Start the day**, make sure the Sound button says **On**,
  and check the browser tab and system volume are not muted. Audio does not
  autoplay on initial page load.
- **Changes do not appear:** hard-reload the page (Ctrl+Shift+R on Windows/Linux
  or Cmd+Shift+R on macOS). Rebuild first if you changed source artwork.

## Publish on GitHub Pages

If `index.html` is at the repository root, open **Settings → Pages**, choose
**Deploy from a branch**, and select your branch and **/(root)**. Open the site
URL GitHub provides after deployment completes. A nested project folder needs
to be moved into the configured publishing folder or published with a custom
workflow.

Include `vendor/` and the generated files in `assets/`. You do not need to publish
`node_modules/` or `.venv/`. No build service, API key, or server-side setup is
required for GitHub Pages.
