"use client";

import SmallHeroSection from "@/components/smallHeroSection/SmallHeroSection";
import SingleLessonContentSkeleton, {
  SingleLessonHeroTitleSkeleton,
} from "@/components/skeletons/SingleLessonContentSkeleton";
import ExamModal from "@/components/modals/ExamModal";
import type { ExamModalLabels, ExamModalResult } from "@/components/modals/ExamModal";
import InfoModal from "@/components/modals/InfoModal";
import { useStudentApiReady } from "@/hooks/useStudentApiReady";
import {
  extractApiErrorMessage,
  readRtkQueryHttpStatus,
} from "@/lib/studentProgram/programErrors";
import {
  buildExamAccessBlockedDescription,
  extractApiSuccessMessage,
  fetchExamBlockedBackendMessage,
  isExamAttemptsExhaustedError,
  isExamAttemptsExhaustedMessage,
} from "@/lib/studyLesson/examAccessNotice";
import {
  clearExamAttemptRequestPending,
  isExamAttemptRequestAlreadyPendingError,
  isExamAttemptRequestPending,
  markExamAttemptRequestPending,
} from "@/lib/studyLesson/examAttemptRequestPending";
import {
  isExamLoadUnderReviewError,
  resolveLessonFinalExamUiState,
  resolveSubjectFinalExamUiState,
  type LessonFinalExamPhase,
} from "@/lib/studyLesson/lessonExamState";
import type { StudyLessonDetail } from "@/types/studyLessonDetail";
import type {
  StudyLesson,
  StudySubjectDetail,
} from "@/types/studySubjectDetail";
import {
  useCompleteVideoWatchMutation,
  useGetLessonDetailQuery,
  useLazyGetLessonExamQuery,
  useLazyGetVideoExamQuery,
  useRequestLessonExamAttemptMutation,
  useRequestVideoExamAttemptMutation,
  useSubmitLessonExamMutation,
  useSubmitVideoExamMutation,
} from "@/store/lessons/lessonsApi";
import {
  useGetSubjectDetailQuery,
  useLazyGetSubjectExamQuery,
  useRequestSubjectExamAttemptMutation,
  useSubmitSubjectExamMutation,
} from "@/store/subjects/subjectsApi";
import {
  scientificTracksApi,
  useGetScientificSubjectDetailQuery,
  useGetScientificSubjectsByCategoryQuery,
  useLazyGetScientificSubjectExamQuery,
  useSubmitScientificSubjectExamMutation,
} from "@/store/scientificTracks/scientificTracksApi";
import {
  studyTermsApi,
  useGetStudyTermSubjectsQuery,
} from "@/store/studyTerms/studyTermsApi";
import { store } from "@/store/store";
import type { StudyLessonVideo } from "@/types/studyLessonDetail";
import type {
  ScientificTrackLesson,
  ScientificTrackSubjectDetail,
} from "@/types/scientificTrack";
import type { VideoExam, VideoExamAnswerPayload } from "@/types/studyVideoExam";
import TranslateHook from "@/translate/TranslateHook";
import LangUseParams from "@/translate/LangUseParams";
import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
} from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import subjectExamIcon from "@/public/assets/images/subjectExam.svg";
const DefaultDoctorAvatar = "/assets/images/doctor.svg";

/** Max characters shown for lesson title/summary on next-lesson card. */
const LESSON_CARD_SUMMARY_MAX_LENGTH = 45;

type NextLessonCardSource = StudyLesson | ScientificTrackLesson;

function formatLessonLabel(template: string | undefined, index: number) {
  return (template ?? "Lesson {{n}}").replace("{{n}}", String(index + 1));
}

function truncateWithEllipsis(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength).trimEnd()} ...`;
}

function isLessonFullyCompleted(lesson: NextLessonCardSource): boolean {
  return (
    lesson.isCompleted ||
    (lesson.allVideosCompleted && lesson.studentHasPassedLessonExam)
  );
}

function hasLessonProgress(lesson: NextLessonCardSource): boolean {
  return (
    lesson.videosProgress.percentage > 0 || lesson.videosProgress.completed > 0
  );
}

function getLessonActionLabel(
  lesson: NextLessonCardSource,
  labels: {
    startStudy?: string;
    continueStudy?: string;
    viewLesson?: string;
  },
): string {
  if (isLessonFullyCompleted(lesson)) {
    return labels.viewLesson ?? labels.startStudy ?? "";
  }
  if (hasLessonProgress(lesson)) {
    return labels.continueStudy ?? labels.startStudy ?? "";
  }
  return labels.startStudy ?? "";
}

function handleLessonCardKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  onActivate: () => void,
) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    onActivate();
  }
}

/** YouTube IDs may include `?si=...`; embed URLs need the bare id. */
const stripYoutubeVideoId = (youtubeId: string) => youtubeId.split("?")[0];

/** Resolve iframe or native video source from API-mapped video row. */
function getVideoPlayback(
  video?: Pick<StudyLessonVideo, "youtubeId" | "embedUrl" | "streamUrl">,
): { kind: "youtube" | "stream"; src: string } | null {
  if (!video) return null;

  if (video.embedUrl?.trim()) {
    const url = video.embedUrl.trim();
    return url.includes("youtube") || url.includes("youtu.be")
      ? { kind: "youtube", src: url }
      : { kind: "stream", src: url };
  }

  if (video.youtubeId?.trim()) {
    return {
      kind: "youtube",
      src: `https://www.youtube.com/embed/${stripYoutubeVideoId(video.youtubeId)}?rel=0`,
    };
  }

  if (video.streamUrl?.trim()) {
    return { kind: "stream", src: video.streamUrl.trim() };
  }

  return null;
}

function formatVideoListLabel(template: string | undefined, index: number) {
  return (template ?? "Video {{n}}").replace("{{n}}", String(index + 1));
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const errorData = err as {
    data?: {
      message?: string;
      errors?: Record<string, string[]> | string[];
    };
  };
  const payload = errorData?.data;

  if (typeof payload?.message === "string" && payload.message.trim()) {
    return payload.message.trim();
  }

  if (payload?.errors) {
    if (Array.isArray(payload.errors)) {
      const first = payload.errors.find(
        (item) => typeof item === "string" && item.trim(),
      );
      if (typeof first === "string") return first.trim();
    } else {
      const messages = Object.values(payload.errors).flat();
      if (messages.length) return messages[0];
    }
  }

  return fallback;
}

function resolveResumeVideoId(videos: StudyLessonVideo[]): string {
  if (!videos.length) return "";

  const inProgress = videos.find(
    (video) => video.canAccessVideo && !video.isLocked && !video.isCompleted,
  );
  if (inProgress) return String(inProgress.id);

  const accessible = videos.filter(
    (video) => video.canAccessVideo && !video.isLocked,
  );
  if (accessible.length > 0) {
    return String(accessible[accessible.length - 1].id);
  }

  return String(videos[0].id);
}

function getExamButtonClassName(
  enabled: boolean,
  passed = false,
  options?: {
    successWhenEnabled?: boolean;
    underReview?: boolean;
    className?: string;
  },
) {
  const base =
    "text-[13px] text-white px-4 py-2 mt-2.5 rounded-md font-medium flex items-center gap-1.5";

  if (passed || (options?.successWhenEnabled && enabled)) {
    return cn(
      base,
      "bg-emerald-600 cursor-pointer hover:bg-emerald-700",
      options?.className,
    );
  }

  if (options?.underReview) {
    return cn(
      base,
      "bg-gray-400 text-white cursor-pointer hover:bg-gray-500 opacity-90",
      options?.className,
    );
  }

  return cn(
    base,
    enabled
      ? "bkMainColor cursor-pointer"
      : "bg-gray-300 text-gray-500 cursor-not-allowed opacity-70",
    options?.className,
  );
}

function getLessonFinalExamButtonLabel(
  phase: LessonFinalExamPhase,
  labels: {
    lessonFinalExam?: string;
    lessonFinalExamPassed?: string;
    examRetake?: string;
    lessonExamUnderReview?: string;
  },
): string {
  switch (phase) {
    case "passed":
      return labels.lessonFinalExamPassed ?? labels.lessonFinalExam ?? "";
    case "retake":
      return labels.examRetake ?? labels.lessonFinalExam ?? "";
    case "under_review":
      return labels.lessonExamUnderReview ?? "";
    case "not_started":
    default:
      return labels.lessonFinalExam ?? "";
  }
}

function getSubjectExamActionLabel(
  phase: LessonFinalExamPhase,
  labels: {
    startSubjectExam?: string;
    subjectExam?: string;
    subjectExamPassed?: string;
    examRetake?: string;
    subjectExamUnderReview?: string;
  },
): string {
  switch (phase) {
    case "passed":
      return labels.subjectExamPassed ?? labels.subjectExam ?? "";
    case "retake":
      return labels.examRetake ?? labels.subjectExam ?? "";
    case "under_review":
      return labels.subjectExamUnderReview ?? "";
    case "not_started":
    default:
      return labels.startSubjectExam ?? labels.subjectExam ?? "";
  }
}

function lessonExamStatusToastMessage(
  lesson: StudyLessonDetail,
  fallback: string,
): string {
  return lesson.lessonExamBackendMessage?.trim() || fallback;
}

function subjectExamStatusToastMessage(
  subject: StudySubjectDetail | ScientificTrackSubjectDetail,
  fallback: string,
): string {
  return subject.subjectExamBackendMessage?.trim() || fallback;
}

/** Extra Tailwind classes for the final lesson exam button only — edit here. */
const LESSON_FINAL_EXAM_BUTTON_CLASS = "font-semibold text-[15px]";

type ExamContext =
  | { kind: "video"; videoId: number }
  | { kind: "lesson" }
  | { kind: "subject" }
  | null;

const SingleLessonContent = () => {
  const translate = TranslateHook();
  const t = translate?.pages?.lessonDetail;
  const subjectT = translate?.pages?.subjectDetail;
  const pathsT = translate?.pages?.singleLearningPaths;
  const lang = LangUseParams();
  const router = useRouter();
  const pathname = usePathname() ?? "";

  const isScientificTrack = pathname.includes("/single-learning-pathes/");

  const params = useParams<{
    termId?: string;
    contentId?: string;
    categoryId?: string;
    subjectId?: string;
    lessonId: string;
  }>();

  const lessonId = params.lessonId;
  const termId = params.termId;
  const contentId = params.contentId;
  const categoryId = params.categoryId;
  const subjectId = params.subjectId;

  const subjectContentHref = isScientificTrack
    ? `/${lang ?? "ar"}/single-learning-pathes/${categoryId}/subject/${subjectId}`
    : `/${lang ?? "ar"}/study-terms/${termId}/content/${contentId}`;

  const backLabel = isScientificTrack
    ? (pathsT?.backToSubjects ?? t?.back)
    : t?.back;

  const handleTitleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(subjectContentHref);
  };

  const idNum = useMemo(
    () =>
      lessonId && !Number.isNaN(Number(lessonId)) ? Number(lessonId) : NaN,
    [lessonId],
  );

  const contentIdNum = useMemo(
    () =>
      contentId && !Number.isNaN(Number(contentId)) ? Number(contentId) : NaN,
    [contentId],
  );

  const subjectIdNum = useMemo(
    () =>
      subjectId && !Number.isNaN(Number(subjectId)) ? Number(subjectId) : NaN,
    [subjectId],
  );

  const apiReady = useStudentApiReady();
  const invalidId = !lessonId || Number.isNaN(idNum);
  const skipQuery = invalidId || !apiReady;
  const skipStudySubjectQuery =
    isScientificTrack ||
    !contentId ||
    Number.isNaN(contentIdNum) ||
    !apiReady;
  const skipScientificSubjectQuery =
    !isScientificTrack ||
    !subjectId ||
    Number.isNaN(subjectIdNum) ||
    !apiReady;

  const {
    data: lesson,
    error: lessonError,
    isLoading,
    isFetching,
    isError,
    isUninitialized,
    refetch,
  } = useGetLessonDetailQuery(
    { id: lessonId ?? "", lang: lang ?? "ar" },
    { skip: skipQuery, refetchOnMountOrArgChange: true },
  );

  const { data: studySubject, refetch: refetchStudySubject } =
    useGetSubjectDetailQuery(
      { id: contentId ?? "", lang: lang ?? "ar" },
      { skip: skipStudySubjectQuery, refetchOnMountOrArgChange: true },
    );

  const { data: scientificSubject, refetch: refetchScientificSubject } =
    useGetScientificSubjectDetailQuery(
      { subjectId: subjectId ?? "", lang: lang ?? "ar" },
      { skip: skipScientificSubjectQuery, refetchOnMountOrArgChange: true },
    );

  const lessonFinalExamUi = useMemo(() => {
    if (!lesson) return null;
    const noVideos = (lesson.videos?.length ?? 0) === 0;
    return resolveLessonFinalExamUiState({
      hasActiveLessonExam: lesson.hasActiveLessonExam,
      lessonExamAttemptStatus: lesson.lessonExamAttemptStatus,
      studentHasPassedLessonExam: lesson.studentHasPassedLessonExam,
      canAccessLessonExam: noVideos ? true : lesson.canAccessLessonExam,
      canStartNewLessonExam: lesson.canStartNewLessonExam,
      canRetakeLessonExam: lesson.canRetakeLessonExam,
    });
  }, [lesson]);

  const currentSubject = isScientificTrack ? scientificSubject : studySubject;

  const subjectFinalExamUi = useMemo(() => {
    if (!currentSubject) return null;
    return resolveSubjectFinalExamUiState({
      hasActiveLessonExam: currentSubject.hasActiveSubjectExam,
      lessonExamAttemptStatus: currentSubject.subjectExamAttemptStatus,
      studentHasPassedLessonExam: currentSubject.studentHasPassedSubjectExam,
      canAccessLessonExam: currentSubject.canAccessSubjectExam,
      canStartNewLessonExam: currentSubject.canStartNewSubjectExam,
      canRetakeLessonExam: currentSubject.canRetakeSubjectExam,
    });
  }, [currentSubject]);

  const lessonAccessDenied = useMemo(() => {
    if (!lessonError || typeof lessonError !== "object") return false;
    return (lessonError as { status?: number }).status === 403;
  }, [lessonError]);

  const lessonAccessDeniedMessage = useMemo(() => {
    if (!lessonAccessDenied) return "";
    return extractApiErrorMessage(
      lessonError,
      subjectT?.lessonLockedMessage ?? t?.notFound ?? "",
    );
  }, [
    lessonAccessDenied,
    lessonError,
    subjectT?.lessonLockedMessage,
    t?.notFound,
  ]);

  const showSkeleton =
    !invalidId &&
    (!apiReady ||
      isUninitialized ||
      isLoading ||
      isFetching ||
      (!lesson && !isError));
  const showError = !invalidId && !showSkeleton && (isError || !lesson);

  const [accessDeniedOpen, setAccessDeniedOpen] = useState(false);
  const [nextLessonBlockedOpen, setNextLessonBlockedOpen] = useState(false);
  const [nextSubjectLockedOpen, setNextSubjectLockedOpen] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState("");
  const [activeLessonTab, setActiveLessonTab] = useState<
    "description" | "files"
  >("description");
  const [examOpen, setExamOpen] = useState(false);
  const [examContext, setExamContext] = useState<ExamContext>(null);
  const [examData, setExamData] = useState<VideoExam | null>(null);
  const [examResult, setExamResult] = useState<ExamModalResult | null>(null);
  const [examAccessBlockedOpen, setExamAccessBlockedOpen] = useState(false);
  const [examAccessBlockedDescription, setExamAccessBlockedDescription] =
    useState("");
  const [examAccessBlockedShowRequest, setExamAccessBlockedShowRequest] =
    useState(false);
  const [examAttemptRequestPending, setExamAttemptRequestPending] =
    useState(false);
  const [examAttemptRequestTarget, setExamAttemptRequestTarget] = useState<
    | null
    | { kind: "lesson" }
    | { kind: "video"; videoId: number }
    | { kind: "subject" }
  >(null);

  const [completeVideoWatch, { isLoading: completingWatch }] =
    useCompleteVideoWatchMutation();
  const [fetchVideoExam, { isFetching: loadingVideoExam }] =
    useLazyGetVideoExamQuery();
  const [fetchLessonExam, { isFetching: loadingLessonExam }] =
    useLazyGetLessonExamQuery();
  const [fetchStudySubjectExam, { isFetching: loadingStudySubjectExam }] =
    useLazyGetSubjectExamQuery();
  const [
    fetchScientificSubjectExam,
    { isFetching: loadingScientificSubjectExam },
  ] = useLazyGetScientificSubjectExamQuery();
  const [submitVideoExam, { isLoading: submittingVideoExam }] =
    useSubmitVideoExamMutation();
  const [submitLessonExam, { isLoading: submittingLessonExam }] =
    useSubmitLessonExamMutation();
  const [submitStudySubjectExam, { isLoading: submittingStudySubjectExam }] =
    useSubmitSubjectExamMutation();
  const [
    submitScientificSubjectExam,
    { isLoading: submittingScientificSubjectExam },
  ] = useSubmitScientificSubjectExamMutation();
  const [requestLessonExamAttempt, { isLoading: requestingLessonAttempt }] =
    useRequestLessonExamAttemptMutation();
  const [requestVideoExamAttempt, { isLoading: requestingVideoAttempt }] =
    useRequestVideoExamAttemptMutation();
  const [requestSubjectExamAttempt, { isLoading: requestingSubjectAttempt }] =
    useRequestSubjectExamAttemptMutation();

  const loadingExam =
    loadingVideoExam ||
    loadingLessonExam ||
    loadingStudySubjectExam ||
    loadingScientificSubjectExam;
  const submittingExam =
    submittingVideoExam ||
    submittingLessonExam ||
    submittingStudySubjectExam ||
    submittingScientificSubjectExam;
  const requestingExamAttempt =
    requestingLessonAttempt ||
    requestingVideoAttempt ||
    requestingSubjectAttempt;

  const dir = lang === "en" ? "ltr" : "rtl";

  useEffect(() => {
    if (showError && lessonAccessDenied) {
      setAccessDeniedOpen(true);
    }
  }, [showError, lessonAccessDenied]);

  // Drop local pending flags once the admin reopens attempts.
  useEffect(() => {
    if (!lesson) return;

    if (lesson.canStartNewLessonExam) {
      clearExamAttemptRequestPending("lesson", lesson.id);
    }

    for (const video of lesson.videos) {
      if (video.canStartNewVideoExam) {
        clearExamAttemptRequestPending("video", video.id);
      }
    }
  }, [lesson]);

  useEffect(() => {
    if (!currentSubject) return;
    if (currentSubject.canStartNewSubjectExam) {
      clearExamAttemptRequestPending("subject", currentSubject.id);
    }
  }, [currentSubject]);

  // Resume on the current unlocked step (not always the first video).
  useEffect(() => {
    if (!lesson?.videos.length) return;

    const resumeId = resolveResumeVideoId(lesson.videos);

    setActiveVideoId((current) => {
      if (!current) return resumeId;

      const currentVideo = lesson.videos.find(
        (video) => String(video.id) === current,
      );

      if (
        !currentVideo ||
        !currentVideo.canAccessVideo ||
        currentVideo.isLocked
      ) {
        return resumeId;
      }

      if (currentVideo.isCompleted && resumeId !== current) {
        return resumeId;
      }

      return current;
    });
  }, [lesson]);
  const videos = lesson?.videos ?? [];
  const hasVideos = videos.length > 0;
  const attachments = lesson?.attachments ?? [];
  const activeVideo =
    videos.find((video) => String(video.id) === activeVideoId) ?? videos[0];
  const activePlayback = getVideoPlayback(activeVideo);
  const videosProgress = lesson?.videosProgress ?? {
    completed: 0,
    total: videos.length,
    percentage: 0,
  };
  const progressPercent = videosProgress.percentage;
  const activeVideoWatchCompleted = activeVideo?.isWatchCompleted ?? false;

  const subjectLessons: NextLessonCardSource[] = isScientificTrack
    ? (scientificSubject?.lessons ?? [])
    : (studySubject?.lessons ?? []);
  const currentLessonIndex = subjectLessons.findIndex(
    (item) => item.id === idNum,
  );
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex < subjectLessons.length - 1
      ? subjectLessons[currentLessonIndex + 1]
      : null;
  const nextLessonIndex =
    currentLessonIndex >= 0 ? currentLessonIndex + 1 : -1;
  const isLastLesson =
    currentLessonIndex >= 0 &&
    currentLessonIndex === subjectLessons.length - 1;
  const showSubjectFinalExamCard = Boolean(
    isLastLesson &&
      currentSubject?.hasActiveSubjectExam &&
      subjectFinalExamUi &&
      subjectFinalExamUi.phase !== "hidden",
  );
  const subjectExamPassed = subjectFinalExamUi?.phase === "passed";

  const { data: termSubjects } = useGetStudyTermSubjectsQuery(
    { id: termId ?? "", lang: lang ?? "ar" },
    {
      skip:
        isScientificTrack || !termId || !apiReady || !subjectExamPassed,
    },
  );

  const { data: trackCategory } = useGetScientificSubjectsByCategoryQuery(
    { categoryId: categoryId ?? "", lang: lang ?? "ar" },
    {
      skip:
        !isScientificTrack || !categoryId || !apiReady || !subjectExamPassed,
    },
  );

  const nextSubject = useMemo(() => {
    if (!subjectExamPassed) return null;

    const currentId = isScientificTrack ? subjectIdNum : contentIdNum;
    if (Number.isNaN(currentId)) return null;

    const list = isScientificTrack
      ? (trackCategory?.subjects ?? [])
      : (termSubjects ?? []);
    const index = list.findIndex((item) => item.id === currentId);
    if (index < 0 || index >= list.length - 1) return null;

    const next = list[index + 1];
    return {
      id: next.id,
      title: next.title,
      canAccess: next.canAccessSubject,
    };
  }, [
    contentIdNum,
    isScientificTrack,
    subjectExamPassed,
    subjectIdNum,
    termSubjects,
    trackCategory?.subjects,
  ]);
  const subjectExamEntityId = isScientificTrack ? subjectIdNum : contentIdNum;
  const canOpenNextLesson = Boolean(lesson?.studentHasPassedLessonExam);

  const refreshSubjectLessons = useCallback(async () => {
    try {
      if (isScientificTrack) {
        if (!skipScientificSubjectQuery) {
          await refetchScientificSubject();
        }
        if (categoryId) {
          store.dispatch(
            scientificTracksApi.util.invalidateTags([
              {
                type: "ScientificTrackSubjects",
                id: String(categoryId),
              },
              "ScientificTrackCategories",
            ]),
          );
        }
        return;
      }

      if (!skipStudySubjectQuery) {
        await refetchStudySubject();
      }
      if (termId) {
        store.dispatch(
          studyTermsApi.util.invalidateTags([
            { type: "StudyTerm", id: String(termId) },
            { type: "StudyTerm", id: "LIST" },
          ]),
        );
      }
    } catch {
      // Next-lesson navigation uses the current lesson exam pass flag.
    }
  }, [
    categoryId,
    isScientificTrack,
    refetchScientificSubject,
    refetchStudySubject,
    skipScientificSubjectQuery,
    skipStudySubjectQuery,
    termId,
  ]);

  const handleNextLessonActivate = useCallback(() => {
    if (!nextLesson) return;

    if (!canOpenNextLesson) {
      setNextLessonBlockedOpen(true);
      return;
    }

    const href = isScientificTrack
      ? `/${lang ?? "ar"}/single-learning-pathes/${categoryId}/subject/${subjectId}/lesson/${nextLesson.id}`
      : `/${lang ?? "ar"}/study-terms/${termId}/content/${contentId}/lesson/${nextLesson.id}`;

    router.push(href);
  }, [
    canOpenNextLesson,
    categoryId,
    contentId,
    isScientificTrack,
    lang,
    nextLesson,
    router,
    subjectId,
    termId,
  ]);

  const handleNextSubjectActivate = useCallback(() => {
    if (!nextSubject) return;

    if (!nextSubject.canAccess) {
      setNextSubjectLockedOpen(true);
      return;
    }

    const href = isScientificTrack
      ? `/${lang ?? "ar"}/single-learning-pathes/${categoryId}/subject/${nextSubject.id}`
      : `/${lang ?? "ar"}/study-terms/${termId}/content/${nextSubject.id}`;

    router.push(href);
  }, [
    categoryId,
    isScientificTrack,
    lang,
    nextSubject,
    router,
    termId,
  ]);

  const loadSubjectExam = useCallback(async () => {
    if (Number.isNaN(subjectExamEntityId)) {
      throw new Error("Invalid subject id");
    }

    if (isScientificTrack) {
      return fetchScientificSubjectExam({
        subjectId: subjectExamEntityId,
        lang: lang ?? "ar",
      }).unwrap();
    }

    return fetchStudySubjectExam({
      subjectId: subjectExamEntityId,
      lang: lang ?? "ar",
    }).unwrap();
  }, [
    fetchScientificSubjectExam,
    fetchStudySubjectExam,
    isScientificTrack,
    lang,
    subjectExamEntityId,
  ]);

  const refreshCurrentSubject = useCallback(async () => {
    if (isScientificTrack) {
      if (!skipScientificSubjectQuery) {
        return refetchScientificSubject();
      }
      return { data: undefined };
    }

    if (!skipStudySubjectQuery) {
      return refetchStudySubject();
    }
    return { data: undefined };
  }, [
    isScientificTrack,
    refetchScientificSubject,
    refetchStudySubject,
    skipScientificSubjectQuery,
    skipStudySubjectQuery,
  ]);

  const selectNextUnlockedVideo = useCallback(
    (fromVideoId: number) => {
      const currentIndex = videos.findIndex((v) => v.id === fromVideoId);
      const next = videos[currentIndex + 1];
      if (next && next.canAccessVideo && !next.isLocked) {
        setActiveVideoId(String(next.id));
      }
    },
    [videos],
  );

  const resetExamState = useCallback(() => {
    setExamOpen(false);
    setExamContext(null);
    setExamData(null);
    setExamResult(null);
  }, []);

  const handleWatchComplete = async () => {
    if (!activeVideo || completingWatch || activeVideoWatchCompleted) return;

    try {
      await completeVideoWatch({
        videoId: activeVideo.id,
        lessonId: idNum,
        lang: lang ?? "ar",
      }).unwrap();

      const { data: refreshedLesson } = await refetch();
      const refreshedVideo = refreshedLesson?.videos.find(
        (video) => video.id === activeVideo.id,
      );

      if (
        refreshedVideo &&
        !refreshedVideo.hasActiveVideoExam &&
        refreshedVideo.isCompleted
      ) {
        selectNextUnlockedVideo(activeVideo.id);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, t?.watchCompleteError ?? ""));
    }
  };

  const showLessonExamAccessBlockedNotice = async (
    attemptsExhausted: boolean,
  ) => {
    if (!lesson) return;

    const message = await fetchExamBlockedBackendMessage(
      () =>
        fetchLessonExam({
          lessonId: idNum,
          lang: lang ?? "ar",
        }).unwrap(),
      {
        cachedMessage: lesson.lessonExamBackendMessage,
        fallbackMessage: t?.lessonExamLoadError ?? "",
      },
    );

    const requestPending =
      attemptsExhausted && isExamAttemptRequestPending("lesson", idNum);

    setExamAccessBlockedDescription(
      buildExamAccessBlockedDescription(
        message,
        attemptsExhausted ? t?.examAttemptsBlockedContactHint : undefined,
      ),
    );
    setExamAttemptRequestTarget(attemptsExhausted ? { kind: "lesson" } : null);
    setExamAccessBlockedShowRequest(attemptsExhausted);
    setExamAttemptRequestPending(requestPending);
    setExamAccessBlockedOpen(true);
  };

  const showVideoExamAccessBlockedNotice = async (
    video: StudyLessonVideo,
    attemptsExhausted: boolean,
    err?: unknown,
  ) => {
    let message = t?.videoExamLoadError ?? "";
    if (err) {
      message = extractApiErrorMessage(err, message);
    } else {
      message = await fetchExamBlockedBackendMessage(
        () =>
          fetchVideoExam({
            videoId: video.id,
            lang: lang ?? "ar",
          }).unwrap(),
        {
          fallbackMessage: message,
        },
      );
    }

    const requestPending =
      attemptsExhausted && isExamAttemptRequestPending("video", video.id);

    setExamAccessBlockedDescription(
      buildExamAccessBlockedDescription(
        message,
        attemptsExhausted ? t?.examAttemptsBlockedContactHint : undefined,
      ),
    );
    setExamAttemptRequestTarget(
      attemptsExhausted ? { kind: "video", videoId: video.id } : null,
    );
    setExamAccessBlockedShowRequest(attemptsExhausted);
    setExamAttemptRequestPending(requestPending);
    setExamAccessBlockedOpen(true);
  };

  const handleRequestExamAttempt = async () => {
    if (!examAttemptRequestTarget || examAttemptRequestPending) return;

    const markPending = () => {
      if (examAttemptRequestTarget.kind === "lesson") {
        markExamAttemptRequestPending("lesson", idNum);
      } else if (examAttemptRequestTarget.kind === "subject") {
        markExamAttemptRequestPending("subject", subjectExamEntityId);
      } else {
        markExamAttemptRequestPending(
          "video",
          examAttemptRequestTarget.videoId,
        );
      }
      setExamAttemptRequestPending(true);
    };

    try {
      if (examAttemptRequestTarget.kind === "lesson") {
        const res = await requestLessonExamAttempt({
          lessonId: idNum,
          lang: lang ?? "ar",
        }).unwrap();
        toast.success(
          extractApiSuccessMessage(res, t?.examAttemptRequestSuccess ?? ""),
        );
      } else if (examAttemptRequestTarget.kind === "subject") {
        const res = await requestSubjectExamAttempt({
          subjectId: subjectExamEntityId,
          lang: lang ?? "ar",
        }).unwrap();
        toast.success(
          extractApiSuccessMessage(res, t?.examAttemptRequestSuccess ?? ""),
        );
      } else {
        const res = await requestVideoExamAttempt({
          videoId: examAttemptRequestTarget.videoId,
          lang: lang ?? "ar",
        }).unwrap();
        toast.success(
          extractApiSuccessMessage(res, t?.examAttemptRequestSuccess ?? ""),
        );
      }
      markPending();
    } catch (err) {
      if (isExamAttemptRequestAlreadyPendingError(err)) {
        markPending();
        toast.info(
          extractApiErrorMessage(err, t?.examAttemptRequestPendingAction ?? ""),
        );
        return;
      }
      toast.error(
        extractApiErrorMessage(err, t?.examAttemptRequestError ?? ""),
      );
    }
  };

  const handleOpenVideoExam = async (video: StudyLessonVideo) => {
    if (video.studentHasPassedVideoExam) {
      toast.success(t?.videoExamAlreadyPassed ?? "");
      return;
    }

    const attemptsExhausted =
      video.hasActiveVideoExam &&
      !video.studentHasPassedVideoExam &&
      video.canStartNewVideoExam === false;

    if (attemptsExhausted) {
      await showVideoExamAccessBlockedNotice(video, true);
      return;
    }

    if (!video.canAccessVideoExam) {
      await showVideoExamAccessBlockedNotice(video, false);
      return;
    }

    setExamContext({ kind: "video", videoId: video.id });
    setExamData(null);
    setExamResult(null);
    setExamOpen(true);

    try {
      const exam = await fetchVideoExam({
        videoId: video.id,
        lang: lang ?? "ar",
      }).unwrap();
      setExamData(exam);
    } catch (err) {
      resetExamState();
      if (isExamAttemptsExhaustedError(err)) {
        await showVideoExamAccessBlockedNotice(video, true, err);
        return;
      }
      toast.error(getApiErrorMessage(err, t?.videoExamLoadError ?? ""));
    }
  };

  const showLessonExamStatusToast = () => {
    if (!lesson || !lessonFinalExamUi?.showToastOnClick) return;

    if (lessonFinalExamUi.toastVariant === "success") {
      toast.success(
        lessonExamStatusToastMessage(
          lesson,
          t?.lessonExamAlreadyPassed ?? "",
        ),
      );
      return;
    }

    toast.info(
      lessonExamStatusToastMessage(
        lesson,
        t?.lessonExamUnderReviewToast ?? "",
      ),
    );
  };

  const showSubjectExamStatusToast = () => {
    if (!currentSubject || !subjectFinalExamUi?.showToastOnClick) return;

    if (subjectFinalExamUi.toastVariant === "success") {
      toast.success(
        subjectExamStatusToastMessage(
          currentSubject,
          subjectT?.subjectExamAlreadyPassed ?? "",
        ),
      );
      return;
    }

    toast.info(
      subjectExamStatusToastMessage(
        currentSubject,
        subjectT?.subjectExamUnderReviewToast ?? "",
      ),
    );
  };

  const showSubjectExamAccessBlockedNotice = async (
    attemptsExhausted: boolean,
  ) => {
    if (!currentSubject || Number.isNaN(subjectExamEntityId)) return;

    const message = await fetchExamBlockedBackendMessage(
      () => loadSubjectExam(),
      {
        cachedMessage: currentSubject.subjectExamBackendMessage,
        fallbackMessage: subjectT?.subjectExamLoadError ?? "",
      },
    );

    if (attemptsExhausted) {
      setExamAccessBlockedDescription(
        buildExamAccessBlockedDescription(
          message,
          t?.examAttemptsBlockedContactHint,
        ),
      );
      setExamAttemptRequestTarget({ kind: "subject" });
      setExamAccessBlockedShowRequest(true);
      setExamAttemptRequestPending(
        isExamAttemptRequestPending("subject", subjectExamEntityId),
      );
      setExamAccessBlockedOpen(true);
      return;
    }

    toast.info(message);
  };

  const handleOpenSubjectExam = async () => {
    if (!currentSubject || !subjectFinalExamUi) return;

    if (subjectFinalExamUi.showToastOnClick) {
      showSubjectExamStatusToast();
      return;
    }

    setExamData(null);
    setExamResult(null);

    if (!subjectFinalExamUi.canOpenExam) {
      await showSubjectExamAccessBlockedNotice(
        subjectFinalExamUi.attemptsExhausted,
      );
      return;
    }

    setExamContext({ kind: "subject" });
    setExamOpen(true);

    try {
      const exam = await loadSubjectExam();
      setExamData(exam);
    } catch (err) {
      resetExamState();
      if (isExamLoadUnderReviewError(err)) {
        void refreshCurrentSubject();
        toast.info(
          extractApiErrorMessage(
            err,
            subjectT?.subjectExamUnderReviewToast ?? "",
          ),
        );
        return;
      }
      if (isExamAttemptsExhaustedError(err)) {
        await showSubjectExamAccessBlockedNotice(true);
        return;
      }
      const message = extractApiErrorMessage(
        err,
        subjectT?.subjectExamLoadError ?? "",
      );
      if (readRtkQueryHttpStatus(err) === 403) {
        toast.info(message);
        return;
      }
      toast.error(message);
    }
  };

  const handleOpenLessonExam = async () => {
    if (!lesson || !lessonFinalExamUi) return;

    if (lessonFinalExamUi.showToastOnClick) {
      showLessonExamStatusToast();
      return;
    }

    if (!lessonFinalExamUi.canOpenExam) {
      await showLessonExamAccessBlockedNotice(
        lessonFinalExamUi.attemptsExhausted,
      );
      return;
    }

    setExamContext({ kind: "lesson" });
    setExamData(null);
    setExamResult(null);
    setExamOpen(true);

    try {
      const exam = await fetchLessonExam({
        lessonId: idNum,
        lang: lang ?? "ar",
      }).unwrap();
      setExamData(exam);
    } catch (err) {
      resetExamState();
      if (isExamLoadUnderReviewError(err)) {
        void refetch();
        toast.info(
          extractApiErrorMessage(err, t?.lessonExamUnderReviewToast ?? ""),
        );
        return;
      }
      if (isExamAttemptsExhaustedError(err)) {
        await showLessonExamAccessBlockedNotice(true);
        return;
      }
      toast.error(extractApiErrorMessage(err, t?.lessonExamLoadError ?? ""));
    }
  };

  const handleSubmitExam = async (answers: VideoExamAnswerPayload[]) => {
    if (!examContext) return;

    try {
      if (examContext.kind === "subject") {
        const apiResult = isScientificTrack
          ? await submitScientificSubjectExam({
              subjectId: subjectExamEntityId,
              lang: lang ?? "ar",
              answers,
            }).unwrap()
          : await submitStudySubjectExam({
              subjectId: subjectExamEntityId,
              lang: lang ?? "ar",
              answers,
            }).unwrap();

        const { data: refreshedSubject } = await refreshCurrentSubject();
        await refreshSubjectLessons();

        if (
          apiResult.pendingReview ||
          refreshedSubject?.isSubjectExamUnderReview
        ) {
          setExamResult({
            passed: false,
            pendingReview: true,
            message:
              apiResult.message ||
              (t?.lessonExamUnderReviewDescription ?? ""),
          });
          return;
        }

        const passed =
          apiResult.passed ||
          refreshedSubject?.studentHasPassedSubjectExam === true;

        const attemptsExhausted =
          !passed &&
          (refreshedSubject?.canStartNewSubjectExam === false ||
            isExamAttemptsExhaustedMessage(apiResult.message));

        if (attemptsExhausted) {
          resetExamState();
          setExamAccessBlockedDescription(
            buildExamAccessBlockedDescription(
              apiResult.message?.trim() ||
                (subjectT?.subjectExamLoadError ?? ""),
              t?.examAttemptsBlockedContactHint,
            ),
          );
          setExamAttemptRequestTarget({ kind: "subject" });
          setExamAccessBlockedShowRequest(true);
          setExamAccessBlockedOpen(true);
          return;
        }

        setExamResult({
          passed,
          score: apiResult.score,
          message: passed
            ? apiResult.message || (subjectT?.subjectExamPassed ?? "")
            : apiResult.message,
        });
        return;
      }

      const apiResult =
        examContext.kind === "video"
          ? await submitVideoExam({
              videoId: examContext.videoId,
              lessonId: idNum,
              lang: lang ?? "ar",
              answers,
            }).unwrap()
          : await submitLessonExam({
              lessonId: idNum,
              lang: lang ?? "ar",
              answers,
            }).unwrap();

      const { data: refreshedLesson } = await refetch();

      if (examContext.kind === "video") {
        const refreshedVideo = refreshedLesson?.videos.find(
          (video) => video.id === examContext.videoId,
        );
        const passed =
          apiResult.passed ||
          refreshedVideo?.studentHasPassedVideoExam === true ||
          refreshedVideo?.isCompleted === true;

        const attemptsExhausted =
          !passed &&
          (refreshedVideo?.canStartNewVideoExam === false ||
            isExamAttemptsExhaustedMessage(apiResult.message));

        if (attemptsExhausted) {
          resetExamState();
          setExamAccessBlockedDescription(
            buildExamAccessBlockedDescription(
              apiResult.message?.trim() ||
                (t?.videoExamLoadError ?? ""),
              t?.examAttemptsBlockedContactHint,
            ),
          );
          setExamAttemptRequestTarget({
            kind: "video",
            videoId: examContext.videoId,
          });
          setExamAccessBlockedShowRequest(true);
          setExamAccessBlockedOpen(true);
          return;
        }

        setExamResult({
          passed,
          score: apiResult.score,
          message: passed
            ? apiResult.message || (t?.videoExamPassed ?? "")
            : undefined,
        });

        if (passed && refreshedVideo?.isCompleted) {
          selectNextUnlockedVideo(examContext.videoId);
        }
        return;
      }

      if (apiResult.pendingReview || refreshedLesson?.isLessonExamUnderReview) {
        setExamResult({
          passed: false,
          pendingReview: true,
          message:
            apiResult.message || (t?.lessonExamUnderReviewDescription ?? ""),
        });
        return;
      }

      const passed =
        apiResult.passed ||
        refreshedLesson?.studentHasPassedLessonExam === true;

      const attemptsExhausted =
        !passed &&
        (refreshedLesson?.canStartNewLessonExam === false ||
          isExamAttemptsExhaustedMessage(apiResult.message));

      if (attemptsExhausted) {
        resetExamState();
        setExamAccessBlockedDescription(
          buildExamAccessBlockedDescription(
            apiResult.message?.trim() || (t?.lessonExamLoadError ?? ""),
            t?.examAttemptsBlockedContactHint,
          ),
        );
        setExamAttemptRequestTarget({ kind: "lesson" });
        setExamAccessBlockedShowRequest(true);
        setExamAccessBlockedOpen(true);
        return;
      }

      setExamResult({
        passed,
        score: apiResult.score,
        message: passed
          ? apiResult.message || (t?.lessonFinalExamPassed ?? "")
          : apiResult.message,
      });

      if (passed) {
        await refreshSubjectLessons();
      }
    } catch (err) {
      if (isExamAttemptsExhaustedError(err)) {
        resetExamState();
        if (examContext.kind === "video") {
          await showVideoExamAccessBlockedNotice(
            { id: examContext.videoId } as StudyLessonVideo,
            true,
            err,
          );
        } else if (examContext.kind === "subject") {
          await showSubjectExamAccessBlockedNotice(true);
        } else {
          await showLessonExamAccessBlockedNotice(true);
        }
        return;
      }
      toast.error(
        getApiErrorMessage(
          err,
          examContext.kind === "video"
            ? (t?.videoExamSubmitError ?? "")
            : examContext.kind === "subject"
              ? (subjectT?.subjectExamSubmitError ?? "")
              : (t?.lessonExamSubmitError ?? ""),
        ),
      );
    }
  };

  const handleRetakeExam = async () => {
    if (!examContext) return;

    setExamResult(null);
    setExamData(null);

    try {
      if (examContext.kind === "video") {
        const exam = await fetchVideoExam({
          videoId: examContext.videoId,
          lang: lang ?? "ar",
        }).unwrap();
        setExamData(exam);
        return;
      }

      if (examContext.kind === "subject") {
        const exam = await loadSubjectExam();
        setExamData(exam);
        return;
      }

      const exam = await fetchLessonExam({
        lessonId: idNum,
        lang: lang ?? "ar",
      }).unwrap();
      setExamData(exam);
    } catch (err) {
      if (isExamLoadUnderReviewError(err)) {
        if (examContext.kind === "subject") {
          void refreshCurrentSubject();
          toast.info(subjectT?.subjectExamUnderReviewToast ?? "");
        } else {
          void refetch();
          toast.info(t?.lessonExamUnderReviewToast ?? "");
        }
        return;
      }
      if (isExamAttemptsExhaustedError(err)) {
        resetExamState();
        if (examContext.kind === "video") {
          const video = lesson?.videos.find(
            (item) => item.id === examContext.videoId,
          );
          await showVideoExamAccessBlockedNotice(
            video ?? ({ id: examContext.videoId } as StudyLessonVideo),
            true,
            err,
          );
        } else if (examContext.kind === "subject") {
          await showSubjectExamAccessBlockedNotice(true);
        } else {
          await showLessonExamAccessBlockedNotice(true);
        }
        return;
      }
      const message = getApiErrorMessage(
        err,
        examContext.kind === "video"
          ? (t?.videoExamLoadError ?? "")
          : examContext.kind === "subject"
            ? (subjectT?.subjectExamLoadError ?? "")
            : (t?.lessonExamLoadError ?? ""),
      );
      if (
        examContext.kind === "subject" &&
        readRtkQueryHttpStatus(err) === 403
      ) {
        toast.info(message);
        return;
      }
      toast.error(message);
    }
  };

  const examModalLabels = useMemo<ExamModalLabels>(
    () => ({
      loading: t?.videoExamLoading ?? "",
      noQuestions: t?.videoExamNoQuestions ?? "",
      trueAnswer: t?.examTrueAnswer ?? "",
      falseAnswer: t?.examFalseAnswer ?? "",
      questionOf: t?.examQuestionOf ?? "",
      multipleChoice: t?.examMultipleChoice ?? "",
      trueFalseType: t?.examTrueFalseType ?? "",
      articleType: t?.examArticleType ?? "",
      articlePlaceholder: t?.examArticlePlaceholder ?? "",
      previous: t?.examPrevious ?? "",
      next: t?.examNext ?? "",
      finish: t?.examFinish ?? "",
      confirmTitle: t?.examConfirmTitle ?? "",
      confirmDescription: t?.examConfirmDescription ?? "",
      totalQuestions: t?.examTotalQuestions ?? "",
      answeredQuestions: t?.examAnsweredQuestions ?? "",
      remainingQuestions: t?.examRemainingQuestions ?? "",
      remainingAttempts: t?.examRemainingAttempts ?? "",
      attemptsWarning: t?.examAttemptsWarning ?? "",
      confirmSubmit: t?.examConfirmSubmit ?? "",
      backToReview: t?.examBackToReview ?? "",
      passedTitle:
        examContext?.kind === "subject"
          ? (subjectT?.subjectExamPassed ?? "")
          : examContext?.kind === "lesson"
            ? (t?.lessonFinalExamPassed ?? "")
            : (t?.videoExamPassed ?? ""),
      failedTitle:
        examContext?.kind === "subject"
          ? (subjectT?.subjectExamFailed ?? "")
          : examContext?.kind === "lesson"
            ? (t?.lessonExamFailed ?? "")
            : (t?.videoExamFailed ?? ""),
      failedDescription: t?.examFailDescription ?? "",
      pendingReviewTitle: t?.lessonExamUnderReviewTitle ?? "",
      pendingReviewDescription: t?.lessonExamUnderReviewDescription ?? "",
      retake: t?.examRetake ?? "",
      backToLesson:
        examContext?.kind === "subject"
          ? (subjectT?.subjectExamBack ?? t?.examBackToLesson ?? "")
          : (t?.examBackToLesson ?? ""),
      close: t?.videoExamClose ?? "",
      cancel: t?.videoExamCancel ?? "",
    }),
    [examContext?.kind, subjectT, t],
  );

  const renderVideoExamButton = (
    video: StudyLessonVideo,
    options?: { stopPropagation?: boolean; className?: string },
  ) => {
    if (!video.hasActiveVideoExam) return null;

    const passed = video.studentHasPassedVideoExam;
    const attemptsExhausted =
      !passed && video.canStartNewVideoExam === false;
    const canOpenExam =
      video.canAccessVideoExam && !passed && video.canStartNewVideoExam !== false;
    const isClickable = canOpenExam || passed || attemptsExhausted;

    return (
      <button
        type="button"
        disabled={!isClickable}
        onClick={(event) => {
          if (options?.stopPropagation) event.stopPropagation();
          if (passed) {
            toast.success(t?.videoExamAlreadyPassed ?? "");
            return;
          }
          void handleOpenVideoExam(video);
        }}
        className={cn(
          getExamButtonClassName(canOpenExam || attemptsExhausted, passed),
          options?.className,
        )}
      >
        {passed ? (t?.videoExamPassed ?? t?.videoExam) : t?.videoExam}
      </button>
    );
  };

  const renderLessonFinalExamButton = (options?: { className?: string }) => {
    if (!lesson?.hasActiveLessonExam || !lessonFinalExamUi) return null;
    if (lessonFinalExamUi.phase === "hidden") return null;

    const { phase, canOpenExam, showToastOnClick, attemptsExhausted } =
      lessonFinalExamUi;
    const passed = phase === "passed";
    const underReview = phase === "under_review";
    const isClickable =
      canOpenExam || showToastOnClick || attemptsExhausted || !lesson.canAccessLessonExam;
    const isHighlighted = passed || underReview || canOpenExam;

    const buttonLabel = getLessonFinalExamButtonLabel(phase, {
      lessonFinalExam: t?.lessonFinalExam,
      lessonFinalExamPassed: t?.lessonFinalExamPassed,
      examRetake: t?.examRetake,
      lessonExamUnderReview: t?.lessonExamUnderReview,
    });

    return (
      <button
        type="button"
        onClick={() => void handleOpenLessonExam()}
        className={getExamButtonClassName(
          isClickable,
          passed,
          {
            successWhenEnabled: phase === "not_started" || passed,
            underReview,
            className: cn(LESSON_FINAL_EXAM_BUTTON_CLASS, options?.className),
          },
        )}
      >
        <Image
          src="/assets/images/exam.svg"
          alt=""
          width={16}
          height={16}
          className={cn(
            "shrink-0",
            isHighlighted && "brightness-0 invert",
            !isHighlighted && "opacity-60",
          )}
        />
        <span>{buttonLabel}</span>
      </button> 
    );
  };

  const lessonDescription =
    lesson?.content?.trim() || lesson?.briefContent?.trim() || "";

  const renderLessonMetaTabs = () => (
    <>
      <div className="mb-4 border-b border-[#efe7d8]">
        <div className="items-center grid grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveLessonTab("description")}
            className={`pb-2 text-md font-semibold transition-colors px-4 py-4 cursor-pointer ${
              activeLessonTab === "description"
                ? "scoundColor border-b-2 border-[#9F854E] lightBgColor"
                : "text-black bg-white"
            }`}
          >
            {t?.descriptionTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveLessonTab("files")}
            className={`pb-2 text-md font-semibold transition-colors px-4 py-4 cursor-pointer ${
              activeLessonTab === "files"
                ? "scoundColor border-b-2 border-[#9F854E] lightBgColor"
                : "text-black bg-white"
            }`}
          >
            {t?.filesTab}
          </button>
        </div>
      </div>

      <div>
        {activeLessonTab === "description" ? (
          lessonDescription ? (
            <div
              className="rounded-lg bg-white px-4 py-4 text-sm leading-relaxed descriptionColor md:text-base [&_a]:text-[#9F854E] [&_a]:underline [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mb-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-6 [&_p]:mb-3 [&_p:last-child]:mb-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-6"
              dangerouslySetInnerHTML={{ __html: lessonDescription }}
            />
          ) : (
            <p className="rounded-lg bg-white px-4 py-4">{t?.noDescription}</p>
          )
        ) : attachments.length === 0 ? (
          <p className="py-4 px-4 bg-white rounded-lg text-sm text-gray-600">
            {t?.noFiles}
          </p>
        ) : (
          <div className="space-y-2">
            {attachments.map((resource) => (
              <div
                key={resource.id}
                className="flex items-center justify-between rounded-lg bg-white shadow-r-sm px-3 py-3"
              >
                <div className="flex items-center gap-1">
                  <Image
                    src="/assets/images/pdf.svg"
                    alt=""
                    width={40}
                    height={40}
                    className="lightBgColor rounded-md p-1.5"
                  />
                  <span className="text-sm">{resource.title}</span>
                </div>

                {resource.url ? (
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cursor-pointer"
                    download
                  >
                    <Image
                      src="/assets/images/download.svg"
                      alt=""
                      width={35}
                      height={35}
                      className="rounded-md p-1.5 border border-gray-200"
                    />
                  </a>
                ) : (
                  <span className="cursor-default opacity-50">
                    <Image
                      src="/assets/images/download.svg"
                      alt=""
                      width={35}
                      height={35}
                      className="rounded-md p-1.5 border border-gray-200"
                    />
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const heroTitle =
    lesson?.lessonNumber && lesson?.title
      ? `${lesson.lessonNumber}: ${lesson.title}`
      : (lesson?.title ?? "");

  /** Unlock state comes from API (`can_access_video` / `is_locked`). */
  const isVideoUnlocked = (video: StudyLessonVideo) =>
    video.canAccessVideo && !video.isLocked;

  if (invalidId) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center px-4 text-center">
        <p className="text-lg mainColor font-medium mb-4">{t?.notFound}</p>
        <Link
          href={subjectContentHref}
          className="text-sm scoundColor hover:underline"
        >
          {backLabel}
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Hero stays mounted on refresh — same pattern as StudyTerms */}
      <SmallHeroSection
        title={
          <div className="text-center mt-20">
            <Link
              href={subjectContentHref}
              className="text-sm scoundColor hover:underline inline-block mb-2"
            >
              {backLabel}
            </Link>
            {showSkeleton ? (
              <SingleLessonHeroTitleSkeleton />
            ) : (
              <h1 className="text-2xl font-semibold mt-2 mb-1 mainColor">
                {heroTitle}
              </h1>
            )}
          </div>
        }
      />

      {showSkeleton && <SingleLessonContentSkeleton />}

      {showError && (
        <div className="container mx-auto flex min-h-[40vh] w-[90%] flex-col items-center justify-center bg-[#F6F6F6] py-16 text-center">
          {lessonAccessDenied ? (
            <>
              <Link
                href={subjectContentHref}
                className="text-sm scoundColor hover:underline"
              >
                {backLabel}
              </Link>
              <InfoModal
                open={accessDeniedOpen}
                onOpenChange={setAccessDeniedOpen}
                variant="info"
                title={subjectT?.lessonLockedTitle ?? ""}
                description={lessonAccessDeniedMessage}
                primaryLabel={subjectT?.close ?? ""}
                onPrimaryClick={() => setAccessDeniedOpen(false)}
                dir={dir}
              />
            </>
          ) : (
            <>
              <p className="text-lg mainColor font-medium mb-4">
                {t?.notFound}
              </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => refetch()}
              className="scoundBgColor rounded-lg px-4 py-2 text-sm text-white"
            >
              {t?.retry}
            </button>
            <Link
              href={subjectContentHref}
              className="text-sm scoundColor hover:underline self-center"
            >
                  {backLabel}
            </Link>
          </div>
            </>
          )}
        </div>
      )}

      {!showSkeleton && !showError && lesson && (
        <>
          {/* Subject title + instructor */}
          <div className="bg-white container w-[90%] mx-auto py-10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTitleBack}
                className="inline-flex shrink-0 cursor-pointer rounded-md p-1 hover:bg-[#f6f1e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9F854E]/40"
                aria-label={backLabel}
              >
                <Image
                  src="/assets/images/arrowLeft.svg"
                  alt=""
                  width={20}
                  height={20}
                />
              </button>
              <h1 className="text-xl font-semibold mainColor">
                {lesson.subjectName ?? lesson.title}
              </h1>
            </div>
            {lesson.doctorName ? (
              <div className="mt-3 flex items-center gap-3">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[#efe7d8]">
                  <Image
                    src={lesson.doctorImage ?? DefaultDoctorAvatar}
                    alt={lesson.doctorName}
                    fill
                    className="object-cover"
                    sizes="44px"
                    unoptimized={Boolean(lesson.doctorImage)}
                  />
                </div>
                <h2 className="text-sm font-semibold descriptionColor">
                  {lesson.doctorName}
                </h2>
              </div>
            ) : null}
          </div>

          <div className="bg-[#F6F6F6] px-2 pt-4 pb-16 md:pt-14 md:pb-24">
            <div className="container mx-auto w-[90%] grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Main player */}
              <div className="order-1 lg:order-0 lg:col-span-8 lg:row-start-1">
                <div className="bg-white rounded-2xl p-4 md:p-5 shadow-r-sm">
                  <div className="mb-4 flex w-full flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <h2 className="text-lg font-semibold">{lesson.title}</h2>

                    {hasVideos &&
                    activeVideo &&
                    activePlayback &&
                    !activeVideoWatchCompleted ? (
                      <div className="flex w-full flex-col gap-2 md:w-auto md:shrink-0 md:flex-row md:flex-nowrap md:items-center md:justify-end">
                        <button
                          type="button"
                          disabled={completingWatch}
                          onClick={() => void handleWatchComplete()}
                          className="text-[13px] text-white bkMainColor px-4 py-2 rounded-md
                           font-medium flex w-full shrink-0 items-center justify-center gap-1 cursor-pointer disabled:opacity-60 md:w-auto"
                        >
                          <span>{t?.watchComplete}</span>
                          <Check size={16} />
                        </button>
                        {renderLessonFinalExamButton({
                          className: "mt-0 w-full shrink-0 justify-center md:w-auto",
                        })}
                      </div>
                    ) : (
                      renderLessonFinalExamButton({
                        className: "w-full justify-center md:w-auto",
                      })
                    )}
                  </div>

                  {hasVideos && activePlayback ? (
                    <div className="relative w-full overflow-hidden rounded-xl bg-black">
                      {activePlayback.kind === "youtube" ? (
                        <iframe
                          key={activeVideo?.id}
                          className="w-full aspect-video"
                          src={activePlayback.src}
                          title={activeVideo?.title ?? "lesson video"}
                          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          loading="lazy"
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      ) : (
                        <video
                          key={activeVideo?.id}
                          className="w-full aspect-video bg-black"
                          src={activePlayback.src}
                          controls
                          playsInline
                        />
                      )}
                    </div>
                  ) : null}

                  {!hasVideos ? (
                    <div className="mt-2">{renderLessonMetaTabs()}</div>
                  ) : null}
                </div>
              </div>

              {/* Playlist stays with the lesson. On small screens the next-step card is a later grid item so description and files stay above it. */}
              <div className="contents lg:order-0 lg:col-span-4 lg:row-span-2 lg:row-start-1 lg:col-start-9 lg:block lg:h-fit lg:overflow-hidden lg:rounded-2xl lg:shadow-r-sm">
                <div className="order-2 h-fit overflow-hidden rounded-2xl shadow-r-sm lg:order-0 lg:overflow-visible lg:rounded-none lg:shadow-none">
                <div className="px-4 py-4 mb-4 bg-[#faf7f1]">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold mainColor">
                      {t?.overallProgress}
                    </h3>
                    <span className="text-xs scoundColor font-semibold">
                      {videosProgress.completed}/{videosProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#ece7db] rounded-full overflow-hidden">
                    <div
                      className="h-full scoundBgColor transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {hasVideos ? (
                <div className="max-h-140 overflow-x-hidden overflow-y-auto">
                  {videos.map((video, index) => {
                      const videoKey = String(video.id);
                      const unlocked = isVideoUnlocked(video);
                      const isActive = activeVideoId === videoKey;
                      const isDone = video.isCompleted;
                      const listTitle =
                        video.title ||
                        formatVideoListLabel(t?.videoNumber, index);

                      return (
                        <div
                          key={videoKey}
                          role={unlocked ? "button" : undefined}
                          tabIndex={unlocked ? 0 : -1}
                          onClick={() => unlocked && setActiveVideoId(videoKey)}
                          onKeyDown={(event) => {
                            if (!unlocked) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setActiveVideoId(videoKey);
                            }
                          }}
                          aria-disabled={!unlocked}
                          className={`w-full text-right px-4 py-3 transition-all duration-300 ease-in-out rounded-md
                      bg-white my-1 shadow-sm border
                      ${
                        isDone
                          ? "border-emerald-200"
                          : isActive
                            ? " border-[#9F854E]/30"
                            : "border-transparent"
                      }
                       ${unlocked ? "cursor-pointer" : "opacity-60 cursor-not-allowed"}`}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="flex shrink-0 items-center">
                              <span className="shrink-0 text-sm font-semibold tabular-nums me-4">
                                {index + 1}
                              </span>
                              {!unlocked ? (
                                <Image
                                  src="/assets/images/lock.svg"
                                  alt=""
                                  width={45}
                                  height={45}
                                  className="lightBgColor rounded-full"
                                />
                              ) : isDone ? (
                                <Image
                                  src="/assets/images/done.svg"
                                  alt=""
                                  width={45}
                                  height={45}
                                  className="lightBgColor rounded-full"
                                />
                              ) : (
                                <Image
                                  src="/assets/images/video-list.svg"
                                  alt=""
                                  width={45}
                                  height={45}
                                  className="lightBgColor rounded-full p-2.5"
                                />
                              )}
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-start">
                              {video.youtubeId ? (
                                <Image
                                  className="w-full shrink-0 lg:w-37.5 xl:w-22.5"
                                  width={90}
                                  height={50}
                                  src={`https://img.youtube.com/vi/${stripYoutubeVideoId(video.youtubeId)}/mqdefault.jpg`}
                                  alt=""
                                />
                              ) : (
                                <Image
                                  src="/assets/images/video-list.svg"
                                  alt=""
                                  width={45}
                                  height={45}
                                  className="lightBgColor  shrink-0 rounded-full p-2.5 "
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`mt-3 text-sm font-medium leading-snug wrap-break-word md:mt-0 
                                    ${isActive ? "mainColor" : "text-gray-600"}`}
                                >
                                  {listTitle}
                                </p>
                                  {/* if there video test */}
                                <div className="flex items-center justify-between gap-2">
                                  {renderVideoExamButton(video, {
                                    stopPropagation: true,
                                    className: "px-2 py-1",
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  }
                </div>
                ) : null}
                </div>

                {showSubjectFinalExamCard && subjectFinalExamUi ? (
                  <div className="order-4 overflow-hidden rounded-2xl bg-white px-4 py-4 shadow-r-sm lg:order-0 lg:mt-8 lg:rounded-none lg:border-t lg:border-[#efe7d8] lg:shadow-none">
                    {(() => {
                      const phase = subjectFinalExamUi.phase;
                      const passed = phase === "passed";
                      const underReview = phase === "under_review";
                      const subjectTitle =
                        currentSubject?.title || subjectT?.untitled || "";
                      const subjectTitleDisplay = truncateWithEllipsis(
                        subjectTitle,
                        LESSON_CARD_SUMMARY_MAX_LENGTH,
                      );
                      const statusLabel = passed
                        ? (subjectT?.completed ?? t?.completed)
                        : underReview
                          ? (subjectT?.subjectExamUnderReview ??
                            t?.lessonExamUnderReview)
                          : (subjectT?.notCompleted ?? t?.notCompleted);
                      const actionLabel = getSubjectExamActionLabel(phase, {
                        startSubjectExam: t?.startSubjectExam,
                        subjectExam: subjectT?.subjectExam,
                        subjectExamPassed: subjectT?.subjectExamPassed,
                        examRetake: t?.examRetake,
                        subjectExamUnderReview:
                          subjectT?.subjectExamUnderReview,
                      });
                      const cardHint = subjectFinalExamUi.canOpenExam
                        ? (t?.subjectFinalExamCardHint ?? subjectTitleDisplay)
                        : subjectTitleDisplay;

                      return (
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={`${t?.subjectFinalExamCardTitle ?? subjectT?.subjectExam ?? ""} — ${actionLabel}`}
                          onClick={() => void handleOpenSubjectExam()}
                          onKeyDown={(event) =>
                            handleLessonCardKeyDown(event, () => {
                              void handleOpenSubjectExam();
                            })
                          }
                          className={cn(
                            "rounded-xl border p-4 shadow-sm transition-shadow cursor-pointer hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9f854e]/40",
                            passed
                              ? "border-emerald-100 bg-emerald-50/80"
                              : underReview
                                ? "border-gray-200 bg-gray-50"
                                : "border-[#efe7d8] bg-[linear-gradient(180deg,#fffdf9_0%,#faf7f1_100%)]",
                            !subjectFinalExamUi.canOpenExam &&
                              !subjectFinalExamUi.showToastOnClick &&
                              "opacity-80",
                          )}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <div className="relative">
                              <span
                                className={cn(
                                  "inline-flex items-center justify-center rounded-md px-3 py-2",
                                  passed
                                    ? "bg-emerald-100 text-emerald-700"
                                    : underReview
                                      ? "bg-gray-200 text-gray-600"
                                      : "scoundColor bg-[#efece7]",
                                )}
                              >
                                <Image
                                  src={subjectExamIcon.src}
                                  alt=""
                                  width={22}
                                  height={22}
                                  className={cn(
                                    "shrink-0",
                                    (passed || underReview) &&
                                      "brightness-0 opacity-70",
                                  )}
                                />
                              </span>
                              <div className="pointer-events-none absolute right-0 bottom-0">
                                <Image
                                  src="/assets/images/lineCard.svg"
                                  alt=""
                                  width={100}
                                  height={100}
                                  className="h-full w-full"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-5">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <h4 className="text-sm font-semibold text-gray-500">
                                {t?.subjectFinalExamCardTitle ??
                                  subjectT?.subjectExam}
                              </h4>
                              <span
                                className={cn(
                                  "rounded-3xl px-3 py-1.5 text-[10px]",
                                  passed
                                    ? "bg-emerald-100 text-emerald-700"
                                    : underReview
                                      ? "bg-gray-200 text-gray-600"
                                      : "scoundColor bg-[#efece7]",
                                )}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <h5
                              className="mb-3 text-xs text-gray-500"
                              title={
                                !subjectFinalExamUi.canOpenExam &&
                                subjectTitle.length >
                                  LESSON_CARD_SUMMARY_MAX_LENGTH
                                  ? subjectTitle
                                  : undefined
                              }
                            >
                              {cardHint}
                            </h5>
                          </div>
                          <hr className="my-3" />
                          <div className="flex items-center justify-between">
                            <div className="flex items-center border-b border-[#9f854e] pb-2">
                              <span className="rounded-md text-xs font-semibold scoundColor">
                                {actionLabel}
                              </span>
                              <span>
                                <Image
                                  src="/assets/images/arrow-left.svg"
                                  width={20}
                                  height={20}
                                  alt=""
                                />
                              </span>
                            </div>
                            <div className="flex items-center">
                              <Image
                                src="/assets/images/exam.svg"
                                width={16}
                                height={16}
                                alt=""
                              />
                              <p className="mx-1 descriptionColor">
                                <span className="me-0.5">
                                  {currentSubject?.lessonExamsCount ?? 1}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    {subjectExamPassed && nextSubject ? (
                      <button
                        type="button"
                        onClick={handleNextSubjectActivate}
                        aria-label={
                          nextSubject.title
                            ? `${t?.goToNextSubject ?? ""} — ${nextSubject.title}`
                            : t?.goToNextSubject
                        }
                        className="bkMainColor mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#9F854E] px-4 py-2.5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9f854e]/40"
                      >
                        <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25D366] opacity-75" />
                          <span className="relative inline-flex h-3 w-3 rounded-full bg-[#25D366] shadow-[0_0_0_3px_rgba(37,211,102,0.2)]" />
                        </span>
                        <span className="min-w-0 text-center">
                          <span className="block text-white">{t?.goToNextSubject}</span>
                          {nextSubject.title ? (
                            <span className="mt-0.5 block truncate text-xs font-medium text-white">
                              {truncateWithEllipsis(
                                nextSubject.title,
                                LESSON_CARD_SUMMARY_MAX_LENGTH,
                              )}
                            </span>
                          ) : null}
                        </span>
                        <Image
                          src="/assets/images/arrow-left.svg"
                          width={20}
                          height={20}
                          alt=""
                          className="brightness-0 invert"
                        />
                      </button>
                    ) : null}
                  </div>
                ) : nextLesson && nextLessonIndex >= 0 ? (
                  <div className="order-4 overflow-hidden rounded-2xl bg-white px-4 py-4 shadow-r-sm lg:order-0 lg:mt-8 lg:rounded-none lg:border-t lg:border-[#efe7d8] lg:shadow-none">
                    {(() => {
                      const completed = isLessonFullyCompleted(nextLesson);
                      const lessonSummary =
                        nextLesson.title ||
                        nextLesson.briefContent ||
                        subjectT?.untitled ||
                        "";
                      const lessonSummaryDisplay = truncateWithEllipsis(
                        lessonSummary,
                        LESSON_CARD_SUMMARY_MAX_LENGTH,
                      );
                      const statusLabel = completed
                        ? subjectT?.completed ?? t?.completed
                        : subjectT?.notCompleted ?? t?.notCompleted;
                      const actionLabel = getLessonActionLabel(nextLesson, {
                        startStudy: subjectT?.startStudy,
                        continueStudy: subjectT?.continueStudy,
                        viewLesson: subjectT?.viewLesson,
                      });

                      return (
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={`${nextLesson.lessonNumber || formatLessonLabel(subjectT?.lessonNumber, nextLessonIndex)} — ${actionLabel}`}
                          onClick={handleNextLessonActivate}
                          onKeyDown={(event) =>
                            handleLessonCardKeyDown(
                              event,
                              handleNextLessonActivate,
                            )
                          }
                          className={cn(
                            "rounded-xl border p-4 shadow-sm transition-shadow cursor-pointer hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9f854e]/40",
                            completed
                              ? "border-emerald-100 bg-emerald-50/80"
                              : "border-gray-100 bg-[#fafafa]",
                            !canOpenNextLesson && "opacity-80",
                          )}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <div className="relative">
                              <span
                                className={cn(
                                  "rounded-md px-3 py-2 text-xl font-semibold",
                                  completed
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "scoundColor bg-[#efece7]",
                                )}
                              >
                                {String(nextLessonIndex + 1).padStart(2, "0")}
                              </span>
                              <div className="pointer-events-none absolute right-0 bottom-0">
                                <Image
                                  src="/assets/images/lineCard.svg"
                                  alt=""
                                  width={100}
                                  height={100}
                                  className="h-full w-full"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-5">
                            <div className="mb-2 flex items-center justify-between">
                              <h4 className="text-sm font-semibold text-gray-500">
                                {nextLesson.lessonNumber ||
                                  formatLessonLabel(
                                    subjectT?.lessonNumber,
                                    nextLessonIndex,
                                  )}
                              </h4>
                              <span
                                className={cn(
                                  "rounded-3xl px-3 py-1.5 text-[10px]",
                                  completed
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "scoundColor bg-[#efece7]",
                                )}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <h5
                              className="mb-3 text-xs text-gray-500"
                              title={
                                lessonSummary.length >
                                LESSON_CARD_SUMMARY_MAX_LENGTH
                                  ? lessonSummary
                                  : undefined
                              }
                            >
                              {lessonSummaryDisplay}
                            </h5>
                          </div>
                          <hr className="my-3" />
                          <div className="flex items-center justify-between">
                            <div className="flex items-center border-b border-[#9f854e] pb-2">
                              <span className="rounded-md text-xs font-semibold scoundColor">
                                {actionLabel}
                              </span>
                              <span>
                                <Image
                                  src="/assets/images/arrow-left.svg"
                                  width={20}
                                  height={20}
                                  alt=""
                                />
                              </span>
                            </div>
                            <div className="flex flex-wrap justify-center gap-1 sm:justify-start">
                              <div className="flex items-center">
                                <Image
                                  src="/assets/images/video-circle.svg"
                                  width={16}
                                  height={16}
                                  alt=""
                                />
                                <p className="mx-1 descriptionColor">
                                  <span className="me-0.5">
                                    {nextLesson.videosCount}
                                  </span>
                                </p>
                              </div>
                              <div className="flex items-center">
                                <Image
                                  src="/assets/images/doc.svg"
                                  width={16}
                                  height={16}
                                  alt=""
                                />
                                <p className="mx-1 descriptionColor">
                                  <span className="me-0.5">
                                    {nextLesson.attachmentsCount}
                                  </span>
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ) : null}
          </div>

              {hasVideos ? (
                <div className="order-3 lg:order-0 lg:col-span-8 lg:row-start-2 rounded-2xl shadow-r-sm">
                  {renderLessonMetaTabs()}
                </div>
              ) : null}
            </div>
          </div>

          <InfoModal
            open={nextLessonBlockedOpen}
            onOpenChange={setNextLessonBlockedOpen}
            variant="info"
            title={t?.nextLessonLockedTitle ?? ""}
            description={t?.nextLessonLockedMessage}
            primaryLabel={subjectT?.close ?? ""}
            onPrimaryClick={() => setNextLessonBlockedOpen(false)}
            dir={dir}
          />

          <InfoModal
            open={nextSubjectLockedOpen}
            onOpenChange={setNextSubjectLockedOpen}
            variant="info"
            title={t?.nextSubjectLockedTitle ?? ""}
            description={
              t?.nextSubjectLockedMessage ?? subjectT?.subjectLockedMessage
            }
            primaryLabel={subjectT?.close ?? ""}
            onPrimaryClick={() => setNextSubjectLockedOpen(false)}
            dir={dir}
          />

          <InfoModal
            open={examAccessBlockedOpen}
            onOpenChange={(open) => {
              setExamAccessBlockedOpen(open);
              if (!open) {
                setExamAttemptRequestTarget(null);
                setExamAttemptRequestPending(false);
              }
            }}
            variant="info"
            title=""
            description={examAccessBlockedDescription}
            primaryLabel={
              examAccessBlockedShowRequest
                ? examAttemptRequestPending
                  ? (t?.examAttemptRequestPendingAction ?? "")
                  : (t?.examAttemptRequestAction ?? "")
                : (subjectT?.close ?? "")
            }
            primaryLoading={requestingExamAttempt}
            primaryDisabled={
              examAccessBlockedShowRequest && examAttemptRequestPending
            }
            onPrimaryClick={
              examAccessBlockedShowRequest
                ? examAttemptRequestPending
                  ? undefined
                  : handleRequestExamAttempt
                : () => setExamAccessBlockedOpen(false)
            }
            secondaryLabel={
              examAccessBlockedShowRequest ? (subjectT?.close ?? "") : ""
            }
            dir={dir}
          />

          <ExamModal
            open={examOpen}
            onOpenChange={(open) => {
              if (!open) resetExamState();
              else setExamOpen(true);
            }}
            exam={examData}
            loading={loadingExam}
            submitting={submittingExam}
            result={examResult}
            dir={dir}
            labels={examModalLabels}
            onSubmit={handleSubmitExam}
            onRetake={handleRetakeExam}
            onCloseResult={resetExamState}
          />
        </>
      )}
    </div>
  );
};

export default SingleLessonContent;
