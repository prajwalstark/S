import { Suspense } from "react";
import { AccountsTable } from "@/components/admin/accounts-table";
import { AdminPageHeader, FilterBar, FilterSelect } from "@/components/admin/admin-ui";
import type { AppRole } from "@/lib/types";
import type { AccountType } from "@/lib/validation/admin";
import { listAccounts, listEventOptions } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

const COPY: Record<"all" | AppRole, { eyebrow: string; title: string; description: string }> = {
  all: { eyebrow: "User & guest management", title: "All accounts", description: "Every registered user, guest and administrator. Passwords are never visible — only reset." },
  guest: {
    eyebrow: "User & guest management",
    title: "Guest accounts",
    description: "Username-based accounts you create for people without an email sign-up. They change their temporary password at first sign-in and land on their personal dashboard.",
  },
  admin: { eyebrow: "User & guest management", title: "Administrators", description: "Accounts with full access to the control center, including every assignment. Keep this list short." },
  participant: { eyebrow: "User & guest management", title: "Regular users", description: "People who signed up with an email address." },
};

export async function AccountsView({ role, path, searchParams }: { role?: AppRole; path: string; searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin(path);
  const params = await searchParams;
  const [accounts, events] = await Promise.all([listAccounts({ role: role ?? (params.type as AppRole | undefined), q: params.q, status: params.status }), listEventOptions()]);
  const copy = COPY[role ?? "all"];
  const defaultType: AccountType = role === "admin" ? "admin" : role === "participant" ? "participant" : "guest";

  return (
    <>
      <AdminPageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <FilterBar q={params.q} placeholder="Search name, username or email…">
        {!role && (
          <FilterSelect
            name="type"
            label="Account type"
            value={params.type}
            options={[
              { value: "", label: "All types" },
              { value: "admin", label: "Administrators" },
              { value: "participant", label: "Regular users" },
              { value: "guest", label: "Guests" },
            ]}
          />
        )}
        <FilterSelect
          name="status"
          label="Status"
          value={params.status}
          options={[
            { value: "", label: "Any status" },
            { value: "active", label: "Active" },
            { value: "deactivated", label: "Deactivated" },
          ]}
        />
      </FilterBar>
      <Suspense>
        <AccountsTable
          accounts={accounts}
          events={events.map((e) => ({ id: e.id, name: e.name }))}
          defaultType={defaultType}
          currentUserId={admin.id}
          startCreating={params.new === "1"}
        />
      </Suspense>
    </>
  );
}
