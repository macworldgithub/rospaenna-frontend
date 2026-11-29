import type { Metadata } from "next";
import StaffConsole from "./StaffConsole";

export const metadata: Metadata = {
  title: "Staff Console | Rosapenna",
  robots: { index: false, follow: false },
};

export default function StaffPage() {
  return <StaffConsole />;
}
