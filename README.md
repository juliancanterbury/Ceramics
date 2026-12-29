# Ceramics Calculator

Studio quantities, starting with plaster for moulds. It is a website that installs to the home screen on phone, iPad and desktop, and works offline after the first visit.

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
| `src/ui` | React screens. |

To add a calculator such as slip or glaze: put its maths and tests in `src/core`, its records in `src/data/types.ts` (with a check in `records.ts` and a line in each function in `sync.ts`), and its screen in `src/ui`. Changing the saved format of existing data means raising `schemaVersion` and converting old data in `parseData`.

## Syncing

Moulds and mixes are always saved on the device first, so the app works offline and without signing in. Once signed in, they also sync through the free Firebase project `ceramics-f68a6`:

- For each record the most recent change wins. Deletions are recorded too, so a deleted mould stays deleted everywhere.
- After time offline, the device compares its data with what is online and exchanges whatever is newer.
- The Firebase values in `cloud.ts` are meant to be public. The rules in `firestore.rules` keep each person's data private to their sign-in. That file is a copy: to change the live rules, publish them in the Firebase console under Firestore > Rules.
- Accounts are added in the Firebase console under Authentication > Users. Sign-up should be turned off there, under Settings > User actions.

## Plaster figures

The two starting mixes come from the printed "Clay & Ceramics Dept - Mouldmaking" sheet: 1 litre of water makes about 1480 cm³ of mixed plaster, at either 1:1.3 or 1:1.4 by weight. The tests check every row of the sheet to within 2%.

Instead of picking the nearest row, the app works out the exact volume, adds the waste allowance and rounds water up to the next 10 mL.

Two totals on the sheet don't add up, and the app uses the correct sums:

- Table B, 225 cubic inches: 2.50 + 3.25 is 5.75 kg, not 5.85.
- Table A, 135 cubic inches: 1.50 + 2.10 is 3.60 kg, not 3.70.
