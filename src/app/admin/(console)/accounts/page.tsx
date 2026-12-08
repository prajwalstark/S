import { AccountsView } from "@/components/admin/accounts-view";

export const metadata = { title: "All accounts" };

export default function AdminAccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AccountsView path="/admin/accounts" searchParams={searchParams} />;
}
