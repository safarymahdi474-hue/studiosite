import { redirect } from "next/navigation";
import { getSessionUser } from "../lib/session";
import { Section } from "./workspace-host";
export default async function Page() {
  if (!(await getSessionUser())) redirect("/login");
  return <Section name="dashboard" />;
}
