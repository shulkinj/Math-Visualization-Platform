# Bug reports

`#/report` lets anyone say what's broken. The link is beside every Privacy link, and starts with the activity or game they came from already chosen. The menus are made from the same lists as Learn, Practice and Play, so a new activity appears by itself.

## Read them

From the private test site, newest first:

```bash
npm run reports
```

From numinamath.org, once it has been published with reports on:

```bash
npm run reports live
```

From `npm run class:dev` on this computer:

```bash
npm run reports local
```

What's stored, and for how long, is in [PRIVACY.md](PRIVACY.md#bug-reports).

## The real site

Its database, `class-production`, was made on 2027-01-01 in the United States and is connected in `wrangler.jsonc`. `npm run deploy` prepares its tables, then publishes the site with the link showing. Class mode stays off there, because it also needs its own sign-in settings.
