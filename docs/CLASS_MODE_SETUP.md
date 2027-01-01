# Set up class mode

- [Try it on your computer](#try-it-on-your-computer)
- [Make the private test site](#make-the-private-test-site)
- [Restore an earlier copy](#restore-an-earlier-copy)
- [Later: the real site](#later-the-real-site)

Until [the launch list](CLASS_MODE_LAUNCH.md) is done, use made-up students only.

## Try it on your computer

No account is needed. Build the site, then start it:

```bash
VITE_CLASS_MODE=1 npm run build
```

```bash
npm run class:dev
```

Open `http://127.0.0.1:8788/#/teach` in Chrome and choose a pretend teacher. Make a class with a few students, then use a card's code at `#/class` in a private window, because one browser holds one sign-in.

While changing code, keep that running and also run `npm run dev`. The page at `http://localhost:5173/#/teach` then updates as you work.

## Make the private test site

_Done, and running Phase 2.1 since 2026-12-30. To publish changes, only step 4 is needed. The rest is for making it again._

This makes a second copy of the site, called staging, that only you can open. It's free and doesn't touch the real site.

1. Connect your Cloudflare account, if you haven't. A browser window opens; press **Allow**.

   ```bash
   npx wrangler login
   ```

2. Make its database. **The location can't be changed later**, so check that the command says `us`.

   ```bash
   npx wrangler d1 create class-staging --jurisdiction us
   ```

   If it offers to change your settings file, say no. Copy the `database_id` it prints.

3. In `wrangler.jsonc`, find `class-staging` and replace the zeros with that id. The id isn't a secret.
4. Publish:

   ```bash
   npm run deploy:staging
   ```

   It prints an address like `https://math-visualizations-staging.your-name.workers.dev`. Class mode is still off, so nobody can sign in yet.

5. In the Cloudflare dashboard, open the **math-visualizations-staging** Worker, find its `workers.dev` address under **Settings → Domains & Routes**, and turn on **Cloudflare Access**. If it asks you to set up Zero Trust, choose the free plan. Allow your own Cloudflare account, never a whole email domain, and require two-step verification if it's offered. Menu names may have changed; the guide is [here](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).
6. Give the site four settings. Each command asks for the value, so it's never saved in the project.

   Your team address, like `https://your-team.cloudflareaccess.com`:

   ```bash
   npx wrangler secret put ACCESS_TEAM_DOMAIN --env staging
   ```

   The Access application's **AUD tag**, a long code in its settings:

   ```bash
   npx wrangler secret put ACCESS_AUD --env staging
   ```

   Your email address, exactly as you sign in with it. Separate several with commas:

   ```bash
   npx wrangler secret put TEACHER_EMAILS --env staging
   ```

   A random key for students' cards. This makes one and saves it without showing it. **Changing it later makes every card stop working.**

   ```bash
   openssl rand -hex 32 | npx wrangler secret put CARD_KEY --env staging
   ```

7. Check it:
   - Open the address with `/#/teach` on the end. You should be asked to sign in, and then see **My classes**.
   - Open it in a private window and try a different email address. You should not get in.

## Restore an earlier copy

Cloudflare keeps earlier copies of the database: 7 days on the free plan, 30 on the paid one. **Use this script, not Cloudflare's own restore command.** That one would bring back deleted students and make lost cards work again.

```bash
node scripts/class-restore.mjs staging 2027-01-15T08:00:00Z
```

Change the time to the one you want. The `Z` means UTC, which is 5 hours ahead of Michigan in winter and 4 in summer. Work done after that time is lost, and everyone has to sign in again. If it stops halfway, it says how to finish.

_Not yet tried on a real Cloudflare database. That's on [the launch list](CLASS_MODE_LAUNCH.md)._

## Later: the real site

The real site needs your own domain, because guests must be able to open everything except the teacher sign-in, and Cloudflare documents protecting a single page only on a domain you own. Many schools block `workers.dev` too.

When you're ready, these are the parts. Work through them with Claude Code, and finish [the launch list](CLASS_MODE_LAUNCH.md) first.

1. Get a domain and add it to your Cloudflare account. Done: `numinamath.org`.
2. Connect it to the **math-visualizations** Worker as a custom domain. It's set in `wrangler.jsonc`, and connects the next time you run `npm run deploy`.
3. Make a production database with `--jurisdiction us`, and add it to the main part of `wrangler.jsonc`. Done on 2027-01-01, for [bug reports](BUG_REPORTS.md).
4. In Cloudflare Access, protect only `/auth/teacher` on that domain.
5. Add the same four settings, without `--env staging`, and the same `ratelimits` as staging has.
6. Turn off the site's `workers.dev` address once links to it are no longer used: set `workers_dev` to `false` in `wrangler.jsonc`.
