import { readCurrentUser } from "./readEntities";

// Server actions can be called directly by anyone, not only from the page
// that shows the button, so each one checks who is calling it. The role is in
// app_metadata, which users can't change themselves.
export async function requireRole(role: string) {
  const { currentUser } = await readCurrentUser();

  if (!currentUser?.user || currentUser.user.app_metadata?.role !== role) {
    throw new Error("not allowed");
  }

  return currentUser.user;
}
