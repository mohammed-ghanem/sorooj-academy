"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import TopNotificationHeaderSkeleton, {
  TopNotificationTextSkeleton,
} from "@/components/skeletons/TopNotificationHeaderSkeleton";
import ar from "@/app/dictionaries/ar.json";
import en from "@/app/dictionaries/en.json";
import { hasAccessToken } from "@/lib/auth/studentGate";
import { useGetAppContactsQuery } from "@/store/staticPages/staticPagesApi";
import LangUseParams from "@/translate/LangUseParams";

function toWhatsAppHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(wa\.me|chat\.whatsapp\.com)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8) return "";
  return `https://wa.me/${digits}`;
}

type TopNotifcationHeaderProps = {
  initialLoggedIn: boolean;
};

const TopNotifcationHeader = ({ initialLoggedIn }: TopNotifcationHeaderProps) => {
  const lang = LangUseParams();
  const pathname = usePathname();
  const locale = lang === "en" ? "en" : "ar";
  const banner = (locale === "en" ? en : ar).home.whatsappBanner;
  const [loggedIn, setLoggedIn] = useState<boolean | null>(initialLoggedIn);
  const noticeRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const sync = () => {
      const next = hasAccessToken();
      setLoggedIn((current) => (current === next ? current : next));
    };
    sync();
    window.addEventListener("sorooj-auth-session", sync);
    return () => window.removeEventListener("sorooj-auth-session", sync);
  }, [pathname]);

  const { data: contacts, isLoading, isUninitialized } = useGetAppContactsQuery(
    { lang: locale },
    { skip: !loggedIn, refetchOnMountOrArgChange: true },
  );

  const textReady = Boolean(banner.message && banner.join);
  const waitingForText =
    !textReady || ((isLoading || isUninitialized) && !contacts);

  useLayoutEffect(() => {
    const node = noticeRef.current;
    const root = document.documentElement;
    if (!node) {
      root.style.removeProperty("--student-notice-h");
      return;
    }

    const apply = () => {
      root.style.setProperty("--student-notice-h", `${node.offsetHeight}px`);
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--student-notice-h");
    };
  }, [loggedIn, waitingForText]);

  if (loggedIn === null) {
    return (
      <TopNotificationHeaderSkeleton
        noticeRef={noticeRef}
        message={banner.message}
        joinLabel={banner.join}
      />
    );
  }
  if (!loggedIn) return null;

  const href = toWhatsAppHref(contacts?.whatsapp || contacts?.phones?.[0] || "");

  return (
    <div ref={noticeRef} data-student-notice="" className="w-full px-3 pt-3 sm:px-4">
      <div
        className="flex w-full md:w-1/2 mx-auto flex-col items-center justify-center gap-2.5 rounded-xl bkMainColor px-4 py-2.5 shadow-sm sm:flex-row sm:gap-4 sm:px-6"
        role="region"
        aria-label={banner.region}
        aria-busy={waitingForText}
      >
        <p className="flex min-w-0 items-center gap-2.5 text-center text-[13px] font-semibold leading-6 text-[#f7f4ee] sm:text-sm sm:text-start">
          <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25D366] opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[#25D366] shadow-[0_0_0_3px_rgba(37,211,102,0.2)]" />
          </span>
          {waitingForText ? (
            <TopNotificationTextSkeleton text={banner.message} />
          ) : (
            <span>{banner.message}</span>
          )}
        </p>

        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="scoundBgColor inline-flex w-full shrink-0 items-center justify-center rounded-lg px-4 py-2 text-sm text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9F854E] sm:w-auto"
          >
            {banner.join}
          </a>
        ) : (
          <button
            type="button"
            disabled={waitingForText}
            onClick={() => toast.info(banner.empty)}
            className="scoundBgColor inline-flex w-full shrink-0 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9F854E] disabled:cursor-default disabled:hover:opacity-100 sm:w-auto"
          >
            {banner.join}
          </button>
        )}
      </div>
    </div>
  );
};

export default TopNotifcationHeader;
