"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import HeroEnrollButton from "@/components/homePage/HeroEnrollButton";
import HeroSectionSkeleton from "@/components/skeletons/HeroSectionSkeleton";
import { isStudentEnrolledFromCookie } from "@/lib/auth/studentGate";
import { useGetEnrollmentStatusQuery } from "@/store/studentHome/studentHomeApi";
import LangUseParams from "@/translate/LangUseParams";
import TranslateHook from "@/translate/TranslateHook";

function batchBadgeText(
  hero: {
    batchBadge?: string;
    batchBadgeOpen?: string;
    batchBadgeClosed?: string;
  },
  enrollment:
    | {
      isEnrollmentOpen: boolean;
      startYear: number | null;
      endYear: number | null;
    }
    | undefined,
): string {
  if (!enrollment) {
    return hero.batchBadge ?? "";
  }

  if (!enrollment.isEnrollmentOpen) {
    return hero.batchBadgeClosed ?? hero.batchBadge ?? "";
  }

  const start = enrollment.startYear != null ? String(enrollment.startYear) : "";
  const end = enrollment.endYear != null ? String(enrollment.endYear) : "";
  const template = hero.batchBadgeOpen ?? hero.batchBadge ?? "";

  return template.replace("{startYear}", start).replace("{endYear}", end);
}

const HeroSection = () => {
  const lang = LangUseParams();
  const translate = TranslateHook();
  const hero = translate?.home?.hero;
  const [enrolled, setEnrolled] = useState(false);
  const locale = lang === "en" ? "en" : "ar";
  const {
    data: enrollment,
    isLoading,
    isUninitialized,
    isFetching,
    isError,
  } = useGetEnrollmentStatusQuery({ lang: locale });

  const showHeroSkeleton =
    !translate ||
    !hero ||
    isUninitialized ||
    isLoading ||
    (isFetching && !enrollment && !isError);

  const badge = hero ? batchBadgeText(hero, enrollment) : "";

  useEffect(() => {
    const syncEnrollmentState = () => {
      setEnrolled(isStudentEnrolledFromCookie());
    };

    syncEnrollmentState();
    window.addEventListener("sorooj-auth-session", syncEnrollmentState);

    return () =>
      window.removeEventListener("sorooj-auth-session", syncEnrollmentState);
  }, []);

  return (
    <div className="relative">
      <section className="studentNoticeClear relative h-screen w-full flex items-center justify-center overflow-hidden">
        <div className="absolute left-0 top-0  w-100 h-screen!">
          <Image
            src="/assets/images/frame2.png"
            alt=""
            fill
            sizes="(max-width: 768px) 40vw, 400px"
            quality={70}
            className="object-cover object-left opacity-100"
          />
        </div>

        <div className="absolute right-0 top-0  w-100 h-screen!">
          <Image
            src="/assets/images/frame1.png"
            alt=""
            fill
            sizes="(max-width: 768px) 40vw, 400px"
            quality={70}
            className="object-cover object-right opacity-100 "
          />
        </div>

        <div className="absolute inset-0 heroSectionBg z-1 pointer-events-none"></div>

        <div
          className="relative z-10 flex flex-col items-center mt-3 
                justify-center text-center max-w-2xl px-2 heroSectionBg2"
        >
          {showHeroSkeleton ? (
            <HeroSectionSkeleton />
          ) : (
            <>
              {!enrolled && (
                <p className="scoundColor bgTitleColor mb-8 p-3 rounded-3xl font-normal">
                  {badge}
                </p>
              )}
              <h1 className="text-3xl md:text-5xl font-bold mb-4">
                <span className="mainColor">{hero.headlineMain} </span>
                <span className="scoundColor">{hero.headlineAccent}</span>
              </h1>
              <p className="descriptionColor font-bold mt-2">
                {hero.description}
              </p>

              <div className="flex items-center justify-center gap-6 mt-8">
                <HeroEnrollButton />
                <Link
                  href={`/${lang}/study-plan`}
                  className="mainColor p-2 rounded-md font-medium border border-[#424C61]"
                >
                  {hero.learnAboutProgram}
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default HeroSection;
