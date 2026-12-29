# Things to know

This is the owner's own app. The testers' app is a separate copy in the `kindprep-download` repository. A change goes into both only when the owner asks for both.

- **New versions.** A push to a `claude/**` branch that changes `package.json` or `.github/workflows/release.yml` builds an installer and updates the owner's laptop. Never put either file in unfinished work.
- **Saved work** lives in `%APPDATA%\Kindprep`. Interviews, answers, photos, voice samples and keys are never in this repository, because anyone can read it.
- **Bringing work back.** Home, or Settings and Help, has Find my old work (`src/main/restore.js`).
- **Not in this app.** The terms, the data question and Share my stats are only in the testers' app.

## Google sign-in, not finished
The code is in `src/main/cloud.js` and stays hidden while `src/main/cloud-config.json` is empty. When the `KINDPREP_GOOGLE_CLIENT_ID` variable and the `KINDPREP_GOOGLE_CLIENT_SECRET` secret are saved in this repository, add this step to `release.yml`, just before the installer is built, together with a new version number.

```yaml
      - name: Add the Google sign-in ID, if there is one
        env:
          ID: ${{ vars.KINDPREP_GOOGLE_CLIENT_ID }}
          SECRET: ${{ secrets.KINDPREP_GOOGLE_CLIENT_SECRET }}
        shell: bash
        run: |
          node -e "if (process.env.ID) require('fs').writeFileSync('src/main/cloud-config.json', JSON.stringify({ clientId: process.env.ID, clientSecret: process.env.SECRET || '' }))"
```
