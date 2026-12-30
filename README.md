# PLEASAND 3D

A falling sand game with peasants in it, now with a behind. The 3D sequel to [Pleasand](https://github.com/egeozcan/pleasand).

You are the hand in the sky above a valley made of 6.55 million voxels, and all of them can pour, pile up, burn, melt, freeze, dissolve or explode. A few peasants live there. They have names, wishes, opinions about sand, and very little sense.

- **Pour and build.** Sand, water, honey, oil, lava, acid, gunpowder, springmoss, wood, stone and more. Earn stars to unlock more tools.
- **Tell them what to build.** Press BUILD, choose a house, a field, a windmill or a watchtower, and put it where you like. It costs wood and stone, which they fetch. Click food, wood or stone at the top left (or two of them), and most people go for that first. With **Hand**, click a building to have it mended first or taken down. Click the number of people for the whole list: who does what, and who has a trade.
- **Pick a valley.** The Meadow, the Dunes, the Skerries or the High Moor. Each has its own land, its own start and its own troubles.
- **Venture out.** There's room for a house at Blossom Bend, a pool under the Sun Arch, a chain of Stepping Isles to bridge, and a place for a watchtower among the Nine Stones.
- **Look after them.** They chop, build, farm, fish, get cold in winter and have ideas once something puts one in their heads.
- **Grant wishes.** Fill the pond, find the goat, get somebody to the island (a bridge is polite, throwing is quicker).
- **Know why.** When the shed is empty, the pantry is bare or somebody is down a hole, the village says so in one line, with a button that does something about it.
- **Weather trouble.** Lava from the hill, thunderstorms, falling stars, hard frosts and a very large duck. Save the village and there is a party. Do nothing and houses fall, and somebody leaves by rocket. Every house with a hole in it is counted, by name.
- **See it coming.** The next trouble is announced, with a list of what would help: a guard, a wall at the striped posts, lanterns, a pile of wood. Two of those in place are worth a star, and so is telling it to come now.
- **Build something they would never think of.** A bath on stilts, a lighthouse, a road up the tall rock, a roof over the campfire.
- **Keep an eye out.** In between, somebody gets stuck up a tree, a stranger loses their way, the goat gets on a roof, or a golden star comes loose. There is a yellow mark over it, and a minute to see to it.
- **Build straight.** With wood or stone, SPACE sets the height and it stays there, and X makes a drag a whole floor or four walls.
- **Look up.** Balloons drift over now and then with a parcel underneath. Cut it down.
- **Work up to THE GOLDEN DUCK.** After that, somebody looks up, and wants a rocket.
- **Or play in the sandbox**, with every tool, no wishes, and any season, weather or trouble you care to call.

## Playing

You start with **Camera** selected. Drag anywhere to pan, even over villagers or water. Hold **Shift** and drag sideways to turn or up and down to tilt. On a trackpad, scroll with two fingers to zoom. Select **Hand** next to Camera or press **1** (the default shortcut) to pick things up.

Open **Map** to see all 320 × 320 tiles, including your own handiwork. North is up. The ring marks your view and the blue arrow shows which way you're looking. Pick a spot or a named place to visit. You can also move the cursor with the arrow keys (hold Shift for bigger steps) and press Enter. The clock waits for you. Close the map with Esc or N to stay put.

| | |
|---|---|
| N, Home | open the map, return to the village facing north |
| L | select Camera. Drag to pan, Shift + drag to turn and tilt |
| Esc | close a panel or return to Hand. Drag to grab and throw, click a person or building to inspect it |
| right or middle drag | turn and tilt with any tool. Hold Shift to pan |
| wheel or trackpad scroll | zoom at the pointer, or lift what you are carrying. Shift + wheel changes the brush size with painting and digging tools |
| WASD or arrows | move. Hold Shift to cross the valley faster |
| Q E, R F, + − | turn, tilt, zoom |
| SPACE, C | lift and lower, or set the building height |
| 1 to 0, [ ] | tools, brush size |
| H, T | the building list, turn the building |
| J | draw and stamp a blueprint |
| Z | undo what you just dug or built |
| G, V | the bag, roofs on or off |
| TAB, B, P, M | next wish, the book, pause, sound |
| touchscreen | in Camera, drag one finger to pan or two to turn and tilt. With other tools, use one finger for the tool and slide two to pan. Twist to turn and pinch to zoom with any tool |

The valley saves itself in the browser. Older 144 × 144 valleys open in the middle of the larger landscape, with your buildings, villagers and edits in place.

The game needs WebGL 2. It starts at **30 fps** with **Picture** set to **auto**. This keeps the valley at about 1.5 million pixels or fewer, even on a large display. The menus and text stay sharp. The village still gets 30 turns a second at normal speed.

In **Options**, choose **low** to save more power, **high** for extra detail, or **60 fps** for smoother motion. You can also fix picture quality with `?q=low`, `?q=medium` or `?q=high`. Press **P** to pause. You can still look around and use tools, and the game stops drawing once the view settles. Switching tabs stops the clock as well.

## Blueprints

Open **BUILD → Blueprints** or press **J**. Try the duck bath for a head start, or draw your own. The clock waits while you draw and place copies. A blueprint uses your material brushes. The peasants keep their wood, stone and other building orders.

- **Draw** one layer from above. Drag to paint, pick **Erase** or right-drag to remove blocks. Use **+**, **−**, **Pan** and **Fit** to get around the grid. On a phone, switch between **Draw**, **Materials** and **3D & files**.
- **Go up a layer** to build higher. Faint squares show the floor below. A dot marks each layer with blocks in it. **Copy below** replaces the current layer. Turn the 3D preview to check the other side.
- **Undo** and **Redo** work on whole strokes and layers in the current drawing. Use Ctrl or Cmd + Z, adding Shift to redo. With the grid focused, move with the arrows, paint with Space or Enter and erase with Delete.
- **Place in valley** and tap or drag to aim. The bottom of your design starts one block above the spot you pick. Turn it with **T** or the turn button and adjust its height with **▲** and **▼**. Right-drag to look around or use two fingers to pan, twist and zoom.
- **Stamp** makes a copy. Blank squares leave everything alone. Blocks can replace short grass and flowers. If the preview turns red, move or raise the whole design clear of buildings, people, animals and other obstacles. Pick another spot to stamp again, or **Edit** to keep drawing.
- **Done** or **Esc** returns to the previous tool and speed. Sand falls and water flows when the clock runs. Each stamp takes one valley **Undo** or **Z**. Undo the whole copy before the clock runs to cancel its effects. Once time passes, undo can only put back blocks that are still where you left them.

Each valley saves up to **32 named plans**, each up to **32 × 32 × 32** with **4,096 painted blocks**. Give a plan a name of up to 40 characters. **Export** downloads one plan as JSON. **Import** adds a separate copy from a file up to 256 KiB. If the valley is temporary, export your work before leaving.

You can also import a version 1 blueprint from the original **Pleasand**. It stands upright, with its bottom row on the lowest layer. Every material needs a 3D equivalent. Locked materials stay visible in a drawing, but you must unlock or erase them before placing it. Only the 3D game reads the new files.

## Building it

```sh
npm ci
npm run dev     # a local server
npm test        # the sand, the village and the wishes, without a screen
npm run bench   # fixed-seed CPU timings for all four landscapes and a blocked island route
npm run build   # type-checks, then writes dist/
```

For performance comparisons, run the benchmark on both revisions with the same Node version and machine. For older revisions, copy over the `scripts/` directory and run `node --experimental-strip-types scripts/bench.ts`. It reports median milliseconds after a warm-up. Meshing measures the CPU work to build terrain faces and excludes the GPU draw.

Pull requests into `main` run the tests and production build. Pushes to `main` also deploy to GitHub Pages via `.github/workflows/pages.yml`.

- `src/sim`: the voxels: materials, the falling sand, the valley's shape
- `src/game`: the village: walking, jobs, plans, ideas, wishes, troubles
- `src/render`: the picture, written on three.js with its own shaders
- `src/ui`: the hand, the tools, the interface and the sound
