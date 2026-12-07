# TCL-s-santa

TechSpecialist season's greetings: an animated greeting page, and an internal page that creates a personal link for each recipient.

## Folders
- `public/` the website: the greeting (`index.html`) and the creator (`create.html`)
- `api/greetings.js` saves and reads greetings

## Going live on Vercel
1. `npx vercel login`
2. `npx vercel` in this folder to create the project.
3. In the Vercel dashboard, open the project, then **Storage**, add **Upstash Redis** and connect it.
4. **Settings > Environment Variables**: add `CREATE_PASSCODE` with a long passcode.
5. `npx vercel --prod`

Redeploy (step 5) after changing a variable.

## Sending greetings
Open `https://your-site/create` and enter the passcode.

- **One greeting:** choose Staff or Client / Partner, enter the name and message, press **Create link**, then **Open in email**.
- **Many at once:** paste rows from Excel (name, email, audience, message), press **Create links**, download the CSV and use it for mail merge.

Create the links on the live address you will send from: each link points to the site it was made on.

## Care
- Anyone who has a link can read that greeting. Keep sensitive details out of messages.
- Share the passcode only with people who send greetings.
- Do not commit recipient lists.

## Trying it on your computer
`node dev-server.js`, then open http://localhost:3000/create with the passcode `test`. Links made this way work only on your computer, while the server is running.
