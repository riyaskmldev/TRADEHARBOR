import { redirect } from "next/navigation";
import { getUser } from "@/server/auth";
import { LoginForm } from "./sign-in-form";
export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return <LoginForm />;
}
