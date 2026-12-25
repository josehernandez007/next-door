# Next Door

A 3D first-person stealth game inspired by Hello Neighbor. You sneak into a neighbor's house, hide in closets, find the key, and unlock the basement, without getting caught. "Next Door" is a working title and can be renamed anytime.

It runs **fully offline**: no sign-in, no server, no database. The same code runs in a web browser on your Mac and as an iPhone app (through [Capacitor](https://capacitorjs.com/)).

Houses, neighbors, and Easter eggs are kept in simple data files under `src/game/houses/`, so adding a new house, a different neighbor, or a hidden Easter egg later is mostly a matter of adding or editing one file.

## Roadmap (5 splits)

Each split is playable, so you can test it before the next one starts.

1. **House #1 and movement** — walk around the yard and inside a small house (living room, kitchen, bedroom), open doors, crouch, and hide in closets. Mac and iPhone controls.
2. **The Neighbor** — one patrolling neighbor who spots you, chases you, and gives up if you hide in time.
3. **Key and goal** — pick up a hidden key, unlock the basement door, and win or get caught.
4. **Expandable system + first Easter egg** — a clean plug-in format so adding new houses, different neighbor personalities, and secret Easter eggs is easy.
5. **Polish and iPhone tuning** — spookier lighting, sound cues like footsteps and door creaks, and smooth iPhone controls.

## Set up your Mac (one time)

1. Install **Node.js** (the LTS version) from [nodejs.org](https://nodejs.org/), if you have not already.
2. In [GitHub Desktop](https://desktop.github.com/), use File > Clone Repository and pick **next-door**. Then click **Open in Visual Studio Code**.
3. In VS Code, open Terminal > New Terminal and run:

```bash
npm install
```

## Play it in your browser while you edit

```bash
npm run dev
```

Open <http://localhost:8080> in Safari (if that port is busy, use the `Local:` address the terminal prints). Every time you save a file in VS Code, the page updates. Press `Ctrl+C` in the terminal to stop.

## Run it on an iPhone (simulator or your own phone)

```bash
npm run ios:sync   # builds the game into www/ and copies it into the iOS app
npm run ios:open   # opens the iOS project in Xcode
```

The `ios/` Xcode project is already in the repository, so you do not need to create it.

In Xcode:

1. At the top of the window, click the device menu and pick an iPhone simulator, or plug in your iPhone and pick it.
2. Press the **Run** button (▶).
3. To use your own phone: click **App** in the left sidebar, then **Signing & Capabilities**, and pick your Apple ID under **Team**.

**Every time you change the game, run `npm run ios:sync` again**, then press Run in Xcode.

## Controls in Split 1

- **Mac:** click to lock the mouse, `WASD` or arrow keys to walk, move the mouse to look, `C` or `Shift` to crouch, `E` or left click to open doors and hide in or leave a closet, `Esc` to pause.
- **iPhone:** left thumbstick to walk, drag on the right side to look, **Crouch** button, and an **Interact** button that appears when you aim at a door or closet.

## Where things are

- `src/game/houses/types.ts` – the house data format (`HouseConfig`)
- `src/game/houses/house1.ts` – House #1, "14 Maple Lane"
- `src/game/houses/validate.ts` – checks a house file for mistakes
- `src/game/collision.ts` – walls, fences, furniture, and door collision
- `src/game/player.ts` – movement, crouch, doors, and closet hiding
- `src/scene.ts` – the 3D house and yard in Three.js
- `src/main.ts` – controls and on-screen buttons

## Checks

```bash
npm test            # unit tests
npm run typecheck   # TypeScript
npm run lint        # code style
npm run build       # static build into www/
```

## GitHub

The private repository is [github.com/josehernandez007/next-door](https://github.com/josehernandez007/next-door).
