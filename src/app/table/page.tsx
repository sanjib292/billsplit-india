import type { Metadata } from "next";
import { FriendScreen } from "@/components/friend-screen";

export const metadata: Metadata = {
  title: "Tap what you had",
  // Each table's address is a private link.
  robots: { index: false },
};

export default function TablePage() {
  return <FriendScreen />;
}
