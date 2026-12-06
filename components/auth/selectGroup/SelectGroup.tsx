"use client";

import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import HeroAuth from "../heroAuth/HeroAuth";
import TranslateHook from "@/translate/TranslateHook";
import LangUseParams from "@/translate/LangUseParams";
import logo from "@/public/assets/images/logoo.png";
import GlobeBtn from "@/components/header/GlobeBtn";
import {
  SelectAuthHeaderDescriptionSkeleton,
  SelectAuthHeaderSectionSkeleton,
  SelectAuthHeaderTitleSkeleton,
} from "@/components/skeletons/SelectAuthSkeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAppContactsQuery } from "@/store/staticPages/staticPagesApi";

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

function GroupIcon() {
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E7F8EF] text-[#128C7E] ring-1 ring-[#C8EBD9]">
      <svg
        viewBox="0 0 24 24"
        className="h-7 w-7"
        fill="currentColor"
        aria-hidden
      >
        <path d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.58 2 2.15 6.43 2.15 11.89c0 1.74.46 3.44 1.32 4.94L2 22l5.3-1.39a9.86 9.86 0 0 0 4.73 1.2h.01c5.46 0 9.89-4.43 9.89-9.89 0-2.64-1.03-5.12-2.88-6.99zM12.04 20.15h-.01a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.15.82.84-3.07-.2-.32a8.18 8.18 0 0 1-1.25-4.37c0-4.54 3.7-8.23 8.25-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.23 8.24zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.44.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.44-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.12.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.14-1.18-.06-.1-.23-.17-.48-.29z" />
      </svg>
    </span>
  );
}

const joinButtonClass =
  "mt-2 flex w-full cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-opacity scoundBgColor hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60";

const SelectGroup = () => {
  const lang = LangUseParams() ?? "ar";
  const translate = TranslateHook();
  const t = translate?.pages?.selectGroup;
  const isCopyReady = Boolean(t);
  const { data: contacts, isLoading, isFetching } = useGetAppContactsQuery({
    lang,
  });
  const linksLoading = (isLoading || isFetching) && !contacts;

  const groups = [
    {
      key: "men",
      title: t?.menTitle ?? "",
      href: toWhatsAppHref(contacts?.menGroup ?? ""),
    },
    {
      key: "women",
      title: t?.womenTitle ?? "",
      href: toWhatsAppHref(contacts?.whatsapp ?? ""),
    },
  ];

  return (
    <div>
      <HeroAuth fillScreen contentClassName="max-w-3xl ">
        <div className="mb-10 flex w-full flex-col items-center gap-6">
          <Link href={`/${lang}`}>
            <Image
              src={logo}
              alt=""
              width={140}
              height={48}
              className="h-auto w-35 object-contain"
              priority
            />
          </Link>

          <div className="relative w-full max-w-xl rounded-2xl boxBgOpacity p-6 shadow-lg ring-1 ring-black/5 md:max-w-3xl md:p-12">
            <div className="pointer-events-none absolute top-0 left-0">
              <Image
                src="/assets/images/line.svg"
                alt=""
                width={100}
                height={100}
              />
            </div>

            <div className="relative z-10 text-start">
              <div className="flex items-start justify-between gap-3">
                {isCopyReady ? (
                  <h1 className="min-w-0 flex-1 text-xl font-semibold mainColor md:text-2xl">
                    {t.title} <span className="scoundColor">{t.titleSpan}</span>
                  </h1>
                ) : (
                  <SelectAuthHeaderTitleSkeleton />
                )}
                <div className="relative z-20 me-10 shrink-0">
                  <GlobeBtn />
                </div>
              </div>
              {isCopyReady ? (
                <>
                  <p className="mt-2 text-sm font-semibold text-[#737373] md:text-sm">
                    {t.description}
                  </p>
                  <p className="mt-6 font-semibold mainColor md:text-base">
                    {t.sectionTitle}
                  </p>
                </>
              ) : (
                <>
                  <SelectAuthHeaderDescriptionSkeleton />
                  <SelectAuthHeaderSectionSkeleton />
                </>
              )}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
              {groups.map((group) => (
                <article
                  key={group.key}
                  className="flex w-full flex-col rounded-xl border-2 border-gray-200 bg-white p-4 md:min-h-55 md:p-5"
                >
                  <div className="flex flex-1 flex-col items-center gap-3 py-4">
                    <GroupIcon />
                    {isCopyReady ? (
                      <h2 className="text-base font-semibold mainColor md:text-lg">
                        {group.title}
                      </h2>
                    ) : (
                      <Skeleton className="h-6 w-36 rounded-md" />
                    )}
                  </div>
                  {linksLoading || !isCopyReady ? (
                    <Skeleton className="mt-2 h-10 w-full rounded-lg" />
                  ) : group.href ? (
                    <a
                      href={group.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={joinButtonClass}
                    >
                      {t.join}
                    </a>
                  ) : (
                    <button
                      type="button"
                      className={joinButtonClass}
                      onClick={() => toast.info(t.empty)}
                    >
                      {t.join}
                    </button>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      </HeroAuth>
    </div>
  );
};

export default SelectGroup;
