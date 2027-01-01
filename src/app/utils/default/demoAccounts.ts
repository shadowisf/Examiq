// The sign-in page shows these logins to everyone, so the accounts can't be
// edited or deleted from the app.
export const demoAccounts: Record<string, string> = {
  admin: "admin@email.com",
  student: "john@email.com",
  teacher: "jane@email.com",
};

export function isDemoAccount(email?: string) {
  return !!email && Object.values(demoAccounts).includes(email.toLowerCase());
}
