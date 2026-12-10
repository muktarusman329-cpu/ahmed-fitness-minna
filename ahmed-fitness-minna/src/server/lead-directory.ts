import "server-only";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getLeadsCollection } from "@/lib/mongodb";

export type LeadDirectoryEntry = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  interest: string;
  message: string | null;
  createdAt: string;
};

export async function listLeadEnquiries(
  actor: AuthActor,
  limit = 200,
): Promise<LeadDirectoryEntry[]> {
  const administrator = actor.role === "Owner" || actor.role === "Administrator";
  if (!administrator || !hasPermission(actor, "leads:read")) {
    throw new Error("You do not have permission to view enquiries.");
  }

  const leads = await getLeadsCollection();
  const rows = await leads
    .find({})
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 500))
    .toArray();

  return rows.map((row, index) => ({
    id: row._id?.toHexString() ?? `${row.createdAt.getTime()}-${index}`,
    name: row.name,
    phone: row.phone,
    email: row.email ?? null,
    interest: row.interest,
    message: row.message ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}
