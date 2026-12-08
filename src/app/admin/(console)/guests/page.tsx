import { AccountsView } from "@/components/admin/accounts-view";

export const metadata = { title: "Guest accounts" };

export default function AdminGuestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AccountsView role="guest" path="/admin/guests" searchParams={searchParams} />;
}
