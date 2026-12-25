# Class mode: decisions

Answers and choices made while building [class mode](CLASSROOM_PLATFORM_PROMPT.md). This repository is public, so don't put the name of a school, student or teacher here.

## The teacher's answers (2026-12-25)

| Question                                                    | Answer                                                                        | What it means                                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Will the school approve results kept online by seat number? | Not known. To be settled in 2027, before class mode is used with a full class | Made-up students only until then. If the answer is no, build Phase 7                           |
| State, and ages?                                            | Michigan. High school, 14 and up                                              | See below                                                                                      |
| What does the gradebook need?                               | Not known, so support them all                                                | The teacher chooses per class: done or not, points, percent, or standards (Phases 2 and 3)     |
| When does the school year end?                              | Open                                                                          | The teacher sets the date for each class. Needed before real students use it                   |
| Domain and paid plan?                                       | `numinamath.org` for the real site. Free plan for testing                     | Staging uses a free `workers.dev` address. For the real site, see [setup](CLASS_MODE_SETUP.md) |

**Privacy law to raise with the school.** This is a list of questions, not legal advice.

- FERPA applies whatever the students' ages.
- COPPA covers children under 13, so it shouldn't apply to these classes. It would if younger students were ever added.
- Michigan has a Student Online Personal Protection Act ([Act 368 of 2016](https://www.legislature.mi.gov/documents/mcl/archive/2026/July/mcl-Act-368-of-2016.pdf)). Ask the school whether it covers a tool made by its own teacher.

## Choices made in Phase 0

| Choice                                                                                                                        | Why                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Staging puts Cloudflare Access in front of the **whole** test site; the real site will use it for `/auth/teacher` only        | Cloudflare documents protecting a single path only on your own domain. A whole Worker can be protected on `workers.dev`, and a test site should be private anyway                               |
| The server checks Access's token and the list of teachers itself                                                              | A mistake in Access's settings then lets nobody in                                                                                                                                              |
| A teacher is remembered by a hash of their email address                                                                      | Access's own id changes if someone is removed and added again, which would lose their workspace. The address itself isn't stored. A hash can be checked against a guess, so treat it as private |
| Taking a teacher off the list ends their sessions at once                                                                     | It's checked on every request                                                                                                                                                                   |
| The class database exists only for `local` and `staging`                                                                      | `npm run deploy` works as before, with class mode off, until the launch list is done                                                                                                            |
| Tables for classes, work, rewards and the audit log come with the phases that use them                                        | An unused table is a guess                                                                                                                                                                      |
| Sign-in is tested with a pretend Access in front of the server                                                                | The server has no test mode that could be left on                                                                                                                                               |
| New packages: `jose` (checks sign-in tokens) and, for tests only, `@playwright/test`, which uses the Chrome already installed | Approved by the teacher                                                                                                                                                                         |

## Added to the plan for Phase 2 (2026-12-25)

- The browser remembers the roster file and reads it again at sign-in, where it can.
- Names disappear from the page when the teacher's session ends. The list itself stays on the computer.

## To settle later

- Whether two-step verification in Cloudflare Access is included in the free plan. Their documentation doesn't say.
- Cloudflare's free plan allows 10 ms of processing and 100,000 requests a day, and its database 100,000 rows written a day. Measure a full class against these before launch.
- Security headers now stop other websites from showing this one inside a frame. Links are unaffected.
