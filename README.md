# PLEASAND 3D

A falling sand game with peasants in it, now with a behind. The 3D sequel to [Pleasand](https://github.com/egeozcan/pleasand).

You are the hand in the sky above a small valley made of 1.3 million voxels, and all of them can pour, pile up, burn, melt, freeze, dissolve or explode. A few peasants live there. They have names, wishes, opinions about sand, and very little sense.

- **Pour and build.** Sand, water, honey, oil, lava, acid, gunpowder, springmoss, wood, stone and more. Thirty-five tools, unlocked with stars.
- **Tell them what to build.** Press BUILD, choose a house, a field, a windmill or a watchtower, and put it where you like. It costs wood and stone, which they fetch. Click food, wood or stone at the top left (or two of them), and most people go for that first. Click a building to have it mended first, or taken down. Click the number of people for the whole list: who does what, and who has a trade.
- **Pick a valley.** The Meadow, the Dunes, the Skerries or the High Moor. Each has its own land, its own start and its own troubles.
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

| | |
|---|---|
| left button | use the tool; with the hand, grab and throw, click a building, or drag the ground to move |
| right button | turn the view |
| wheel | zoom, or lift what you are carrying |
| WASD, Q E, R F | move, turn, tilt |
| SPACE | lift what you are carrying |
| 1 to 0, [ ] | tools, brush size |
| H, T | the building list, turn the building |
| Z | undo what you just dug or built |
| TAB, B, P, M | next wish, the book, pause, sound |
| touch | one finger uses the tool, two turn and pinch |

The valley saves itself in the browser. It needs WebGL 2. The picture adjusts itself to the machine; `?q=low`, `?q=medium` or `?q=high` fixes it.

## Building it

```sh
npm ci
npm run dev     # a local server
npm test        # the sand, the village and the wishes, without a screen
npm run build   # type-checks, then writes dist/
```

Every push to `main` is tested, built and deployed to GitHub Pages by `.github/workflows/pages.yml`.

- `src/sim`: the voxels: materials, the falling sand, the valley's shape
- `src/game`: the village: walking, jobs, plans, ideas, wishes, troubles
- `src/render`: the picture, written on three.js with its own shaders
- `src/ui`: the hand, the tools, the interface and the sound
