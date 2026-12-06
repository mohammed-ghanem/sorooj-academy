"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import SmallHeroSection from "../smallHeroSection/SmallHeroSection";
import TranslateHook from "@/translate/TranslateHook";
import LangUseParams from "@/translate/LangUseParams";
import book from "@/public/assets/images/book.svg";
import lessons from "@/public/assets/images/lessons.svg";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  useGetPublicStudyTermsQuery,
  useGetStudyTermsQuery,
  useLazyGetStudyTermSubjectsQuery,
} from "@/store/studyTerms/studyTermsApi";
import StudyTermsCardsSkeleton from "@/components/skeletons/StudyTermsCardsSkeleton";
import InfoModal from "@/components/modals/InfoModal";
import {
  hasAccessToken,
  isStudentEnrolledFromCookie,
  persistAuthUserCookie,
  shouldUseStudentStudyTermsApi,
  studiesHaveStartedFromCookie,
} from "@/lib/auth/studentGate";
import { useSessionReady } from "@/hooks/useSessionReady";
import { useEnrollInProgramMutation } from "@/store/studentHome/studentHomeApi";
import { useLazyGetProfileQuery } from "@/store/auth/authApi";
import {
  extractApiErrorMessage,
  extractStudyStartFromPayload,
  formatStudyStartForLocale,
  messageWithBackendFallback,
  readRtkQueryHttpStatus,
} from "@/lib/studentProgram/programErrors";
import {
  commitEnrollGate,
  finalizeEnrollGate,
  parseEnrollResponse,
  shouldBlockEnrollRetry,
  type EnrollGateSnapshot,
} from "@/lib/studentProgram/enrollGate";
import {
  isStudyTermCompleted,
  isStudyTermUnlocked,
} from "@/lib/studyTerms/termUnlock";
import { cn } from "@/lib/utils";

type Gate =
  | "login"
  | "enroll"
  | "enrollSuccess"
  | "studyReady"
  | "studyNotStarted"
  | null;

function persistProfileToCookie(profile: unknown) {
  persistAuthUserCookie(profile, true);
}

const StudyTerms = () => {
  const translate = TranslateHook();
  const router = useRouter();
  const searchParams = useSearchParams();
  const lang = LangUseParams() ?? "ar";
  const sessionReady = useSessionReady();

  const [studentTermsMode, setStudentTermsMode] = useState(() =>
    shouldUseStudentStudyTermsApi(),
  );

  const usePublicTermsApi = !studentTermsMode;

  const {
    data: publicStudyTerms = [],
    isLoading: publicLoading,
    isError: publicError,
    error: publicStudyTermsError,
    refetch: refetchPublicTerms,
  } = useGetPublicStudyTermsQuery({ lang }, { skip: !usePublicTermsApi });

  const {
    data: studentStudyTerms = [],
    isLoading: studentLoading,
    isError: studentError,
    error: studentStudyTermsError,
    refetch: refetchStudentTerms,
  } = useGetStudyTermsQuery(
    { lang },
    { skip: usePublicTermsApi, refetchOnMountOrArgChange: true },
  );

  const studyTerms = usePublicTermsApi ? publicStudyTerms : studentStudyTerms;
  const isLoading = usePublicTermsApi ? publicLoading : studentLoading;
  const isError = usePublicTermsApi ? publicError : studentError;
  const studyTermsError = usePublicTermsApi
    ? publicStudyTermsError
    : studentStudyTermsError;
  const refetch = usePublicTermsApi ? refetchPublicTerms : refetchStudentTerms;

  const td = translate?.pages?.studyTermDetail;
  const st = translate?.pages?.studyTerms;

  const lockedLabel = st?.locked ?? "Locked";
  const previousLabel = st?.previous ?? "Previous";
  const dir = lang === "ar" ? "rtl" : "ltr";
  const studyPlanHref = `/${lang}/study-plan`;

  const [gate, setGate] = useState<Gate>(null);
  const [enrollError, setEnrollError] = useState("");
  const [enrollRetryBlocked, setEnrollRetryBlocked] = useState(false);
  const [enrollSuccessMessage, setEnrollSuccessMessage] = useState("");
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [gateSnapshot, setGateSnapshot] = useState<EnrollGateSnapshot | null>(
    null,
  );
  const [gateLoading, setGateLoading] = useState(false);
  const [enterTermMessage, setEnterTermMessage] = useState("");
  const [studiesHaveStarted, setStudiesHaveStarted] = useState(() =>
    studiesHaveStartedFromCookie(),
  );
  const [checkingTermId, setCheckingTermId] = useState<number | null>(null);
  const [termAccessDeniedOpen, setTermAccessDeniedOpen] = useState(false);
  const [termAccessDeniedMessage, setTermAccessDeniedMessage] = useState("");

  const [enrollInProgram, { isLoading: enrollSubmitting }] =
    useEnrollInProgramMutation();
  const [fetchTermSubjects] = useLazyGetStudyTermSubjectsQuery();
  const [triggerGetProfile] = useLazyGetProfileQuery();
  const termActivateRef = useRef(false);
  const skipInitialTermsRefetch = useRef(true);
  const refetchStudentTermsRef = useRef(refetchStudentTerms);
  refetchStudentTermsRef.current = refetchStudentTerms;

  function resetGateExtras() {
    setPendingHref(null);
    setEnrollError("");
    setEnrollRetryBlocked(false);
    setEnrollSuccessMessage("");
    setGateSnapshot(null);
    setGateLoading(false);
    setEnterTermMessage("");
  }

  function showStudyNotStarted(snapshot: EnrollGateSnapshot) {
    setGateSnapshot(snapshot);
    setEnrollSuccessMessage(snapshot.message);
    setGate("studyNotStarted");
  }

  /** POST enroll-in-program — updates `studies_have_started` on user cookie when true. */
  async function refreshEnrollGate(): Promise<EnrollGateSnapshot> {
    setGateLoading(true);
    try {
      const data = await enrollInProgram({ lang }).unwrap();
      const snap = parseEnrollResponse(data);
      setGateSnapshot(snap);
      setStudiesHaveStarted(snap.studiesHaveStarted);
      return snap;
    } catch (e) {
      const snap = commitEnrollGate(
        finalizeEnrollGate(
          {
            message: extractApiErrorMessage(e, ""),
            studyStartsAt: extractStudyStartFromPayload(
              (e as { data?: unknown })?.data,
            ),
          },
          (e as { data?: unknown })?.data,
        ),
      );
      setGateSnapshot(snap);
      setStudiesHaveStarted(snap.studiesHaveStarted);
      return snap;
    } finally {
      setGateLoading(false);
    }
  }

  async function syncProfileAfterEnroll() {
    try {
      const profile = await triggerGetProfile().unwrap();
      persistProfileToCookie(profile);
    } catch (e) {
      const m = extractApiErrorMessage(e, "");
      if (m) toast.error(m);
    }
  }

  function navigateToTerm(href: string) {
    setGate(null);
    resetGateExtras();
    router.push(href);
  }

  function parseTermIdFromHref(href: string): number | null {
    const match = href.match(/\/study-terms\/(\d+)/);
    if (!match) return null;
    const id = Number(match[1]);
    return Number.isNaN(id) ? null : id;
  }

  function showTermAccessDenied(err: unknown) {
    setTermAccessDeniedMessage(
      extractApiErrorMessage(err, st?.termLockedTitle ?? ""),
    );
    setTermAccessDeniedOpen(true);
  }

  async function tryEnterTerm(href: string, termId: number) {
    if (checkingTermId !== null) return;

    setCheckingTermId(termId);
    try {
      await fetchTermSubjects({ id: termId, lang }).unwrap();
      navigateToTerm(href);
    } catch (err) {
      if (readRtkQueryHttpStatus(err) === 403) {
        showTermAccessDenied(err);
        return;
      }

      toast.error(extractApiErrorMessage(err, st?.loadFailed ?? ""));
    } finally {
      setCheckingTermId(null);
    }
  }

  function resolveTermHref(termId?: number): string | null {
    if (termId != null) return `/${lang}/study-terms/${termId}`;
    const first = studyTerms[0];
    return first ? `/${lang}/study-terms/${first.id}` : null;
  }

  async function handleEnrollSubmit() {
    if (enrollRetryBlocked) return;

    setEnrollError("");
    setEnrollRetryBlocked(false);
    try {
      const data = await enrollInProgram({ lang }).unwrap();
      const snap = parseEnrollResponse(data);
      setStudiesHaveStarted(snap.studiesHaveStarted);
      setGateSnapshot(snap);
      await syncProfileAfterEnroll();
      setStudiesHaveStarted(studiesHaveStartedFromCookie());
      setStudentTermsMode(shouldUseStudentStudyTermsApi());

      if (!snap.studiesHaveStarted) {
        showStudyNotStarted(snap);
        return;
      }

      const target = pendingHref ?? resolveTermHref();
      if (target) {
        const termId = parseTermIdFromHref(target) ?? studyTerms[0]?.id ?? null;
        if (termId != null) {
          await tryEnterTerm(target, termId);
        } else {
          navigateToTerm(target);
        }
        return;
      }

      setEnrollSuccessMessage(snap.message);
      setGate("enrollSuccess");
    } catch (e) {
      setEnrollRetryBlocked(shouldBlockEnrollRetry(e));
      setEnrollError(
        messageWithBackendFallback(
          extractApiErrorMessage(e, ""),
          st?.enrollRequestFailed ?? "",
        ),
      );
    }
  }

  function earlierTermIsIncomplete(termId: number): boolean {
    const index = studyTerms.findIndex((term) => term.id === termId);
    if (index <= 0) return false;
    for (let i = 0; i < index; i++) {
      if (!isStudyTermCompleted(studyTerms[i])) return true;
    }
    return false;
  }

  async function handleTermActivate(
    href: string,
    termId: number,
    termUnlocked: boolean,
    isFirstTerm: boolean,
  ) {
    if (termActivateRef.current) return;

    if (!hasAccessToken()) {
      setGate("login");
      return;
    }
    if (!isStudentEnrolledFromCookie()) {
      setPendingHref(href);
      setEnrollError("");
      setEnrollRetryBlocked(false);
      setGate("enroll");
      return;
    }

    termActivateRef.current = true;
    try {
      setPendingHref(href);

      const started = studiesHaveStarted || studiesHaveStartedFromCookie();

      if (!started) {
        const snap = await refreshEnrollGate();
        setStudiesHaveStarted(snap.studiesHaveStarted);

        if (!snap.studiesHaveStarted) {
          showStudyNotStarted(snap);
          return;
        }

        if (isFirstTerm) {
          const backendMessage = snap.message.trim();
          if (backendMessage) {
            toast.success(backendMessage);
          }
        }

        await tryEnterTerm(href, termId);
        return;
      }

      if (!studiesHaveStarted) {
        setStudiesHaveStarted(true);
      }

      // The card can still say "locked" from a render taken before study
      // opened. Ask the API unless an earlier term is actually unfinished.
      if (!termUnlocked && earlierTermIsIncomplete(termId)) {
        toast.error(st?.completePreviousTerm ?? "");
        return;
      }

      await tryEnterTerm(href, termId);
    } finally {
      termActivateRef.current = false;
    }
  }

  function handleTermKeyDown(
    e: KeyboardEvent<HTMLDivElement>,
    href: string,
    termId: number,
    termUnlocked: boolean,
    isFirstTerm: boolean,
  ) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    void handleTermActivate(href, termId, termUnlocked, isFirstTerm);
  }

  function goToPendingTerm() {
    if (!pendingHref) return;
    const href = pendingHref;
    const termId = parseTermIdFromHref(href);
    setGate(null);
    resetGateExtras();
    if (termId != null) {
      void tryEnterTerm(href, termId);
      return;
    }
    router.push(href);
  }

  useEffect(() => {
    if (!sessionReady) return;

    const syncStudyAccess = () => {
      setStudiesHaveStarted(studiesHaveStartedFromCookie());
      setStudentTermsMode(shouldUseStudentStudyTermsApi());
    };

    syncStudyAccess();
    window.addEventListener("sorooj-auth-session", syncStudyAccess);
    return () =>
      window.removeEventListener("sorooj-auth-session", syncStudyAccess);
  }, [lang, sessionReady]);

  useEffect(() => {
    if (!sessionReady) return;
    if (skipInitialTermsRefetch.current) {
      skipInitialTermsRefetch.current = false;
      return;
    }
    if (studiesHaveStarted && !usePublicTermsApi) {
      void refetchStudentTermsRef.current();
    }
  }, [sessionReady, studiesHaveStarted, usePublicTermsApi]);

  useEffect(() => {
    if (searchParams.get("studyPending") !== "1") return;
    if (!hasAccessToken() || !isStudentEnrolledFromCookie()) return;
    void refreshEnrollGate().then((snap) => {
      if (!snap.studiesHaveStarted) showStudyNotStarted(snap);
    });
    router.replace(`/${lang}/study-terms`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, lang]);

  const enrollDescription = enrollError.trim()
    ? enrollError
    : (st?.gateEnrollDescription ?? "");

  const enrollPrimaryDisabled = enrollRetryBlocked;

  const enrollSuccessDescription = messageWithBackendFallback(
    enrollSuccessMessage,
    st?.gateEnrollSuccessDescription ?? "",
  );

  const studyReadyDescription = messageWithBackendFallback(
    enterTermMessage,
    st?.gateStudyReadyDescription ?? "",
  );

  const studyNotStartedDescription = (() => {
    if (gateLoading) {
      return st?.loadingGateMessage ?? "Loading message…";
    }

    const snap = gateSnapshot;
    const backend = (snap?.message ?? enrollSuccessMessage).trim();
    if (!backend && !snap?.studyStartsAt) return undefined;

    const parts: string[] = [];
    if (backend) parts.push(backend);

    if (snap?.studyStartsAt) {
      const formatted = formatStudyStartForLocale(snap.studyStartsAt, lang);
      const alreadyInMessage =
        backend.includes(snap.studyStartsAt) || backend.includes(formatted);
      if (!alreadyInMessage) {
        const lead = (st?.gateStudyNotStartedLead ?? "").trim();
        parts.push(lead ? `${lead}\n${formatted}` : formatted);
      }
    }

    return parts.length ? parts.join("\n\n") : undefined;
  })();

  const studyNotStartedTitle =
    isStudentEnrolledFromCookie() && hasAccessToken()
      ? (st?.gateEnrollSuccessTitle ?? st?.gateStudyNotStartedTitle ?? "")
      : (st?.gateStudyNotStartedTitle ?? "");

  const studyAccessActive =
    hasAccessToken() && isStudentEnrolledFromCookie() && studiesHaveStarted;

  return (
    <div>
      <div>
        <SmallHeroSection
          title={
            <h1 className="text-2xl font-semibold mt-28 mb-4">
              <span className="mainColor">
                {translate?.pages?.studyTerms?.title}
              </span>
              <span className="scoundColor">
                {translate?.pages?.studyTerms?.titleSpan}
              </span>
            </h1>
          }
        />
      </div>

      <div className=" bg-[#F6F6F6] px-2 pt-4 pb-16  md:pt-6 md:pb-70">
        <div className="container mx-auto w-[90%] mt-20">
          {isLoading && <StudyTermsCardsSkeleton dir={dir} />}

          {!isLoading && isError && (
            <div
              className="rounded-xl border border-red-200 bg-red-50/80 p-6 text-center text-sm text-red-800"
              role="alert"
            >
              <p className="mb-4 font-semibold whitespace-pre-line">
                {extractApiErrorMessage(studyTermsError, st?.loadFailed ?? "")}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="scoundBgColor rounded-lg px-4 py-2 text-white"
              >
                {st?.retry ?? "Try again"}
              </button>
            </div>
          )}

          {!isLoading && !isError && studyTerms.length === 0 && (
            <p className="text-center text-sm text-gray-600">{st?.emptyList}</p>
          )}

          {!isLoading && !isError && studyTerms.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 lg:grid-cols-4 gap-y-20 md:gap-y-16 lg:gap-y-8">
                {studyTerms.map((item, index) => {
                  const href = `/${lang}/study-terms/${item.id}`;
                  const isFirstTerm = index === 0;
                  const unlocked = isStudyTermUnlocked(
                    index,
                    item,
                    studyTerms,
                    studyAccessActive,
                  );
                  const completed = isStudyTermCompleted(item);
                  const progressWidth = studyAccessActive ? item.progress : 0;
                  const isRtl = dir === "rtl";

                  const cardClass = cn(
                    "group relative block rounded-xl bg-white p-4 shadow-r-sm transition-all duration-300 ease-in-out sm:rounded-2xl sm:p-5 lg:p-6",
                    isRtl ? "text-center sm:text-right" : "text-center sm:text-left",
                    unlocked
                      ? "cursor-pointer opacity-100 hover:shadow-md"
                      : cn(
                          "opacity-50",
                          studyAccessActive
                            ? "cursor-not-allowed"
                            : "cursor-pointer hover:opacity-100 hover:shadow-md",
                        ),
                  );

                  const statusLabel = completed
                    ? previousLabel
                    : unlocked
                      ? null
                      : lockedLabel;

                  const actionLabel = unlocked
                    ? isFirstTerm && studiesHaveStarted
                      ? st?.continueStudyLink
                      : st?.cardLink
                    : lockedLabel;

                  const body = (
                    <>
                      <span
                        className={cn(
                          "absolute top-0 bg-[#F6F6F6] px-6 py-4 text-3xl font-bold text-[#c6a96aad]",
                          isRtl
                            ? "left-0 rounded-br-xl"
                            : "right-0 rounded-bl-xl",
                        )}
                      >
                        {String(item.id).padStart(2, "0")}
                      </span>

                      <div
                        className={cn(
                          "mb-8 min-h-16 md:mb-4",
                          isRtl ? "pt-1 pe-2 text-right" : "pt-1 ps-2 pe-20 text-left",
                        )}
                      >
                        <h2 className="text-lg font-semibold mainColor md:text-xl">
                          {item.title}
                        </h2>
                      </div>

                      <div
                        className={cn(
                          "flex flex-wrap gap-x-4 gap-y-2",
                          isRtl ? "justify-start" : "justify-start",
                        )}
                      >
                        <div className="flex items-center">
                          <Image
                            src={book.src}
                            width={18}
                            height={18}
                            alt=""
                          />
                          <p className="ms-2 me-2 descriptionColor">
                            <span className="me-0.5">
                              {item.materialsCount}
                            </span>
                            <span>{td?.materials ?? "مواد تعليمية"}</span>
                          </p>
                        </div>
                        <div className="flex items-center">
                          <Image
                            src={lessons.src}
                            width={18}
                            height={18}
                            alt=""
                          />
                          <p className="ms-2 me-2 descriptionColor">
                            <span className="me-0.5">{item.lessonsCount}</span>
                            <span>{td?.lessons ?? "دروس"}</span>
                          </p>
                        </div>
                      </div>

                      <p
                        className={cn(
                          "mt-2 text-xs leading-relaxed descriptionColor",
                          isRtl ? "text-right" : "text-left",
                        )}
                      >
                        {item.shortDescription}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold mainColor">
                          {td?.progress ?? "نسبة الإنجاز"}
                        </p>
                        <p className="text-xs text-gray-500">{progressWidth}%</p>
                      </div>

                      <div className="mt-2 mb-3 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                        <div
                          className="h-full scoundBgColor transition-all duration-500"
                          style={{ width: `${progressWidth}%` }}
                        />
                      </div>

                      <span
                        className={cn(
                          "block text-sm font-medium scoundColor",
                          isRtl ? "text-end" : "text-start",
                          unlocked
                            ? "group-hover:underline"
                            : "cursor-not-allowed",
                        )}
                      >
                        {actionLabel}
                      </span>
                    </>
                  );

                  const enrolled = isStudentEnrolledFromCookie();
                  const canInteract =
                    unlocked ||
                    (enrolled && hasAccessToken() && !studiesHaveStarted);
                  const isChecking = checkingTermId === item.id;

                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={canInteract && !isChecking ? 0 : -1}
                      aria-disabled={!canInteract || isChecking}
                      aria-busy={isChecking}
                      onClick={() =>
                        void handleTermActivate(
                          href,
                          item.id,
                          unlocked,
                          isFirstTerm,
                        )
                      }
                      onKeyDown={(e) =>
                        handleTermKeyDown(
                          e,
                          href,
                          item.id,
                          unlocked,
                          isFirstTerm,
                        )
                      }
                      className={cn(cardClass, isChecking && "opacity-80")}
                      aria-label={item.title}
                    >
                      {body}
                    </div>
                  );
                })}
              </div>

              <InfoModal
                open={gate === "login"}
                onOpenChange={(open) => {
                  if (!open) {
                    setGate(null);
                    resetGateExtras();
                  }
                }}
                variant="login"
                title={st?.gateLoginTitle ?? ""}
                description={st?.gateLoginDescription}
                primaryLabel={st?.gateLoginAction ?? ""}
                primaryHref={`/${lang}/login`}
                secondaryLabel={st?.gateClose ?? ""}
                dir={dir}
              />

              <InfoModal
                open={gate === "enroll"}
                onOpenChange={(open) => {
                  if (!open) {
                    setGate(null);
                    resetGateExtras();
                  }
                }}
                variant="enroll"
                title={st?.gateEnrollTitle ?? ""}
                description={enrollDescription}
                primaryLabel={st?.gateEnrollAction ?? ""}
                onPrimaryClick={handleEnrollSubmit}
                primaryLoading={enrollSubmitting}
                primaryDisabled={enrollPrimaryDisabled}
                secondaryLabel={st?.gateClose ?? ""}
                dir={dir}
              />

              <InfoModal
                open={gate === "enrollSuccess"}
                onOpenChange={(open) => {
                  if (!open) {
                    setGate(null);
                    resetGateExtras();
                  }
                }}
                variant="success"
                title={st?.gateEnrollSuccessTitle ?? ""}
                description={enrollSuccessDescription}
                primaryLabel={st?.gateClose ?? ""}
                onPrimaryClick={() => {
                  setGate(null);
                  resetGateExtras();
                }}
                dir={dir}
              />

              <InfoModal
                open={gate === "studyReady"}
                onOpenChange={(open) => {
                  if (!open) {
                    setGate(null);
                    resetGateExtras();
                  }
                }}
                variant="ready"
                title={st?.gateStudyReadyTitle ?? ""}
                description={studyReadyDescription}
                primaryLabel={st?.gateStartStudyAction ?? ""}
                onPrimaryClick={goToPendingTerm}
                secondaryLabel={st?.gateClose ?? ""}
                dir={dir}
              />

              <InfoModal
                open={gate === "studyNotStarted"}
                onOpenChange={(open) => {
                  if (!open) {
                    setGate(null);
                    resetGateExtras();
                  }
                }}
                variant="schedule"
                title={studyNotStartedTitle}
                description={studyNotStartedDescription}
                primaryLabel={st?.gateStudyPlanAction ?? ""}
                primaryHref={studyPlanHref}
                secondaryLabel={st?.gateClose ?? ""}
                dir={dir}
              />

              <InfoModal
                open={termAccessDeniedOpen}
                onOpenChange={setTermAccessDeniedOpen}
                variant="info"
                title={st?.termLockedTitle ?? ""}
                description={termAccessDeniedMessage}
                primaryLabel={st?.gateClose ?? ""}
                onPrimaryClick={() => setTermAccessDeniedOpen(false)}
                dir={dir}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudyTerms;
