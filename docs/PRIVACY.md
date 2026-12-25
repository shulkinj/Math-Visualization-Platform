# Privacy

A plain summary for teachers, families and school IT.

- [Activities](#activities): no accounts, and nothing is sent anywhere
- [Classroom games](#classroom-games): nicknames only
- [Class mode](#class-mode): optional sign-in, not in use yet

Activities and games never use an account, even in a browser that is signed in to class mode. An automatic test checks this.

## Activities

Opening an activity or a link from a teacher sends nothing anywhere and sets no cookies. Links a teacher saves stay in the teacher's browser.

## Classroom games

This covers `#/host` and `#/play`.

**What students give:** a nickname. By default they pick from made-up names like "Brave Otter", so no real names are needed. Games use no accounts, emails or passwords.

**Where the game runs:** in the teacher's browser. Student computers send their moves to it, and it sends each student only what that student may see.

**What the server does:** it passes messages between the teacher and students in the same room. While a room is open it keeps:

- scrambled (hashed) versions of the room key and of each student's seat ticket,
- random seat numbers, and when each one connected or dropped off.

It does not store or log names, moves, scores or any message. Messages, including nicknames, do pass through it on their way to the teacher.

**When it's deleted:** when the teacher closes the room, 10 minutes after the teacher disconnects, or 4 hours after the room opened, whichever is first.

**What stays on computers:** the teacher's browser saves the current game (nicknames and scores) so a refresh doesn't lose it, until the room is closed. A student's browser tab keeps its seat ticket until the tab closes.

**Third parties:** none in the pages themselves: no ads, analytics, trackers or outside fonts and scripts. If you host on Cloudflare, Cloudflare runs the server, and like any web host it handles visitors' IP addresses. On the school-network server, nothing leaves the building.

**Limits worth knowing:** a room code is short and is not a password. Anyone who has it can join until the teacher locks the room. The teacher can rename or remove anyone. The word filter is basic and will miss things.

## Class mode

_Draft. Class mode isn't finished and no real students use it. This describes what is built now, then what is planned. It must be completed and agreed with the school before launch: see the [launch list](CLASS_MODE_LAUNCH.md)._

**Built now: teacher sign-in only**

- The teacher signs in through Cloudflare Access, a login service run by Cloudflare. It handles the teacher's email address.
- Our database keeps random ids, a scrambled (hashed) version of the teacher's email address, a hashed version of the sign-in token, and when the session was started and last used. It holds no names and nothing about students.
- One cookie keeps the teacher signed in. It ends with the browser, after 30 minutes without use, or after 8 hours. Signing out ends it on the server too.

**Planned for students**

- Students sign in with a code on a card. No name, email address, photo, birthday or ID number is collected.
- Results are stored by seat number ("Period 2, Seat 12") on Cloudflare in the United States. The list matching seats to names stays on the teacher's computer.
- These are still student records, because the teacher can match them to students. They will be used only for the class, never for ads, and never sent to an AI service.
- The teacher can delete one student, a class or everything. By default data is deleted 60 days after the school year ends. Cloudflare keeps restorable copies for up to 7 days on its free plan and 30 on its paid one, so deleted data can last that much longer.
