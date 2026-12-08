import { AccountsView } from "@/components/admin/accounts-view";

export const metadata = { title: "Administrators" };

export default function AdminAdministratorsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AccountsView role="admin" path="/admin/administrators" searchParams={searchParams} />;
}
