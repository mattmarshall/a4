import type { Metadata } from "next";
import { LettersDemo } from "@/components/LettersDemo";

export const metadata: Metadata = {
  title: "Letters demo · A4",
  description:
    "Review, seal, and deliver one-page handoff letters in a sample repository. Runs in your browser; nothing is saved or sent.",
};

export default function LettersDemoPage() {
  return <LettersDemo />;
}
