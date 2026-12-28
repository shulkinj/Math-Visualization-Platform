import type { ReactNode } from "react";
import { SiteFooter } from "../components/SiteFooter";
import { CLASS_MODE } from "./common";
import { TopBar } from "./site/TopBar";

/** `#/privacy`: docs/PRIVACY.md in short, for families. Change them together. */
export default function PrivacyPage() {
  return (
    <div className="site-page">
      <TopBar section={null} />
      <main className="reading">
        <h1>Privacy</h1>
        <p>
          You can use this site without an account and without saying who you are. It has no ads, no trackers and no
          analytics.
        </p>
        <Part title="Learn">
          <li>Opening an activity, or a link from a teacher, sends nothing about you anywhere and sets no cookies.</li>
          <li>Links a teacher saves stay in that teacher's browser.</li>
        </Part>
        <Part title="Practice">
          <li>Your answers are checked on your own device. They aren't sent or saved, even for you.</li>
          <li>When you close the page, they're gone.</li>
        </Part>
        <Part title="Play">
          <li>
            Students join with a nickname. They pick from made-up names unless the teacher lets them type one, so no
            real names are needed.
          </li>
          <li>
            The game runs in the teacher's browser. Our server only passes messages between the people in a room, and
            doesn't store names, moves or scores.
          </li>
          <li>
            A room is deleted when the teacher closes it, 10 minutes after the teacher leaves, or after 4 hours,
            whichever is first.
          </li>
          <li>Playing alone against bots sends nothing.</li>
        </Part>
        {CLASS_MODE && (
          <Part title="Signing in for class">
            <li>
              This part is still being tested, with made-up students only. It opens to real students once their school
              has agreed to it.
            </li>
            <li>
              Students sign in with a card. We don't ask for a name, email address, photo or birthday. Online, a student
              is a seat number, and the list of names stays on the teacher's computer.
            </li>
            <li>
              We keep homework answers, whether they were right, tries, hints, and roughly how long each took. They are
              used only for the class.
            </li>
            <li>To see what is kept about a student, or have it deleted, ask the student's teacher or school.</li>
          </Part>
        )}
        <Part title="Always">
          <li>Nothing about anyone is sold, used for ads or sent to an AI service.</li>
          <li>We don't build profiles of the people who visit.</li>
          <li>
            Like any website, ours is delivered by a hosting company, which handles visitors' internet addresses to do
            it.
          </li>
        </Part>
      </main>
      <SiteFooter />
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <ul>{children}</ul>
    </section>
  );
}
