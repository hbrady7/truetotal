import type { Metadata } from "next";
import { Checker } from "@/components/checker/checker";

export const metadata: Metadata = {
  title: "Check my bill",
  description: "Add a PDF of a medical bill and see possible mistakes, your rights and letters to fix it. Read on your device.",
};

export default function CheckPage() {
  return <Checker />;
}
