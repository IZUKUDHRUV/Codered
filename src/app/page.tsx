import { getAuthenticatedUser } from "@/lib/api-auth";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  return <AppShell initialUser={user} />;
}
