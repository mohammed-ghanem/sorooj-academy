import {
  extractApiSuccessMessage,
  extractStudyStartFromPayload,
  readRtkQueryHttpStatus,
  studyPeriodHasStarted,
} from "@/lib/studentProgram/programErrors";
import {
  setStudiesHaveStartedInCookie,
  studiesHaveStartedFromCookie,
} from "@/lib/auth/studentGate";

export type EnrollGateSnapshot = {
  message: string;
  studyStartsAt: string | null;
  /** Mirrors API `studies_have_started` (default false). */
  studiesHaveStarted: boolean;
  /** @deprecated Use `studiesHaveStarted` — kept for modal/date fallback only. */
  studyOpen: boolean;
};

function payloadAllowsStudy(data: Record<string, unknown>): boolean {
  if (data.can_start_study === true || data.study_open === true) return true;
  if (data.can_start === true || data.study_started === true) return true;
  return false;
}

function payloadBlocksStudy(data: Record<string, unknown>): boolean {
  if (data.can_start_study === false || data.study_open === false) return true;
  if (data.can_start === false) return true;
  return false;
}

function readStudiesHaveStartedFlag(
  data: Record<string, unknown>,
): boolean | undefined {
  const value = data.studies_have_started;
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  return undefined;
}

function pushPayloadRecord(
  records: Record<string, unknown>[],
  value: unknown,
) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  records.push(value as Record<string, unknown>);
}

function collectPayloadRecords(payload: unknown): Record<string, unknown>[] {
  const records: Record<string, unknown>[] = [];
  pushPayloadRecord(records, payload);
  if (!payload || typeof payload !== "object") return records;
  const root = payload as Record<string, unknown>;
  pushPayloadRecord(records, root.data);
  pushPayloadRecord(records, root.user);
  pushPayloadRecord(records, root.student);
  const nested = root.data;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const data = nested as Record<string, unknown>;
    pushPayloadRecord(records, data.user);
    pushPayloadRecord(records, data.student);
    pushPayloadRecord(records, data.enrollment);
  }
  return records;
}

function resolveStudiesHaveStarted(
  records: Record<string, unknown>[],
): boolean {
  for (const rec of records) {
    const flag = readStudiesHaveStartedFlag(rec);
    if (flag === true) return true;
  }
  return false;
}

/** RTK `unwrap()` rejection shape from `axiosBaseQuery`. */
export function readEnrollApiHttpStatus(error: unknown): number | undefined {
  return readRtkQueryHttpStatus(error);
}
/**
 * `POST /enroll-in-program` returns 422 when enrollment is not allowed
 * (e.g. no open batch). Disable retry in the enroll modal for that case only.
 */
export function shouldBlockEnrollRetry(error: unknown): boolean {
  return readEnrollApiHttpStatus(error) === 422;
}

/** Re-evaluate enroll snapshot from API payload fields (no message heuristics). */
export function finalizeEnrollGate(
  snap: Pick<EnrollGateSnapshot, "message" | "studyStartsAt">,
  payload?: unknown,
): EnrollGateSnapshot {
  const records = payload ? collectPayloadRecords(payload) : [];

  let explicitAllow = false;
  let explicitBlock = false;
  for (const rec of records) {
    if (payloadAllowsStudy(rec)) explicitAllow = true;
    if (payloadBlocksStudy(rec)) explicitBlock = true;
  }

  let studiesHaveStarted = resolveStudiesHaveStarted(records);

  if (!studiesHaveStarted && payload) {
    if (explicitAllow) {
      studiesHaveStarted = true;
    } else if (snap.studyStartsAt && studyPeriodHasStarted(snap.studyStartsAt)) {
      studiesHaveStarted = true;
    }
  }

  if (!studiesHaveStarted && !payload) {
    studiesHaveStarted = studiesHaveStartedFromCookie();
  }

  let studyOpen = studiesHaveStarted;
  if (!studyOpen) {
    if (snap.studyStartsAt && studyPeriodHasStarted(snap.studyStartsAt)) {
      studyOpen = true;
    } else if (explicitAllow) {
      studyOpen = true;
    } else if (explicitBlock) {
      studyOpen = false;
    } else if (snap.studyStartsAt) {
      studyOpen = studyPeriodHasStarted(snap.studyStartsAt);
    }
  }

  return {
    message: snap.message,
    studyStartsAt: snap.studyStartsAt,
    studiesHaveStarted,
    studyOpen,
  };
}

/** Write the open-study flag before navigation. A passed start date counts. */
export function commitEnrollGate(snap: EnrollGateSnapshot): EnrollGateSnapshot {
  if (snap.studiesHaveStarted) {
    setStudiesHaveStartedInCookie(true);
  }

  return {
    ...snap,
    studiesHaveStarted:
      studiesHaveStartedFromCookie() || snap.studiesHaveStarted,
  };
}

/** Parse `POST /enroll-in-program` and sync `studies_have_started` on the user cookie. */
export function parseEnrollResponse(payload: unknown): EnrollGateSnapshot {
  const message = extractApiSuccessMessage(payload) ?? "";
  const studyStartsAt = extractStudyStartFromPayload(payload);
  return commitEnrollGate(
    finalizeEnrollGate({ message, studyStartsAt }, payload),
  );
}

export function canEnterStudyTerm(): boolean {
  return studiesHaveStartedFromCookie();
}

