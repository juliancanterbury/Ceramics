# Ceramics Calculator

Studio quantities: plaster for moulds, and glaze batches. It is a website that installs to the home screen on phone, iPad and desktop, and works offline after the first visit.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5180. `npm test` runs the tests and `npm run build` makes the published version.

## Publish it

1. Create a GitHub repo and push this folder to its `main` branch.
2. In the repo, open Settings > Pages and set Source to **GitHub Actions**.
3. Run the "Test and deploy" workflow again if the first run failed because Pages was off.

After that, every push to `main` tests and publishes the site. Published sites are normally public, so don't commit recipes you want kept private.

## Where things go

| Folder | What it holds |
| --- | --- |
| `src/core` | The maths. No interface or storage code, so it can be reused elsewhere. |
| `src/data` | Record types, starting values, backup files and storage. `storage.ts` is the only file that saves on the device, and `cloud.ts` the only one that talks to Firebase. |
| `src/model` | Reads STEP and STL files in a background worker, and stores 3D models on the device. |
| `src/ui` | React screens. `mouldScene.ts` draws the 3D view. |

To add a calculator such as slip: put its maths and tests in `src/core`, its records in `src/data/types.ts` (with a check in `records.ts` and a line in each function in `sync.ts`), and its screen in `src/ui`. Changing the saved format of existing data means raising `schemaVersion` and converting old data in `parseData`.

## Syncing

Moulds and mixes are always saved on the device first, so the app works offline and without signing in. Once signed in, they also sync through the free Firebase project `ceramics-f68a6`:

- For each record the most recent change wins. Deletions are recorded too, so a deleted mould stays deleted everywhere.
- After time offline, the device compares its data with what is online and exchanges whatever is newer.
- The Firebase values in `cloud.ts` are meant to be public. The rules in `firestore.rules` keep each person's data private to their sign-in. That file is a copy: to change the live rules, publish them in the Firebase console under Firestore > Rules.
- Accounts are added in the Firebase console under Authentication > Users. Sign-up should be turned off there, under Settings > User actions.

## Sharing a mould by link

- **Share** on a saved mould puts a copy of it, its mix and its 3D model under `shares/{mould id}` in Firestore. The link is the site's address with `#share={mould id}`.
- Anyone with the link can open it without signing in. Links can't be guessed or listed, and only the owner can change or remove one.
- It opens with the 3D view set up as it was when shared: what is shown, the section cut, the angle and the zoom.
- The copy stays as it was when shared, until **Update link** is pressed. **Stop sharing**, or deleting the mould, removes it.
- This needs the `shares` part of `firestore.rules` to be published in the Firebase console.

## 3D models

- **Volume:** `core/mesh.ts` measures a piece by pouring water over it on a grid of small cells. Whatever holds water, such as the inside of a cup, is added to the piece. A handle's hole and the hollow under a foot are not, because plaster fills them. Tests check the result to within about 1% on known shapes.
- **Rims with a dip:** water only rises to the lowest point of the rim, so a jug counts as full at its lip.
- **Whole mould:** the figures are for one block of plaster around the whole piece, with the opening level with the top.
- **What is kept:** the shape, as a compressed triangle mesh, in the browser's IndexedDB. The original STEP or STL file is not kept.
- **Sync:** models are split into parts under `users/{uid}/modelParts` in Firestore. Ones no mould uses are removed after a day, the next time something syncs.
- **STEP reader:** [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL-2.1), 7.6 MB, fetched the first time a STEP file is opened.

"Mould once dried out" is the plaster in the mould plus the water that sets with it for good, about 19% more.

## Glazes

- **Batch size** is the dry weight of the base recipe, which is scaled to fill it whatever its amounts add up to. Anything added on top, such as a colourant, is a percentage of the base and makes the total heavier. Glazy works the same way.
- **Pasting:** `data/pasteRecipe.ts` reads text copied from a [Glazy](https://glazy.org) recipe page, or a plain list. The app never contacts Glazy itself.
- **Materials:** a pasted recipe page also shows what each ingredient adds, and `data/pasteAnalysis.ts` works back from that to what each material is made of. Saved materials are matched to ingredients by name, and are never overwritten by pasting. The dropdown's common ones are in `core/commonMaterials.ts`, from textbook formulas, [Ferro's frit guide](https://cdn.shopify.com/s/files/1/1023/7667/files/Ferro_Frit_Chart_e6934805-01b5-4832-b22b-8524b0f78f40.pdf) and typical figures on [Digitalfire](https://digitalfire.com). They aren't from Glazy, whose [data policy](https://help.glazy.org/about/data-use-policy) doesn't allow copying its materials in bulk.
- **UMF:** moles of each oxide for one mole of fluxes, colourants included. Tests check it against two Glazy recipes.
- **Likely look:** `core/firedLook.ts` holds rules of thumb for the surface, opacity and colour. It is a guess to help choose what to test.

## Plaster figures

The two starting mixes come from the printed "Clay & Ceramics Dept - Mouldmaking" sheet: 1 litre of water makes about 1480 cm³ of mixed plaster, at either 1:1.3 or 1:1.4 by weight. The tests check every row of the sheet to within 2%.

Instead of picking the nearest row, the app works out the exact volume, adds the waste allowance and rounds water up to the next 10 mL.

Two totals on the sheet don't add up, and the app uses the correct sums:

- Table B, 225 cubic inches: 2.50 + 3.25 is 5.75 kg, not 5.85.
- Table A, 135 cubic inches: 1.50 + 2.10 is 3.60 kg, not 3.70.
