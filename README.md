# Smart Darts

A mobile-first progressive web app for manual photo scoring and experimental live scoring with a mounted phone.

## Live camera

Open the game over HTTPS or localhost. Select Live and Start camera. Mount the phone securely outside the throwing path with the whole board visible. Tap the outer double ring at 20, 6, 3 and 11 in order. With the board clear, select Board ready and wait for Watching.

Throw one dart at a time. Wait for a score or review prompt before the next throw. Tap the actual entry point on a frozen frame, accept the estimate, record a miss or ignore a false alarm. Use Throw missed by camera for undetected darts. Switching to Keypad stops the camera. Verify the total and confirm the turn, then remove darts and select Board ready again.

The detector compares settled frames locally. It estimates the tip from the narrow end of a changed shape. Shadows, overlapping darts, camera shake, lighting and perspective can cause missed or incorrect scores. Recalibrate if the phone moves. Backgrounding the app stops video.

## Run locally

Requires Node.js (for tests) and Python 3 (for the small development web server).

```sh
npm test
npm start
```

Open http://localhost:8080. For a physical iPhone, use the HTTPS GitHub Pages deployment instead of a plain HTTP local network address.

## Deploy using GitHub Pages

1. Open the repository's **Settings → Pages**.
2. Under Build and deployment, select **Deploy from a branch**.
3. Choose `main`, then `/ (root)`, and click **Save**.
4. Open the published HTTPS address shown in Pages. Updates to `main` will deploy automatically.
5. On iPhone, open the address in Safari. Tap **Share → Add to Home Screen**, then **Add**.

The repository need not use npm or GitHub Actions to deploy: all app files are directly servable. The service worker caches the app after the first successful load for offline use. The camera/photo picker depends on the browser and device permissions.

## What version 0.1 supports

- Eight game modes: 301/501/701, Cricket, Around the Clock, Shanghai, Killer and Count-Up.
- Unique, case-insensitive player names, local saved profiles, returning-player selection.
- Configurable X01 single/double-in and single/double/master-out, best-of legs.
- Dart-by-dart entry via photo, virtual board or numeric keypad. Confirm and reorder darts before scoring.
- Resume an unfinished match, undo the most recent turn, see prior match results.
- Derived statistics: wins, win rate, legs, X01 three-dart average, best turn and checkout, 180s, 100+ turns, busts, hit counts, match history, head-to-head records.
- Backup and restore profiles and completed matches as JSON.

### Photo scoring workflow

1. Before throwing, optionally capture an empty-board reference.
2. After each player's turn, take a photo of the whole board, keeping it as front-on as practical.
3. Tap the outer edge of the double ring at the center line of 20 (top), 6 (right), 3 (bottom) and 11 (left), in that order. The four points calculate a perspective transform.
4. Tap the **actual metal tip entry point** of each dart, in throwing order. The scoring rings and sectors are calculated from those transformed coordinates. If a dart missed, enter Miss; for a bounce-out, count a miss even if the dart never appears in the picture.
5. Check every dart, reorder if necessary, and confirm.
6. If visual detection is uncertain (dart tips obscured, heavy shadows, edge of a wire), use the keypad instead.

**Automatic recognition is experimental**, not validated on real dartboard images. After a calibrated empty-board reference, the app can suggest possible tip positions by comparing a calibrated current photo against the reference. The candidate locations may be wrong or incomplete. Review, correct, confirm manually. The app does not infer the order of throws from a single photo.

Camera photos and references are processed on-device and are not uploaded or saved in match history. A fresh reference is needed after reload. The captured image is displayed at a mobile-friendly resolution; use a clear, close photo for calibration and tip accuracy.

## Rules and variants

- X01: applied per ordered dart, stop immediately on checkout or bust. A bust restores both the turn-start remainder and opened status; double/master-out cannot leave 1. Inner bull counts as double 25. Three-dart average = 3 × credited X01 points / recorded X01 darts, including bust darts.
- Cricket: standard points version, 15–20 and bull; extras beyond three marks score while any opponent is still open; equal or exceed opposing scores to win.
- Around the Clock: 1–20 in order, single/double/triple each advance one target.
- Shanghai: seven rounds, score only the round number; single, double and triple of that target in one turn is an immediate win.
- Killer: 3 lives, distinct numbers automatically assigned 1–20, own double activates Killer, other players' doubles remove one life per hit. Last living player wins.
- Count-Up: configurable five, eight, ten or twenty rounds. High score wins. Shanghai and Count-Up record tied leaders as a completed draw; the app does not play an automatic tiebreaker.
- Legs: first to a majority of selected best-of legs wins. A tied Shanghai/Count-Up leg ends the match as a recorded draw (explicit prototype variant).
- Fixed player order across legs. Order is the list in game setup.

Rules vary by club and pub. These are the specifically implemented variants; review them before competitive play.

## Architecture

- `src/board.js`: standard dartboard dimensions, ring classification, homography, interactive board.
- `src/rules.js`: deterministic game engine, checkout calculations.
- `src/storage.js`: player registry, durable local data, match archive and stats.
- `src/vision.js`: experimental empty-board/current-photo comparison.
- `src/app.js`: mobile UI, photo workflow, game orchestration.
- `tests/core.test.js`: scoring, game, geometry, storage and vision tests.
- `docs/ROADMAP.md`: proposed next development phases.

This is an original, dependency-free HTML/CSS/JavaScript project. Local storage survives normal reloads but can be cleared by browser settings. **Unique names are enforced on this device only.** Cross-device synchronization and centralized player accounts are not connected in version 0.1. Export regularly.
