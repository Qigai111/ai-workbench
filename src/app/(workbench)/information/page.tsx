import { redirect } from "next/navigation";

export default function InformationPage() {
  redirect("/resources?kind=updates");
}
