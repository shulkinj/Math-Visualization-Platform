# Privacy in classroom games

A plain summary for teachers, families and school IT. It covers the games (`#/host` and `#/play`). The visualizations send nothing anywhere.

**What students give:** a nickname. By default they pick from made-up names like "Brave Otter", so no real names are needed. There are no accounts, emails or passwords.

**Where the game runs:** in the teacher's browser. Student computers send their moves to it, and it sends each student only what that student may see.

**What the server does:** it passes messages between the teacher and students in the same room. While a room is open it keeps:

- scrambled (hashed) versions of the room key and of each student's seat ticket,
- random seat numbers, and when each one connected or dropped off.

It does not store or log names, moves, scores or any message. Messages, including nicknames, do pass through it on their way to the teacher.

**When it's deleted:** when the teacher closes the room, 10 minutes after the teacher disconnects, or 4 hours after the room opened, whichever is first.

**What stays on computers:** the teacher's browser saves the current game (nicknames and scores) so a refresh doesn't lose it, until the room is closed. A student's browser tab keeps its seat ticket until the tab closes.

**Third parties:** none in the pages themselves: no ads, analytics, trackers or outside fonts and scripts. If you host on Cloudflare, Cloudflare runs the server, and like any web host it handles visitors' IP addresses. On the school-network server, nothing leaves the building.

**Limits worth knowing:** a room code is short and is not a password. Anyone who has it can join until the teacher locks the room. The teacher can rename or remove anyone. The word filter is basic and will miss things.
