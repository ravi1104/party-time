import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/components/auth-form";

export const runtime = "nodejs";

export default async function Home() {
  const session = await auth();

  if (session?.user) {
    redirect("/room/private");
  }

  return <AuthForm />;
}
