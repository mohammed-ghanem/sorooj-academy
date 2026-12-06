"use client";

import { useState } from "react";
import LangUseParams from "@/translate/LangUseParams";

// آخر يوم يظهر فيه الإعلان. غيّر هذا التاريخ للتحكم في موعد الإغلاق.
const AD_END_DATE = "2026-12-07";

function isPastAdEndDate(endDate: string) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return today > endDate;
}

const STUDY_START_NOTICE = {
  gregorian: "2026-12-06",
  hijri: "1448-06-26",
  ar: {
    region: "إعلان بداية الدراسة",
    close: "إغلاق الإعلان",
    eyebrow: "تذكير",
    message:
      "نذكرك بأن موعد بداية الدراسة (ميلادي) 2026-12-06، و(هجري) 1448-06-26. نرجو البدء في الدراسة عند حلول الموعد عبر الموقع الرسمى للمنصة.",
    noticeTitle: "تنبيه هام",
    notice:
      "إذا لم تبدأ الدراسة خلال 14 يوماً بعد موعد بداية الدراسة وفق الإعدادات، سيُعتبر حسابك غير ملتحق بالبرنامج ويُزال ربطك بالدفعة.",
    gregorianLabel: "ميلادي",
    hijriLabel: "هجري",
  },
  en: {
    region: "Study start announcement",
    close: "Close announcement",
    eyebrow: "Reminder",
    message:
      "We remind you that the study start date is 2026-12-06 (Gregorian) and 1448-06-26 (Hijri). Please begin studying through the official platform website once the date arrives.",
    noticeTitle: "Important notice",
    notice:
      "If you do not start studying within 14 days after the study start date according to the settings, your account will be considered not enrolled in the program and your link to the cohort will be removed.",
    gregorianLabel: "Gregorian",
    hijriLabel: "Hijri",
  },
} as const;

function highlightDates(text: string, dates: readonly string[]) {
  const pattern = new RegExp(
    `(${dates.map((date) => date.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "g",
  );
  return text.split(pattern).map((part, index) =>
    dates.includes(part) ? (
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

const Ads = () => {
  const lang = LangUseParams() === "en" ? "en" : "ar";
  const copy = STUDY_START_NOTICE[lang];
  const [open, setOpen] = useState(true);

  if (!open || isPastAdEndDate(AD_END_DATE)) return null;

  return (
    <>
      <style>{`
        @keyframes ads-enter {
          from { opacity: 0; transform: translateX(36px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes ads-float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-7px); }
        }
        @keyframes ads-dot {
          0% { transform: scale(1); opacity: 0.7; }
          70% { transform: scale(1.8); opacity: 0; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        .ads-card {
          animation: ads-enter 0.55s ease-out both, ads-float 3.8s ease-in-out 0.55s infinite;
        }
        .ads-dot {
          animation: ads-dot 1.8s ease-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ads-card, .ads-dot { animation: none; }
        }
      `}</style>

      <div className="pointer-events-none fixed top-24 right-3 bottom-4 z-40 flex items-center sm:right-5">
        <aside
          className="ads-card pointer-events-auto w-[min(21rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-[#efe6d4] bg-white shadow-[0_16px_40px_rgba(66,76,97,0.18)]"
          role="region"
          aria-label={copy.region}
        >
          <div className="h-1.5 bg-[#9f854e]" />

          <div className="flex items-center justify-between gap-3 bkMainColor px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                <span className="ads-dot absolute inline-flex h-full w-full rounded-full bg-[#22c55e]" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
              </span>
              <p className="text-sm font-bold text-white">{copy.eyebrow}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={copy.close}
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
            <p className="text-[13px] leading-6 text-[#424c61]">
              {highlightDates(copy.message, [
                STUDY_START_NOTICE.gregorian,
                STUDY_START_NOTICE.hijri,
              ])}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#f5f3ed] px-3 py-2">
                <p className="text-[11px] text-[#737373]">
                  {copy.gregorianLabel}
                </p>
                <p
                  className="mt-0.5 text-sm font-bold text-[#9f854e]"
                  dir="ltr"
                >
                  {STUDY_START_NOTICE.gregorian}
                </p>
              </div>
              <div className="rounded-xl bg-[#f5f3ed] px-3 py-2">
                <p className="text-[11px] text-[#737373]">{copy.hijriLabel}</p>
                <p
                  className="mt-0.5 text-sm font-bold text-[#9f854e]"
                  dir="ltr"
                >
                  {STUDY_START_NOTICE.hijri}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[#e7dcc6] bg-[#fbf8f2] px-3 py-2.5">
              <p className="mb-1 text-xs font-bold text-[#9f854e]">
                {copy.noticeTitle}
              </p>
              <p className="text-[12.5px] leading-6 text-[#424c61]">
                {copy.notice}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
};

export default Ads;
