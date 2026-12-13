import type { Metadata } from "next";
import Header from "@/components/header/Header";
import LiveBroadcastWatch from "@/components/liveBroadcast/LiveBroadcastWatch";

export const metadata: Metadata = {
  title: "البث المباشر - اكاديمية سرج",
  description: "مشاهدة البث المباشر لأكاديمية سرج",
};

export default function LiveBroadcastPage() {
  return (
    <div className="relative">
      <header className="absolute top-0 left-0 z-50 w-full bg-transparent">
        <Header />
      </header>
      <LiveBroadcastWatch />
    </div>
  );
}
