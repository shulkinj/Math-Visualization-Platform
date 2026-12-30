import { SignOut } from "../../components/site/SignOut";
import { SignInLinks, TopBar as Bar, type SectionName } from "../../components/site/TopBar";
import { useSignedIn } from "../../components/site/useSignedIn";
import { CLASS_MODE } from "../common";
import { leave, useKnown } from "./mine";

/** The bar for Learn, Practice, Play and everything in them. The class pages have the same one. */
export function TopBar({ section }: { section: SectionName | null }) {
  return (
    <Bar section={section}>
      <Account />
    </Bar>
  );
}

/** The ways to sign in, or the way out. Only where class mode is on. Drawing it never asks the server anything. */
export function Account() {
  const role = useSignedIn();
  const home = useKnown();
  if (!CLASS_MODE) return null;
  if (!role) return <SignInLinks />;
  const who = home && { seat: home.seat, nickname: home.nickname.approved?.name ?? null };
  return <SignOut role={role} who={who} leave={(anyway) => leave(role, anyway)} />;
}
