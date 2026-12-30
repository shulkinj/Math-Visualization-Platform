import type { Leaving } from "../components/site/SignOut";
import { signOut } from "./api";
import { tellOtherTabs } from "./useSession";

/** Signs a teacher out, and then out of the login service. */
export async function leaveTeacher(): Promise<Leaving> {
  const reply = await signOut();
  if (!reply.ok) return "failed";
  tellOtherTabs();
  if (reply.data.next) location.assign(reply.data.next);
  return "left";
}
