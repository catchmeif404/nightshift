// An account is { id: string, role: string } with a role from Role.
export const Role = { Viewer: "viewer", Editor: "editor", Admin: "admin" };

export function findAccount(accounts, id) {
  return accounts.find((account) => account.id === id);
}
