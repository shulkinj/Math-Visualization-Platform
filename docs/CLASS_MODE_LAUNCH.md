# Class mode: before any real student signs in

Until every box is ticked, use made-up students only.

- [ ] Written approval from the school or district to keep results by seat number on Cloudflare, and any privacy agreement it requires
- [ ] The school's answer on parent notice or consent, and on Michigan's Student Online Personal Protection Act
- [ ] The school knows that students can make up a nickname, which is kept online by seat number once they ask for it
- [ ] The school's IT department has allowed the domain
- [ ] [Privacy page](PRIVACY.md#class-mode) finished, with a retention date, and a one-page plan for a data breach, including who to call
- [ ] Privacy gaps fixed: a Privacy link on every page; unsent answers cleared from a shared computer after 7 days, with a warning first; how families can ask to see records, with a one-student report to print; "never sold, no profiles" in writing; and no reason stored when only some students are assigned work
- [ ] The end of the school year is set, so data is deleted 60 days later
- [ ] Restoring a backup with `scripts/class-restore.mjs`, and deleting everything, both tested on staging
- [ ] `/security-review` run on the whole of class mode, with the findings fixed
- [ ] Two-step verification turned on for the Cloudflare and GitHub accounts, and required for teacher sign-in
- [ ] Cloudflare's sign-in limits confirmed to work on the plan in use
- [ ] A downloaded spreadsheet opened in Excel or Google Sheets and checked by the teacher
- [ ] The "very fast" times tried by a few people who know the math well, and raised or lowered
- [ ] Class mode [set up on the real site](CLASS_MODE_SETUP.md#later-the-real-site), with its database in the US
- [ ] A full class of made-up students fits within the Cloudflare plan's limits
- [ ] If Google sign-in is added: IT has approved the app for students under 18
