# TCL Wrapped 2026

Personalised year-end greetings from TechSpecialist Consulting Limited: a four-screen story for each recipient, and an internal page at `/create` to make and manage them.

## Using it

Open `https://your-site/create` and enter the team passcode.

- **Send greetings.** Add the pictures for staff, clients and partners (they go live as soon as they are added), type or import names, and create the links. Download them as an Excel file.
- **Email.** Each link has an **Email** button: review the branded email, then copy it into Outlook or download it as `.eml` or HTML. For everyone at once, download the drafts file and `outlook-drafts.ps1`, which creates drafts in classic Outlook for Windows and never sends. Importing a CSV that already has a link column loads those links without making new ones. Emails use pictures from the live site, so make real ones there.
- **More options → Wording.** Edit the shared wording. **Save draft** keeps changes private, **Preview draft** shows them, **Publish** makes them live on every link.
- **More options → One custom greeting.** A single greeting with its own headline or message.
- **More options → History.** Preview, copy, edit, deactivate or delete any greeting.

A greeting keeps the message it was created with. Headlines left empty, and everything on the other screens, follow whatever is published now.

Email addresses are never stored. Anyone who has a link can read that greeting and see the campaign photographs, so keep confidential information out of both.

## How it is built

| Path | Purpose |
|---|---|
| `public/index.html`, `styles.css`, `app.js` | The four screens |
| `public/xlsx.js` | Writes the links download as an Excel file |
| `public/collage.js` | Fits any number of photographs into the space |
| `public/effects.js` | Motion helpers and confetti |
| `public/sound.js` | Sleigh bells, chimes and a short carol, made in the browser (no audio files). Starts on the first tap; the corner button turns it off and the choice is remembered |
| `public/campaign-defaults.js` | Starting wording, shared by browser and server |
| `public/create.html`, `create.css`, `create.js`, `send.js`, `photos.js`, `settings.js`, `history.js` | The internal page |
| `api/greetings.js` | Public: read a greeting. Passcode: create |
| `api/admin.js` | Passcode: campaign, photographs, history |
| `api/_lib/` | Storage, passcode checks, records |

No framework and no build step. The one dependency is `@vercel/blob`, for photographs.

### Data

Upstash Redis keys:

| Key | Holds |
|---|---|
| `greeting:<id>` | One greeting. New records add `v`, `headline`, `createdAt`, `updatedAt`, `active` |
| `greetings` | Sorted set of ids, newest first |
| `campaign:draft`, `campaign:published` | Campaign wording |
| `campaign:photos` | Each audience's picture list |
| `photo:<id>`, `photos` | Photograph addresses and sizes, and their ids |
| `failed:<ip>` | Wrong-passcode count, kept 15 minutes |

Greetings made before the redesign (only `audience`, `name`, `message`) still open unchanged, and are added to the history the first time it is viewed. Nothing is rewritten unless you edit it.

Photograph files live in Vercel Blob. Redis holds only their addresses. The browser resizes each upload to at most 1600px (plus a 720px copy) before sending it.

## Environment variables

| Name | Set by |
|---|---|
| `CREATE_PASSCODE` | You. A long passcode |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis integration |
| `BLOB_READ_WRITE_TOKEN` (or `BLOB_STORE_ID`) | Vercel Blob store |

## Run it on your computer

```
npm install
npm run dev
```

Open http://localhost:3000/create with the passcode `test`. Data and photographs are kept in `.dev-data/`, which is ignored by Git. Delete that folder to start again. The local server always uses its own storage, even if live keys are set on your computer, so it cannot change live greetings or campaign settings. Upload photographs here to try the full experience before Blob storage exists.

```
npm test
```

runs the API and collage layout tests.

## Deploying

1. In the Vercel project, open **Storage**, create a **Blob** store with **public** access and connect it to the project. Without it everything works except photograph upload.
2. Check that `CREATE_PASSCODE` and the Upstash variables are set for Production.
3. Push to `main`.

After deploying: open an old greeting link, create a new one, upload one photograph and publish.

**Before deploying**

- Preview deployments and production share the same database unless you give them separate ones, so test data would appear in the live history.
- Vercel's Hobby plan is intended for non-commercial use. Check whether this campaign needs a paid plan.
- Use only photographs that staff, clients and partners may all see.
