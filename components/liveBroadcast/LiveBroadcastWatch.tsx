"use client";

import Image from "next/image";
import Link from "next/link";
import HeroAuth from "@/components/auth/heroAuth/HeroAuth";
import GlobeBtn from "@/components/header/GlobeBtn";
import { Skeleton } from "@/components/ui/skeleton";
import LangUseParams from "@/translate/LangUseParams";
import TranslateHook from "@/translate/TranslateHook";
import { useGetLiveBroadcastQuery } from "@/store/studentHome/studentHomeApi";
import { youtubeEmbedSrc } from "@/lib/liveBroadcast/schedule";
import logo from "@/public/assets/images/logoo.png";
import { useEffect, useState } from "react";

const LiveBroadcastWatch = () => {
  const lang = LangUseParams() ?? "ar";
  const translate = TranslateHook();
  const t = translate?.pages?.liveBroadcast;
  const isCopyReady = Boolean(t);
  const { data: broadcast, isLoading, isFetching } = useGetLiveBroadcastQuery({
    lang,
  });
  const [origin, setOrigin] = useState("");
  const loading = ((isLoading || isFetching) && broadcast === undefined) || !origin;
  const embedSrc =
    broadcast && origin ? youtubeEmbedSrc(broadcast, origin) : "";

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  return (
    <div>
      <HeroAuth fillScreen contentClassName="max-w-3xl">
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
                    {t.watchTitle}{" "}
                    <span className="scoundColor">{t.watchTitleSpan}</span>
                  </h1>
                ) : (
                  <Skeleton className="h-8 w-56 rounded-md" />
                )}
                <div className="relative z-20 me-10 shrink-0">
                  <GlobeBtn />
                </div>
              </div>
              {broadcast?.description ? (
                <p className="mt-2 text-sm font-semibold text-[#737373] md:text-sm">
                  {broadcast.description}
                </p>
              ) : null}
            </div>

            <article className="relative z-10 mt-6 overflow-hidden rounded-xl border-2 border-gray-200 bg-white p-3">
              {loading ? (
                <Skeleton className="aspect-video w-full rounded-lg" />
              ) : embedSrc ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
                  <iframe
                    src={embedSrc}
                    title={t?.watchTitleSpan ?? "Live broadcast"}
                    className="absolute inset-0 h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
              ) : (
                <p className="px-3 py-10 text-center text-sm text-[#737373]">
                  {t?.unavailable ?? ""}
                </p>
              )}
            </article>
          </div>
        </div>
      </HeroAuth>
    </div>
  );
};

export default LiveBroadcastWatch;
