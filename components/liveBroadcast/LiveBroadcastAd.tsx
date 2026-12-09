"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import LangUseParams from "@/translate/LangUseParams";
import TranslateHook from "@/translate/TranslateHook";
import { useGetLiveBroadcastQuery } from "@/store/studentHome/studentHomeApi";
import {
  formatClockPeriod,
  gregorianToHijri,
  gregorianWeekday,
  isBroadcastAnnouncementOpen,
} from "@/lib/liveBroadcast/schedule";

function highlightDates(text: string, dates: readonly string[]) {
  const visible = dates.filter(Boolean);
  if (!visible.length) return text;
  const pattern = new RegExp(
    `(${visible.map((date) => date.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "g",
  );
  return text.split(pattern).map((part, index) =>
    visible.includes(part) ? (
      <span
        key={`${part}-${index}`}
        dir="ltr"
        className="inline-block font-bold text-[#9f854e]"
      >
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

function KaabaIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0"
    >
      <path d="M12 2.5 4.5 6.2h15L12 2.5z" fill="#1c1c1c" />
      <path d="M12 3.6 7.4 5.8h9.2L12 3.6z" fill="#c6a15b" />
      <rect x="4.5" y="6.2" width="15" height="14.3" rx="0.6" fill="#1c1c1c" />
      <rect x="4.5" y="9.2" width="15" height="2.1" fill="#c6a15b" />
      <rect x="10.3" y="13.1" width="3.4" height="7.4" rx="0.3" fill="#c6a15b" />
    </svg>
  );
}

const LiveBroadcastAd = () => {
  const lang = LangUseParams() === "en" ? "en" : "ar";
  const translate = TranslateHook();
  const t = translate?.pages?.liveBroadcast;
  const [dismissed, setDismissed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: broadcast } = useGetLiveBroadcastQuery(
    { lang },
    { pollingInterval: 60_000 },
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (
    dismissed ||
    !t ||
    !broadcast ||
    !isBroadcastAnnouncementOpen(broadcast, now)
  ) {
    return null;
  }

  const gregorian =
    broadcast.broadcastDate || broadcast.startsAt.slice(0, 10);
  const hijri = gregorianToHijri(gregorian);
  const weekday = gregorianWeekday(gregorian, lang);
  const clockLabel = formatClockPeriod(broadcast.startTime, lang);
  const watchHref = `/${lang}/live-broadcast`;

  return (
    <>
      <style>{`
        @keyframes broadcast-enter {
          from { opacity: 0; transform: translateX(36px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes broadcast-dot {
          0% { transform: scale(1); opacity: 0.7; }
          70% { transform: scale(1.8); opacity: 0; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        .broadcast-card {
          animation: broadcast-enter 0.55s ease-out both;
        }
        .broadcast-dot {
          animation: broadcast-dot 1.8s ease-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .broadcast-card, .broadcast-dot { animation: none; }
        }
      `}</style>

      <div className="pointer-events-none fixed top-24 right-3 bottom-4 z-40 flex items-center sm:right-5">
        <aside
          className="broadcast-card pointer-events-auto max-h-[calc(100dvh-8rem)] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-[#efe6d4] bg-white shadow-[0_16px_40px_rgba(66,76,97,0.18)]"
          role="region"
          aria-label={t.region}
        >
          <div className="h-1.5 bg-[#9f854e]" />

          <div className="flex items-center justify-between gap-3 bkMainColor px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                <span className="broadcast-dot absolute inline-flex h-full w-full rounded-full bg-[#ef4444]" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
              </span>
              <p className="text-sm font-bold text-white">{t.eyebrow}</p>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label={t.close}
              className="flex h-7 w-7 items-center justify-center rounded-full text-white transition hover:bg-white/15"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="none"
                aria-hidden
              >
                <path
                  d="M3 3l8 8M11 3L3 11"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          <div className="p-4">
            {broadcast.description ? (
              <p className="text-[13px] leading-6 text-[#424c61]">
                {highlightDates(broadcast.description, [gregorian, hijri])}
              </p>
            ) : null}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#f5f3ed] px-3 py-2">
                <p className="text-[11px] text-[#737373]">{t.gregorianLabel}</p>
                <p className="mt-0.5 text-sm font-bold text-[#9f854e]" dir="ltr">
                  {gregorian}
                </p>
              </div>
              <div className="rounded-xl bg-[#f5f3ed] px-3 py-2">
                <p className="text-[11px] text-[#737373]">{t.hijriLabel}</p>
                <p className="mt-0.5 text-sm font-bold text-[#9f854e]" dir="ltr">
                  {hijri}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[#e7dcc6] bg-[#fbf8f2] px-3 py-2.5">
              <p className="mb-1 text-xs font-bold text-[#9f854e]">
                {t.timeLabel}
              </p>
              <p className="text-[12.5px] leading-6 text-[#424c61]">
                {weekday ? <span>{weekday}</span> : null}
                {weekday ? <span> — </span> : null}
                <span>
                  {t.hourLabel} : {clockLabel}
                </span>
              </p>
            </div>

            <div className="mt-2 rounded-xl border border-[#e7dcc6] bg-[#fbf8f2] px-3 py-2.5">
              <p className="flex items-center justify-center gap-2 text-[12.5px] font-bold leading-6 text-[#9f854e]">
                <KaabaIcon />
                <span>{t.makkahTime}</span>
              </p>
            </div>

            <Link
              href={watchHref}
              className="mt-3 flex w-full cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-white scoundBgColor hover:opacity-95"
            >
              {t.watch}
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
};

export default LiveBroadcastAd;
