import { redirect } from "next/navigation";
import { login } from "../actions";
import { ActionForm } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth";

export default async function Login() {
  if (await currentUser()) redirect("/");
  return (
    <main className="phone">
      <h1>Staff attendance</h1>
      <ActionForm action={login} submit="Log in" className="stack">
        <label>Username <input name="username" required autoCapitalize="none" autoComplete="username" /></label>
        <label>Password <input name="password" type="password" required autoComplete="current-password" /></label>
      </ActionForm>
    </main>
  );
}
