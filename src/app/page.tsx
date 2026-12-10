import MedipulseApp from "@/components/medipulse-app";
import { connection } from "next/server";

export default async function Home() {
  await connection();
  return <MedipulseApp />;
}
