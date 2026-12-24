# Cards and Wars

A cosy 3D lane-battle card game for two friends, played in the browser. Silly creatures, four lanes, quick turns and one very nice tablecloth.

It is plain HTML, CSS and JavaScript: no build step and no server of your own. All art, models, sounds, names and text are made by the game's own code. The only outside files are two libraries from jsDelivr, pinned to exact versions: Three.js 0.170.0 and PeerJS 1.5.5.

## Play now

https://amersalar.github.io/cards-and-wars/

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

## Play with a friend

1. Both open the same web address.
2. One presses **Host**, picks a deck and sends the 6-character code to the other.
3. The other presses **Join**, picks a deck and types the code.

- Keep the host's page open and in front. The match runs in that browser, and closing it ends the match.
- If the connection drops, the match pauses for 60 seconds while it reconnects. A guest who reloads the page is offered **Rejoin**.
- A room holds two players. Anyone else is told it is full.
- **The host must be someone you trust.** The host's browser holds the whole match, including both hands and decks, so a host with technical skill could look. The guest is never sent the host's hand, the order of either deck or the random seed.

The free PeerJS server introduces the two browsers. After that they talk directly, which means each can learn the other's IP address.
