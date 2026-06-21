import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function DonateLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user) redirect("/");

  return children;
}
