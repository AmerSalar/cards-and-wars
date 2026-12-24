# Build "Cards and Wars": a 3D peer-to-peer card game

You are a senior game developer and artist. Build a **complete, playable, polished** browser game called **Cards and Wars**. It is a 1v1 lane-battle card game on a 3D board. Two friends on different Wi-Fi networks play by sharing a room code.

Do not deliver a prototype, a mockup, placeholders or TODOs. Work through the build order in section 10, and test each stage before starting the next.

---

## 1. Hard requirements

- [ ] Static HTML, CSS and JavaScript. **No build step and no backend.** It runs from GitHub Pages.
- [ ] All local paths are **relative**, because the site lives at `username.github.io/repo-name/`.
- [ ] 3D board, 3D cards and 3D creatures, made with **Three.js**.
- [ ] Exactly **100 different cards**, each with its own name, art and working effect.
- [ ] **Host** and **Join** with a room code, connected peer to peer with **PeerJS** (WebRTC).
- [ ] A **Practice vs Bot** mode that needs no connection.
- [ ] Everything is self-created: art, models, sounds, names and text.
- [ ] Works on desktop (mouse) and phones in landscape (touch).

**Allowed libraries:** Three.js and PeerJS only, from jsDelivr or cdnjs, pinned to exact versions. Load Three.js with an import map. Use no other external files: no downloaded fonts, images, models or audio.

---

## 2. Originality

The inspiration is the _feel_ of cartoon lane-battle card games such as the Card Wars mobile game: silly creatures, four lanes and quick turns.

- Do **not** use or imitate any Adventure Time or Cartoon Network character, name, logo, card, landscape, catchphrase or artwork.
- Do not use the word "Floop". This game's ability is called **Boing**.
- Invent every creature, hero and place. If something resembles a known character, redesign it.

---

## 3. Art direction

**Mood:** a warm storybook picnic in a strange candy-coloured land. Cosy, goofy and friendly.

- **Shapes:** round, chunky and squishy. Dot eyes, tiny limbs, simple expressive faces.
- **Outlines:** thick dark-brown outlines, never pure black. In 3D, use `MeshToonMaterial` plus inverted-hull outlines.
- **Colours:** soft saturated pastels, cream paper, warm golden light.
- **Board:** a wooden table outdoors at sunset, with a patchwork cloth, a mug of cocoa, floating islands and drifting clouds behind it.
- **Cards:** rounded, with real thickness, a hand-drawn frame, and a decorated back. Draw faces on canvas textures at a resolution that stays sharp when zoomed.
- **Creatures:** a played creature pops out of its card as a small 3D figure that idles, attacks, gets hurt and faints.
- **Variety:** build creatures from a parts system (body, eyes, mouth, limbs, hat, accessory, pattern, colour), with parts chosen **by hand for each card**. No two cards may look like simple recolours.
- **Motion:** squash and stretch, card arcs, bounces, soft particles, gentle camera moves.
- **Interface:** paper, wood and stitched-fabric panels. Use a rounded system font stack.

---

## 4. The five landscapes

| Landscape          | Look                         | Playstyle                        |
| ------------------ | ---------------------------- | -------------------------------- |
| **Syrup Swamp**    | Amber pools, waffle rocks    | Slows and weakens enemies        |
| **Button Meadow**  | Felt grass, button flowers   | Healing and many small creatures |
| **Teapot Peaks**   | Steaming porcelain mountains | High defence and buildings       |
| **Moonmoss Woods** | Glowing blue forest          | Card draw and tricks             |
| **Crumb Desert**   | Biscuit dunes, sugar cacti   | Fast, high damage                |

---

## 5. Rules

**Setup**

- Each player has **25 HP**, **4 lanes** and a **30-card deck** with at most 2 copies of a card.
- Each deck sets the landscape of its 4 lanes. Lanes face each other.
- Draw 5 cards. Each player may redraw their opening hand once.
- A random coin flip decides who goes first.

**Energy, called "Sparks"**

- A player has 3 Sparks on their first turn, and their maximum grows by 1 each turn up to 10.
- Sparks refill at the start of the turn. Unused Sparks are lost.

**Turn order**

1. **Start:** refill Sparks, draw 1 card, resolve start-of-turn effects.
2. **Main:** play cards and use Boings in any order.
3. **Fight:** each of your ready creatures attacks its lane, left to right.
4. **End:** resolve end-of-turn effects. Discard down to 8 cards.

**Card types**

- **Creature:** has ATK, DEF and a cost. One per lane per side. It must be played on a matching landscape.
- **Building:** one per lane per side, placed behind the creature. It must match the landscape.
- **Spell:** resolves once and is discarded.
- Playing a creature or building onto your own occupied slot replaces the old one, which is discarded.

**Combat**

- A creature attacks the enemy creature in its lane, and both deal damage equal to their ATK at the same time.
- If the enemy lane has no creature, the attack hits the enemy player.
- Damage stays on creatures between turns. At 0 DEF they are discarded.
- A creature cannot attack on the turn it is played unless its card says so.
- The player who goes first skips the Fight step on their first turn.

**Boing**

- An activated ability on some creatures. Each can be used once per turn and may cost Sparks.
- A creature that Boings **does not attack** that turn, unless its card says so. It cannot Boing on the turn it is played.

**Ending**

- A player at 0 HP loses. If both reach 0 together, it is a draw.
- Drawing from an empty deck deals 1 damage, then 2, then 3, and so on. This guarantees that every game ends.

**Heroes**

- Create 5 original heroes, each with a portrait and one power usable **once per game**.

Any case not covered here: choose the simplest consistent rule and write it in the in-game rules page.

---

## 6. The 100 cards

| Group                    | Creatures | Buildings | Spells | Total        |
| ------------------------ | --------- | --------- | ------ | ------------ |
| Each of the 5 landscapes | 12        | 3         | 3      | 18 (x5 = 90) |
| Neutral                  | 0         | 0         | 10     | 10           |
| **All**                  | **60**    | **15**    | **25** | **100**      |

- Landscape spells need at least one lane of that landscape. Neutral spells fit any deck.
- Keep all cards in one data file. Fields: `id, name, type, landscape, cost, atk, def, text, effects, art, flavour`.
- Build effects from reusable pieces (trigger, condition, target, action), not 100 separate scripts.
- **The card text must match exactly what the code does.**
- At least 30 creatures have a Boing. At most 10 creatures have no ability.
- Give each card a funny original name and one short flavour line.
- Spread costs from 1 to 8 and balance stats against cost.
- Include 5 ready-made decks that use **two landscapes each**. Between them, use as many of the cards as possible.

---

## 7. Screens and features

1. **Main menu:** animated 3D scene, with Host, Join, Practice, Decks, Cards, How to Play and Settings.
2. **Host:** large room code, Copy button and a waiting state.
3. **Join:** code input with clear errors for a wrong code, a full room and a failed connection.
4. **Deck and hero select:** the ready-made decks, plus a builder with search, filters and validity checks.
5. **Card gallery:** all 100 cards, with large inspectable 3D previews.
6. **Match:** hand, Sparks, HP, deck counts, turn banner, End Turn button, action log and emotes. Valid targets glow.
7. **Interactive tutorial:** a short guided match covering lanes, Sparks, Boing and fighting.
8. **End screen:** result, short match stats and Rematch.
9. **Settings:** music volume, effects volume, graphics quality and reduced motion.

- **Input:** drag cards **and** tap-to-select then tap-to-place. Hover or long press to zoom a card.
- **Sound:** generate a cosy looping tune and all effects with WebAudio. Start only after the first click.
- **Saving:** store decks and settings in `localStorage` inside `try/catch`.
- **Accessibility:** readable text, and icons as well as colours for landscapes.

---

## 8. Multiplayer

Use a **host-authoritative** design:

- The host runs the real game. The guest sends _intents_ such as `{ v: 1, seq: 12, type: "playCard", handId: "c7", lane: 2 }`.
- The host checks each intent, updates the game and sends each player **only what they may see**. The guest never receives the host's hand or the deck order.
- Use a seeded random generator in the rules engine. Never send the seed to the guest.
- Include a protocol version, sequence numbers and a full state resync.

**Connection**

- Use the free PeerJS cloud broker and STUN. No domain is needed.
- Use a 6-character code without confusing characters (no 0/O or 1/I), with a game-specific prefix on the peer ID. If the ID is taken, generate another.
- Put `iceServers` in one clearly commented config file, so a **TURN** server can be added later. Some mobile and university networks need one.
- Send a heartbeat. If the connection drops, pause and allow the guest to rejoin the same match for 60 seconds. If the host closes the page, explain that the match has ended.
- Accept only one guest. Reject extra connections politely.

**Security**

- Treat every message from the other player as untrusted: check type, size, range and turn ownership.
- Show names and other peer text with `textContent`, never `innerHTML`.
- State in the README that the host's browser holds the full game state, so the host has to be trusted.

---

## 9. Code structure and performance

```
index.html
css/style.css
js/main.js          app start and screen flow
js/config.js        versions, ICE servers, constants
js/engine/          pure rules, no DOM and no Three.js
js/data/            cards, heroes, decks
js/net/             PeerJS host and guest
js/render/          board, cards, creatures, effects
js/ui/              menus, HUD, tutorial
js/audio/           generated music and effects
js/ai/              practice bot
tests/              Node tests
README.md
```

- The **engine must be separate from the graphics**. Practice, host and tests all use the same engine.
- The engine emits events (`cardPlayed`, `damage`, `fainted`) and the renderer animates them in order.
- Target 60 fps on a normal laptop and 30 fps on a mid-range phone. Share geometry, cache textures, cap the pixel ratio and dispose of unused objects.
- The bot plays legal, sensible moves, with Easy and Normal levels. It must not look at the player's hand.

---

## 10. Build order

1. Rules engine with a few cards, and its tests
2. All 100 cards and effects, with tests
3. 3D board, cards and creatures
4. Full match against the bot
5. Host and Join
6. Menus, deck builder, gallery and tutorial
7. Sound, animation and polish
8. Final testing and README

---

## 11. Testing before you finish

- [ ] There are exactly 100 cards, with unique ids, names and art definitions, matching the table in section 6.
- [ ] Every card effect has a test that checks its result against its text.
- [ ] 500 bot-vs-bot games finish without errors or endless loops. Report win rates per deck, and adjust any deck outside 40-60%.
- [ ] Two browser windows can host, join, play a full match and rematch.
- [ ] Data sent to the guest never contains the host's hand or either deck's order.
- [ ] Illegal, malformed and out-of-turn messages are rejected without a crash.
- [ ] Disconnecting, rejoining and a wrong room code all behave properly.
- [ ] The browser console shows no errors.
- [ ] Take screenshots of every screen on desktop (1440x900) and phone landscape (844x390). Look at them and fix overlaps, tiny text and ugly art.
- [ ] The game works when served from a subfolder, as on GitHub Pages.

If you cannot test something, such as two real networks, **say so clearly**. Never claim a test you did not run.

---

## 12. Deliver

1. The full project folder, ready to upload.
2. A `README.md` with how to play, step-by-step GitHub Pages setup, how to play with a friend, how to add a TURN server, and how to run it locally with a simple web server.
3. A short report: what was built, what was tested, what was not tested, and known issues.

Make sensible decisions yourself instead of stopping for small questions. If you run out of room in one reply, finish the current file, say what comes next, and continue from there. Never shorten the work or replace code with "rest of the code here".
