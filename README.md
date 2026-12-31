# Champions card binder

An unofficial collection tracker and deck builder for the Marvel Champions card game.

- **Products**: tick the products you own (Core Set, hero packs, expansions, scenario packs) and every card inside them is added to your collection. Own a product twice? Set its number of copies.
- **My cards**: every card you own, one row each, with how many copies you have. Fix any count with − and +; edits are kept as extra or missing copies, so adding another product still adds its cards on top.
- **Player cards / Villain cards**: browse by type (heroes, allies, events, upgrades, supports, resources; villains, schemes, minions, treacheries and more), search, filter by aspect, encounter set or product, and tick single cards.
- **Decks**: build decks from the cards you own with live rule checks (40–50 cards, aspect, copy limits), see the cost curve and resource icons, and deal test hands with mulligan and turn-by-turn draws.
- **Learn mode**: pop-up guides that walk you through each part of the app and the basics of deck building.
- **Color schemes**: X-Men, Spider-Man, Venom and Magneto.
- **New releases**: the app checks MarvelCDB for new products (at most every 12 hours, or with **Check for new cards** in the footer) and adds their cards automatically. Products found this way are saved in your browser; `updates.js` does this.

Your checklist and decks are saved in your browser. Use **Save backup file** in the footer to keep a copy or move it to another device.

## Run it

Open `index.html` in a browser, or use the GitHub Pages link for this repository. No install or build step.

## Data

Card names, types, costs and pack contents come from the public [MarvelCDB](https://marvelcdb.com) card list, trimmed to what the app needs (no rules text). Card pictures are loaded straight from MarvelCDB and are not stored in this repository; click a card's name or picture to enlarge it. Each card links to its MarvelCDB page.

Marvel Champions is a trademark of Fantasy Flight Games and Marvel. This project is not affiliated with either.
