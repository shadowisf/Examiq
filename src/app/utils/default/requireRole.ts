import { readCurrentUser } from "./readEntities";

// Server actions can be called directly by anyone, not only from the page
// that shows the button, so each one checks who is calling it.
export async function requireRole(role: string) {
  const { currentUser } = await readCurrentUser();

  if (!currentUser?.user || currentUser.user.user_metadata?.role !== role) {
    throw new Error("not allowed");
  }

  return currentUser.user;
}
