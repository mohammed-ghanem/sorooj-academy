/* eslint-disable @typescript-eslint/no-explicit-any */
import { createApi } from "@reduxjs/toolkit/query/react";
import Cookies from "js-cookie";
import { axiosBaseQuery } from "@/store/base/axiosBaseQuery";
import { persistAuthUserCookie } from "@/lib/auth/studentGate";

/** Match `studyTermsApi`: URL `lang` first, then cookie, then `ar`. */
function resolveAcceptLanguage(lang?: string): string {
  const fromArg =
    typeof lang === "string" && lang.trim() !== "" ? lang.trim() : "";
  return fromArg || Cookies.get("lang") || "ar";
}

function persistUserFromProgramResponse(payload: unknown) {
  persistAuthUserCookie(payload, true);
}

export type HomeStatistic = {
  key: string;
  value: number;
  label: string;
  orderIndex: number;
};

function toNumericValue(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (!Number.isNaN(n)) return n;
  }
  return 0;
}

function asNonEmptyString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mapStatistic(raw: any, index: number): HomeStatistic | null {
  const key = asNonEmptyString(raw?.key);
  const label = asNonEmptyString(raw?.label);
  if (!key && !label) return null;
  return {
    key: key || label,
    value: toNumericValue(raw?.value),
    label: label || key,
    orderIndex: readOrderIndex(raw, index),
  };
}

function extractStatistics(payload: unknown): HomeStatistic[] {
  const p = payload as any;
  const raw = p?.data?.Statistics ?? p?.data?.statistics;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapStatistic)
    .filter((item: HomeStatistic | null): item is HomeStatistic => item !== null)
    .sort(byOrderIndex);
}

export type HomeFeature = {
  id: number;
  orderIndex: number;
  title: string;
  description: string;
  icon: string;
};

function toNumericId(value: unknown): number | undefined {
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (!Number.isNaN(n)) return n;
  }
  return undefined;
}

/** Dashboard order, then API array position — never sort homepage items by id. */
function readOrderIndex(raw: any, fallbackIndex: number): number {
  return (
    toNumericId(raw?.order_index) ??
    toNumericId(raw?.order) ??
    toNumericId(raw?.sort_order) ??
    toNumericId(raw?.sequence) ??
    fallbackIndex
  );
}

function byOrderIndex<T extends { orderIndex: number }>(a: T, b: T): number {
  return a.orderIndex - b.orderIndex;
}

function mapHomeFeature(raw: any, index: number): HomeFeature | null {
  const id = toNumericId(raw?.id);
  const title = asNonEmptyString(raw?.title);
  if (id === undefined || !title) return null;

  return {
    id,
    orderIndex: readOrderIndex(raw, index),
    title,
    description: asNonEmptyString(raw?.description),
    icon: asNonEmptyString(raw?.icon),
  };
}

function extractHomeFeatures(payload: unknown): HomeFeature[] {
  const p = payload as any;
  const raw = p?.data?.HomeFeatures ?? p?.data?.homeFeatures ?? p?.data?.features;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapHomeFeature)
    .filter((item: HomeFeature | null): item is HomeFeature => item !== null)
    .sort(byOrderIndex);
}

export type HomeGoal = {
  id: number;
  orderIndex: number;
  title: string;
  description: string;
  image: string;
  icon: string;
};

function mapHomeGoal(raw: any, index: number): HomeGoal | null {
  const id = toNumericId(raw?.id);
  const title = asNonEmptyString(raw?.title);
  if (id === undefined || !title) return null;

  return {
    id,
    orderIndex: readOrderIndex(raw, index),
    title,
    description: asNonEmptyString(raw?.description),
    image: asNonEmptyString(raw?.image),
    icon: asNonEmptyString(raw?.icon),
  };
}

function extractHomeGoals(payload: unknown): HomeGoal[] {
  const p = payload as any;
  const raw = p?.data?.HomeGoals ?? p?.data?.homeGoals ?? p?.data?.goals;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapHomeGoal)
    .filter((item: HomeGoal | null): item is HomeGoal => item !== null)
    .sort(byOrderIndex);
}

export type HomeMethodology = {
  id: number;
  orderIndex: number;
  title: string;
  description: string;
  icon: string;
};

function mapHomeMethodology(raw: any, index: number): HomeMethodology | null {
  const id = toNumericId(raw?.id);
  const title = asNonEmptyString(raw?.title);
  if (id === undefined || !title) return null;

  return {
    id,
    orderIndex: readOrderIndex(raw, index),
    title,
    description: asNonEmptyString(raw?.description),
    icon: asNonEmptyString(raw?.icon),
  };
}

function extractHomeMethodologies(payload: unknown): HomeMethodology[] {
  const p = payload as any;
  const raw =
    p?.data?.homeMethodologies ??
    p?.data?.HomeMethodologies ??
    p?.data?.methodologies;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapHomeMethodology)
    .filter(
      (item: HomeMethodology | null): item is HomeMethodology => item !== null,
    )
    .sort(byOrderIndex);
}

export type HomeStudyLevel = {
  id: number;
  orderIndex: number;
  title: string;
  description: string;
  image: string;
};

function mapHomeStudyLevel(raw: any): HomeStudyLevel | null {
  const id = toNumericId(raw?.id);
  const title = asNonEmptyString(raw?.title);
  if (id === undefined || !title) return null;

  return {
    id,
    orderIndex: readOrderIndex(raw, id),
    title,
    description: asNonEmptyString(raw?.description),
    image: asNonEmptyString(raw?.image),
  };
}

export type EnrollmentStatus = {
  isEnrollmentOpen: boolean;
  startYear: number | null;
  endYear: number | null;
};

function asBooleanFlag(value: unknown): boolean {
  if (value === true || value === 1 || value === "1" || value === "true") {
    return true;
  }
  return false;
}

function asYear(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

export type LiveBroadcast = {
  id: number;
  youtubeUrl: string;
  youtubeVideoId: string;
  embedUrl: string;
  description: string;
  broadcastDate: string;
  startTime: string;
  startsAt: string;
  isVisible: boolean;
  status: string;
  statusLabel: string;
};

function extractLiveBroadcast(payload: unknown): LiveBroadcast | null {
  const p = payload as any;
  const raw = p?.data?.live_broadcast ?? p?.data?.liveBroadcast ?? null;
  if (!raw || typeof raw !== "object") return null;

  const id = toNumericId(raw.id);
  const youtubeVideoId = asNonEmptyString(raw.youtube_video_id);
  const embedUrl = asNonEmptyString(raw.embed_url);
  const youtubeUrl = asNonEmptyString(raw.youtube_url);
  if (id === undefined && !youtubeVideoId && !embedUrl && !youtubeUrl) {
    return null;
  }

  return {
    id: id ?? 0,
    youtubeUrl,
    youtubeVideoId,
    embedUrl,
    description: asNonEmptyString(raw.description),
    broadcastDate: asNonEmptyString(raw.broadcast_date),
    startTime: asNonEmptyString(raw.start_time),
    startsAt: asNonEmptyString(raw.starts_at),
    isVisible: asBooleanFlag(raw.is_visible),
    status: asNonEmptyString(raw.status),
    statusLabel: asNonEmptyString(raw.status_label),
  };
}

function extractEnrollmentStatus(payload: unknown): EnrollmentStatus {
  const p = payload as any;
  const d = p?.data ?? p ?? {};
  return {
    isEnrollmentOpen: asBooleanFlag(d.is_enrollment_open),
    startYear: asYear(d.start_year),
    endYear: asYear(d.end_year),
  };
}

function extractHomeStudyLevels(payload: unknown): HomeStudyLevel[] {
  const p = payload as any;
  const raw =
    p?.data?.HomeStudyLevels ??
    p?.data?.homeStudyLevels ??
    p?.data?.studyLevels;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapHomeStudyLevel)
    .filter((item: HomeStudyLevel | null): item is HomeStudyLevel => item !== null)
    .sort((a: HomeStudyLevel, b: HomeStudyLevel) => {
      if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
      return a.id - b.id;
    });
}

export const studentHomeApi = createApi({
  reducerPath: "studentHomeApi",
  baseQuery: axiosBaseQuery(),
  refetchOnFocus: true,
  refetchOnMountOrArgChange: true,
  tagTypes: [
    "StudentHome",
    "HomeStatistics",
    "HomeFeatures",
    "HomeGoals",
    "HomeMethodologies",
    "HomeStudyLevels",
    "EnrollmentStatus",
    "LiveBroadcast",
  ],
  endpoints: (builder) => ({
    /** GET `/home-study-levels` → homepage study system timeline. */
    getHomeStudyLevels: builder.query<HomeStudyLevel[], { lang: string }>({
      query: ({ lang }) => ({
        url: "/home-study-levels",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): HomeStudyLevel[] => {
        return extractHomeStudyLevels(response);
      },
      providesTags: ["HomeStudyLevels"],
    }),

    /** GET `/home-methodologies` → homepage study methodology list. */
    getHomeMethodologies: builder.query<HomeMethodology[], { lang: string }>({
      query: ({ lang }) => ({
        url: "/home-methodologies",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): HomeMethodology[] => {
        return extractHomeMethodologies(response);
      },
      providesTags: ["HomeMethodologies"],
    }),

    /** GET `/home-goals` → homepage goal cards. */
    getHomeGoals: builder.query<HomeGoal[], { lang: string }>({
      query: ({ lang }) => ({
        url: "/home-goals",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): HomeGoal[] => {
        return extractHomeGoals(response);
      },
      providesTags: ["HomeGoals"],
    }),

    /** GET `/home-features` → homepage feature cards. */
    getHomeFeatures: builder.query<HomeFeature[], { lang: string }>({
      query: ({ lang }) => ({
        url: "/home-features",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): HomeFeature[] => {
        return extractHomeFeatures(response);
      },
      providesTags: ["HomeFeatures"],
    }),

    /** GET `/statistics` → homepage counters. */
    getHomeStatistics: builder.query<HomeStatistic[], { lang: string }>({
      query: ({ lang }) => ({
        url: "/statistics",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): HomeStatistic[] => {
        return extractStatistics(response);
      },
      providesTags: ["HomeStatistics"],
    }),

    /** GET `/live-broadcast` → current live broadcast announcement. */
    getLiveBroadcast: builder.query<LiveBroadcast | null, { lang: string }>({
      query: ({ lang }) => ({
        url: "/live-broadcast",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): LiveBroadcast | null => {
        return extractLiveBroadcast(response);
      },
      providesTags: ["LiveBroadcast"],
    }),

    /** GET `/enrollment-status` → homepage batch badge. */
    getEnrollmentStatus: builder.query<EnrollmentStatus, { lang: string }>({
      query: ({ lang }) => ({
        url: "/enrollment-status",
        method: "GET",
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      transformResponse: (response: unknown): EnrollmentStatus => {
        return extractEnrollmentStatus(response);
      },
      providesTags: ["EnrollmentStatus"],
    }),

    // ---------------- ENROLL IN PROGRAM ----------------
    enrollInProgram: builder.mutation<unknown, { lang: string }>({
      query: ({ lang }) => ({
        url: "/enroll-in-program",
        method: "POST",
        data: new FormData(),
        auth: true,
        withCsrf: true,
        headers: {
          "Accept-Language": resolveAcceptLanguage(lang),
        },
      }),
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          persistUserFromProgramResponse(data);
        } catch {
          /* handled in component */
        }
      },
    }),
  }),
});

export const {
  useGetHomeStudyLevelsQuery,
  useGetHomeMethodologiesQuery,
  useGetHomeGoalsQuery,
  useGetHomeFeaturesQuery,
  useGetHomeStatisticsQuery,
  useGetEnrollmentStatusQuery,
  useGetLiveBroadcastQuery,
  useEnrollInProgramMutation,
} = studentHomeApi;
