import type { Metadata } from "next";
import LiveBroadcastWatch from "@/components/liveBroadcast/LiveBroadcastWatch";

export const metadata: Metadata = {
  title: "البث المباشر - اكاديمية سرج",
  description: "مشاهدة البث المباشر لأكاديمية سرج",
};

export default function LiveBroadcastPage() {
  return <LiveBroadcastWatch />;
}
