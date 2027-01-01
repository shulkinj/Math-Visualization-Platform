# Privacy

A plain summary for teachers, families and school IT. The site has a shorter one at `#/privacy`, linked from every section. Change them together.

- [Activities](#activities): no accounts, and nothing is sent anywhere
- [Practice sets](#practice-sets): checked on your own device, and saved only for a student who is signed in
- [Classroom games](#classroom-games): nicknames only
- [Bug reports](#bug-reports): only what someone chooses to write
- [Class mode](#class-mode): optional sign-in, not in use with real students yet

Nothing about anyone is sold, used for ads or sent to an AI service, and we don't build profiles of visitors.

**With nobody signed in, no page contacts our class server or sets a cookie**, except to send a [bug report](#bug-reports) when someone presses Send. Activities, links from a teacher and games never contact it even when someone is signed in, though the bar at the top shows that they are. Automatic tests check this.

## Activities

Opening an activity or a link from a teacher sends nothing anywhere and sets no cookies. Links a teacher saves stay in the teacher's browser.

## Practice sets

Anyone can do a set on the Practice page. Answers are checked in the browser. They aren't sent anywhere or kept, so they're gone when the page closes. The page says so before the first problem, beside every problem and at the end.

A student who is signed in to [class mode](#class-mode) is different: their practice and homework are saved, and the page says "Saved" instead.

## Classroom games

This covers `#/game`, `#/host`, `#/solo` and `#/play`.

**What students give:** a nickname. By default they pick from made-up names like "Brave Otter", so no real names are needed. In [class mode](#class-mode), they can also use one their teacher has approved. Games use no accounts, emails or passwords.

**Where the game runs:** in the teacher's browser. Student computers send their moves to it, and it sends each student only what that student may see.

**What the server does:** it passes messages between the teacher and students in the same room. While a room is open it keeps:

- scrambled (hashed) versions of the room key and of each student's seat ticket,
- random seat numbers, and when each one connected or dropped off.

It does not store or log names, moves, scores or any message. Messages, including nicknames, do pass through it on their way to the teacher.

**When it's deleted:** when the teacher closes the room, 10 minutes after the teacher disconnects, or 4 hours after the room opened, whichever is first.

**What stays on computers:** the teacher's browser saves the current game (nicknames and scores) so a refresh doesn't lose it, until the room is closed. A student's browser tab keeps its seat ticket until the tab closes.

**Third parties:** none in the pages themselves: no ads, analytics, trackers or outside fonts and scripts. If you host on Cloudflare, Cloudflare runs the server, and like any web host it handles visitors' IP addresses. On the school-network server, nothing leaves the building.

**Limits worth knowing:** a room code is short and is not a password. Anyone who has it can join until the teacher locks the room. The teacher can rename or remove anyone. The word filter is basic and will miss things.

## Bug reports

Where reports are switched on, a "Report a bug" link is beside each Privacy link. Opening the page sends nothing. Pressing **Send report** sends the lesson, practice set or game that was chosen, and the comment. We store those and the time, on Cloudflare in the United States.

- We don't store who sent it, even if they're signed in, or what computer or browser they used.
- The page asks people to leave out names. A comment is free writing, though, so someone could still put one in.
- To limit abuse, Cloudflare counts reports by internet address for a minute. We don't store addresses.
- Reports are used only to fix the site, and are deleted after 365 days.

## Class mode

_Draft. Class mode isn't finished and no real students use it. It must be completed and agreed with the school before launch: see the [launch list](CLASS_MODE_LAUNCH.md)._

**Teachers**

- The teacher signs in through Cloudflare Access, a login service run by Cloudflare. It handles the teacher's email address.
- Our database keeps random ids, a scrambled (hashed) version of the teacher's email address, a hashed version of the sign-in token, and when the session was started and last used.
- One cookie keeps the teacher signed in. It ends with the browser, after 30 minutes without use, or after 8 hours. Signing out ends it on the server too. A [second one](#what-pages-ask-when-someone-is-signed-in) tells the site's own pages that a teacher is signed in.

**Students**

- A student may ask for a nickname. We store it by seat number once it's sent, and only the student and their teacher can see it until the teacher approves it. One the teacher refuses, or takes back, is deleted. Students are told not to use their real name, and the teacher checks.
- An approved nickname can be used in classroom games. The game doesn't contact the class server. The student's browser keeps the nickname and a random code for up to an hour, or until they sign out, and the teacher's browser keeps a list of approved ones. The student's screen shows its code to the teacher's, through the relay, which doesn't store it.
- Students sign in with a code on a card. No real name, email address, photo, birthday or ID number is collected. Only a scrambled version of the code is stored.
- We store, by seat number ("Period 2, Seat 12"), on Cloudflare in the United States: each answer and whether it was right, tries, hints, roughly how long each problem took, and when it was done. From the times, the teacher is shown who worked surprisingly fast. No grade or automatic decision comes from that. Also any due date or score the teacher changed.
- Practice a student chooses to do is stored the same way, with the activity and level. It is stored from when they press Start, and the teacher may see it.
- Each seat has a record of its own, separate from the class. It holds a random id, when it was made, and an approved nickname. It is deleted with the student's last seat.
- One cookie keeps a student signed in. It ends with the browser, after 60 minutes without use, or after 8 hours. A [second one](#what-pages-ask-when-someone-is-signed-in) tells the site's own pages that a student is signed in. Answers not yet sent wait in that browser, by seat, until they are.
- To limit guessing, Cloudflare counts sign-ins by internet address for a minute. We don't store addresses.
- A log notes when the teacher views, exports, changes or deletes records. It holds random ids, and is kept for 400 days.

### What pages ask when someone is signed in

- The second cookie holds only the word "student" or "teacher" and when the sign-in ends. It says nothing about who, and it can't be used to sign in. Without it, or after that time, pages contact nobody.
- For a signed-in student, Learn and Practice ask our server one question: what are my homework and progress? They ask it once, and again after work is saved. The question is the same from every page and never says which one it came from. We don't record which activities a student looks at.
- What to do next, and the marks on activities, are worked out in the student's browser from the answer.
- Trying an activity out sends nothing.

**Names**

- The list matching seats to names stays on the teacher's computer, in the browser and in a file the teacher can save. The site never receives it, and an automatic test checks this.
- Names show only while the teacher is signed in. Signing out hides them, but doesn't remove them from the computer. A button does that.
- Spreadsheets are made on the teacher's computer. With names in them they are student records, for the teacher to keep safe and delete.

**Planned, not built yet**

- Before real students sign in, the rest of the privacy list in [the launch list](CLASS_MODE_LAUNCH.md) will be done.

**Use, and deleting**

- These are still student records, because the teacher can match them to students. They are used only for the class, never for ads, and never sent to an AI service.
- To see what is kept about a student, or have it deleted, families ask the student's teacher or school.
- The teacher can delete one student, a class or everything. A class is deleted by itself 60 days after its last day of school. Cloudflare keeps restorable copies for up to 7 days on its free plan and 30 on its paid one, so deleted data can last that much longer. If a copy is ever restored, students deleted since then are deleted again. To do that, a list of deleted random ids is kept for 45 days.
