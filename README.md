# Cards and Wars

A cosy 3D lane-battle card game for two friends, played in the browser. Silly creatures, four lanes, quick turns and one very nice tablecloth.

It is plain HTML, CSS and JavaScript: no build step and no server of your own. All art, models, sounds, names and text are made by the game's own code. The only outside files are two libraries from jsDelivr, pinned to exact versions: Three.js 0.170.0 and PeerJS 1.5.5.

## How to play

The quickest way to learn is **How to Play → Start the lesson**, a short guided match. The same screen has the full rules.

- Bring your opponent from 25 HP to 0.
- Each turn you draw a card and your Sparks refill. You have 3 on your first turn and 1 more each turn, up to 10.
- Creatures and buildings go in a lane with their own landscape. Spells work once.
- New creatures nap on the turn they arrive. When you end your turn, rested creatures Fight by themselves. An empty lane means a direct hit.
- **Boing** is a creature's special ability. Tap the creature, then press Boing. A creature that Boings does not attack that turn unless its card says so.
- Your hero has one free power per match.

**Controls:** drag a card to a lane or target, or tap the card and then the place. Hover over a card, or press and hold on a phone, to see it large. On a phone, hold it sideways.

### Rules we decided

The original rules left some cases open. These are the answers, and the in-game rules list them too.

- The player who goes second gets 2 bonus Sparks on each of their first 2 turns. Without this, the first player won about 70% of bot matches. Change `RULES.biscuit` in `js/engine/game.js` to adjust it, or set it to 0 to turn it off.
- The first player's creatures skip the very first Fight, even Quick ones.
- A creature with 0 ATK does not attack.
- A card put into play from the deck was not "played", so its "When played" does not happen.
- Being replaced or returned to a hand is not fainting.
- Stuck wears off at the end of its owner's turn.
- A creature cannot Boing on the turn it arrives.
- If both players reach 0 at the same moment, the match is a draw.
- With more than 8 cards at the end of a turn, the player chooses what to discard.

## Put it on GitHub Pages

1. Make a new **public** repository on GitHub, for example `cards-and-wars`.
2. Upload everything in this folder, keeping the folders as they are. `index.html` must be at the top level. You can use **Add file → Upload files** on the website, or:

   ```sh
   git init
   git add .
   git commit -m "Cards and Wars"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/cards-and-wars.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, then branch `main` and folder `/ (root)`. Press **Save**.
5. Wait a minute or two. The game is at `https://YOUR-NAME.github.io/cards-and-wars/`.

All paths are relative, so any repository name works.

## Play with a friend

1. Both open the same web address.
2. One presses **Host**, picks a deck and sends the 6-character code to the other.
3. The other presses **Join**, picks a deck and types the code.

- Keep the host's page open and in front. The match runs in that browser, and closing it ends the match.
- If the connection drops, the match pauses for 60 seconds while it reconnects. A guest who reloads the page is offered **Rejoin**.
- A room holds two players. Anyone else is told it is full.
- **The host must be someone you trust.** The host's browser holds the whole match, including both hands and decks, so a host with technical skill could look. The guest is never sent the host's hand, the order of either deck or the random seed.

The free PeerJS server introduces the two browsers. After that they talk directly, which means each can learn the other's IP address.

## Add a TURN server

Some networks (often mobile data, schools and offices) block direct connections. If you both see "The connection could not be made", a TURN server can relay the traffic.

1. Get TURN details from a provider, or run your own with [coturn](https://github.com/coturn/coturn).
2. Open `js/config.js` and find `ICE_SERVERS`. It contains a commented example.
3. Add your server:

   ```js
   { urls: 'turn:turn.example.com:3478', username: 'your-name', credential: 'your-password' },
   ```

4. Publish the change. Both players must reload.

Anyone can read these details in the page's code, so use a provider that lets you limit usage or issue short-lived passwords.

## Run it on your computer

Browsers do not load JavaScript modules from `file://`, so use any small web server in this folder:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. An internet connection is needed for the two libraries.

## Tests

These need Node.js 20 or newer. There is nothing to install.

```sh
npm test                    # rules, all 100 card effects, bot and network messages
npm run balance             # 500 bot matches, with win rates for each deck
```

## Where things are

| Folder | What it does |
| --- | --- |
| `js/engine/` | The rules. No graphics and no network. |
| `js/data/` | Cards, heroes, landscapes and ready-made decks |
| `js/ai/` | The bot. It sees only what a player in its seat could see. |
| `js/net/` | Host, guest, message checks and practice sessions |
| `js/render/` | The 3D table, creatures, card faces and effects |
| `js/ui/` | Screens, match controls, lesson and action log |
| `js/audio/` | Generated music and sound effects |
| `js/config.js` | Connection settings |
| `tests/` | Automatic tests |

To add or change a card, edit `js/data/cards.js`. A card's text is written from its effects, so the two always agree. If you change the network messages, raise `PROTOCOL` in `js/config.js`.
