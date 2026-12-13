"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Cookies from "js-cookie";
import logo from "@/public/assets/images/logoo.png";
import GlobeBtn from "./GlobeBtn";
import TranslateHook from "@/translate/TranslateHook";
import LangUseParams from "@/translate/LangUseParams";
import { LoginButtonSkeleton } from "@/components/skeletons/LoginButtonSkeleton";
import NavbarUserMenu from "./NavbarUserMenu";
import {
  displayNameFromCookie,
  displayNameFromUser,
  persistAuthUserCookie,
} from "@/lib/auth/studentGate";
import { useLazyGetProfileQuery } from "@/store/auth/authApi";

const NAV_FALLBACK = {
  ar: {
    home: "الرئيسية",
    studyPlan: "الخطة الدراسية",
    teachingStaff: "هيئة التدريس",
    StudyTopics: "المحاور الدراسية",
    independentScientificPaths: "مسارات علمية مستقلة",
    library: "المكتبة العلمية",
    liveBroadcast: "البث المباشر",
    contactUs: "تواصل معنا",
    login: "تسجيل الدخول",
    student: "طالب",
    openMenu: "فتح القائمة",
    closeMenu: "إغلاق القائمة",
    logo: "أكاديمية سرج",
  },
  en: {
    home: "Home",
    studyPlan: "Study Plan",
    teachingStaff: "Teaching Staff",
    StudyTopics: "Study Topics",
    independentScientificPaths: "Independent Scientific Paths",
    library: "Library",
    liveBroadcast: "Live broadcast",
    contactUs: "Contact Us",
    login: "Login",
    student: "Student",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    logo: "Sorooj Academy",
  },
} as const;

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const [auth, setAuth] = useState<{
    in: boolean;
    displayName: string | null;
  }>({ in: false, displayName: null });
  const [triggerGetProfile] = useLazyGetProfileQuery();

  const lang = LangUseParams();
  const translate = TranslateHook();
  const locale = lang === "en" ? "en" : "ar";
  const fallback = NAV_FALLBACK[locale];
  const nav = translate?.home?.navbar;
  const loginLabel = nav?.login ?? fallback.login;
  const studentFallback = nav?.student ?? fallback.student;

  useEffect(() => {
    let cancelled = false;

    const syncAuthFromCookies = () => {
      const token = Cookies.get("access_token");
      if (!token) {
        setAuth({ in: false, displayName: null });
        return;
      }
      setAuth({
        in: true,
        displayName: displayNameFromCookie(),
      });
    };

    const ensureDisplayName = async () => {
      const token = Cookies.get("access_token");
      if (!token) {
        setAuth({ in: false, displayName: null });
        return;
      }

      // Show whatever we already have, then refresh from profile (source of truth).
      setAuth({
        in: true,
        displayName: displayNameFromCookie(),
      });

      try {
        const profile = await triggerGetProfile(undefined, false).unwrap();
        if (cancelled) return;
        const saved = persistAuthUserCookie(profile, true);
        const fromProfile =
          displayNameFromUser(saved) ||
          displayNameFromUser(
            (profile as { user?: Record<string, unknown> })?.user ?? null,
          ) ||
          displayNameFromCookie();
        setAuth({
          in: true,
          displayName: fromProfile,
        });
      } catch {
        syncAuthFromCookies();
      }
    };

    void ensureDisplayName();
    window.addEventListener("sorooj-auth-session", syncAuthFromCookies);
    return () => {
      cancelled = true;
      window.removeEventListener("sorooj-auth-session", syncAuthFromCookies);
    };
  }, [pathname, triggerGetProfile]);

  const navLinks = [
    { label: nav?.home ?? fallback.home, href: `/${lang}` },
    { label: nav?.studyPlan ?? fallback.studyPlan, href: `/${lang}/study-plan` },
    {
      label: nav?.teachingStaff ?? fallback.teachingStaff,
      href: `/${lang}/faculty-members`,
    },
    {
      label: nav?.StudyTopics ?? fallback.StudyTopics,
      href: `/${lang}/study-terms`,
    },
    {
      label:
        nav?.independentScientificPaths ?? fallback.independentScientificPaths,
      href: `/${lang}/single-learning-pathes`,
    },
    { label: nav?.library ?? fallback.library, href: `/${lang}/book-library` },
    {
      label: nav?.liveBroadcast ?? fallback.liveBroadcast,
      href: `/${lang}/live-broadcast`,
    },
    { label: nav?.contactUs ?? fallback.contactUs, href: `/${lang}/contact-us` },
  ];

  return (
    <div className="relative w-full">
      <div className="max-w-7xl mx-auto px-2 py-3 xl:px-6">
        <div className="relative flex items-center justify-between gap-3 rounded-xl px-3 py-2 bgTitleColorOpacity shadow-sm xl:gap-4 xl:px-6">
          <Link href={`/${lang}`} className="shrink-0">
            <Image
              src={logo}
              alt={fallback.logo}
              width={logo.width}
              height={logo.height}
              className="h-auto w-20 xl:w-25"
              priority
            />
          </Link>

          <nav
            className="hidden min-w-0 flex-1 items-center justify-center gap-x-2.5 text-sm lg:flex min-[1100px]:gap-x-3 xl:gap-x-5"
            aria-label={locale === "en" ? "Main" : "القائمة الرئيسية"}
          >
            {navLinks.map((link, index) => (
              <Link
                key={`${link.label}-${index}`}
                href={link.href}
                className="whitespace-nowrap font-bold mainColor transition hover:mainColor"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-3 lg:flex">
            <div className="w-9 h-9 rounded-full  flex items-center justify-center text-sm">
              <GlobeBtn />
            </div>

            {translate ? (
              auth.in ? (
                <div className="relative inline-flex shrink-0">
                  <span
                    className="invisible whitespace-nowrap px-4 py-2 text-sm xl:hidden"
                    aria-hidden
                  >
                    {loginLabel}
                  </span>
                  <NavbarUserMenu
                    displayName={auth.displayName}
                    studentFallback={studentFallback}
                    lang={lang ?? "ar"}
                    className="absolute inset-0 max-w-none justify-between xl:static xl:w-auto"
                  />
                </div>
              ) : (
                <Link
                  href={`/${lang}/select-auth`}
                  className="inline-flex items-center justify-center whitespace-nowrap rounded-lg px-4 py-2 text-sm text-white scoundBgColor"
                >
                  {loginLabel}
                </Link>
              )
            ) : (
              <LoginButtonSkeleton />
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="lg:hidden flex flex-col gap-1"
            aria-expanded={isOpen}
            aria-label={isOpen ? fallback.closeMenu : fallback.openMenu}
          >
            <span className="w-6 h-0.5 scoundBgColor" aria-hidden />
            <span className="w-6 h-0.5 scoundBgColor" aria-hidden />
            <span className="w-6 h-0.5 scoundBgColor" aria-hidden />
          </button>

          {isOpen && (
            <div className="absolute top-full left-0 w-full bg-white shadow-md rounded-lg mt-3 p-4 flex flex-col gap-4 lg:hidden">
              {navLinks.map((link, index) => (
                <Link
                  key={`${link.label}-m-${index}`}
                  href={link.href}
                  className="font-bold mainColor"
                  onClick={() => setIsOpen(false)}
                >
                  {link.label}
                </Link>
              ))}

              <div className="flex items-center gap-3 pt-3 border-t">
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm">
                  <GlobeBtn />
                </div>

                {translate ? (
                  auth.in ? (
                    <NavbarUserMenu
                      displayName={auth.displayName}
                      studentFallback={studentFallback}
                      lang={lang ?? "ar"}
                      onAfterLogout={() => setIsOpen(false)}
                      className="w-full flex-1 justify-between"
                    />
                  ) : (
                    <Link
                      href={`/${lang}/select-auth`}
                      className="scoundBgColor text-white px-4 py-2 rounded-lg text-sm w-full text-center"
                    >
                      {loginLabel}
                    </Link>
                  )
                ) : (
                  <LoginButtonSkeleton fullWidth />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Navbar;
