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
        <h1>Privacy Notice</h1>
        <p>
          This notice describes how information is collected, used, disclosed and retained when you use this website.
          The site may be used without an account and without providing personal information. It does not contain
          advertising, tracking technologies or analytics.
        </p>
        <Part title="Learn">
          <li>
            Accessing an activity, whether directly or through a link provided by a teacher, does not result in the
            collection of personal information or the use of cookies.
          </li>
          <li>Links saved by a teacher are stored locally in that teacher's browser and are not transmitted to us.</li>
        </Part>
        <Part title="Practice">
          <li>
            Responses are evaluated locally on the user's device. They are not transmitted to us, and they are not
            stored.
          </li>
          <li>Responses are discarded when the page is closed.</li>
        </Part>
        <Part title="Play">
          <li>
            Students participate in classroom games under a nickname. Nicknames are selected from a list of generated
            names unless the teacher permits students to enter their own. A real name is not required.
          </li>
          <li>
            Games are operated from the teacher's browser. Our server transmits messages between participants in the
            same room and does not store nicknames, moves or scores.
          </li>
          <li>
            Room data is deleted upon the earliest of the following: the teacher closes the room; 10 minutes elapse
            after the teacher disconnects; or 4 hours elapse after the room is opened.
          </li>
          <li>Games played individually against automated opponents do not transmit any information to us.</li>
        </Part>
        {CLASS_MODE && (
          <Part title="Class accounts">
            <li>
              Class accounts are under evaluation using fictitious student records only. They will not be made available
              to students until the students' school has given its approval.
            </li>
            <li>
              Students sign in using a code issued by their teacher. We do not collect a student's name, email address,
              photograph or date of birth. Student records are identified in our systems by seat number, and the list
              associating seat numbers with names is retained solely on the teacher's computer.
            </li>
            <li>
              A student may propose a nickname. It is visible only to the student and the teacher until the teacher
              approves it, after which the student may use it in classroom games. A nickname that is refused or
              withdrawn by the teacher is deleted. Students are instructed not to use their real names.
            </li>
            <li>
              We collect and retain homework responses, whether each response was correct, the number of attempts, the
              use of hints, and the approximate time spent on each problem. This information is used solely for the
              educational purposes of the class.
            </li>
            <li>
              Requests to access or delete a student's records should be directed to the student's teacher or school.
            </li>
          </Part>
        )}
        <Part title="Use and disclosure">
          <li>
            We do not sell personal information, use it for advertising, or disclose it to artificial intelligence
            services.
          </li>
          <li>We do not create profiles of visitors.</li>
          <li>
            This website is delivered by a third-party hosting provider, which processes visitors' IP addresses as
            necessary to provide that service.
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
