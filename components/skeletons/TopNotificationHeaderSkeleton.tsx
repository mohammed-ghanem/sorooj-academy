import type { Ref } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Holds the same width as the notification sentence so the button does not jump. */
export function TopNotificationTextSkeleton({ text }: { text: string }) {
  return (
    <span className="relative inline-block max-w-full text-start">
      <span className="invisible text-[13px] font-semibold leading-6 sm:text-sm">
        {text}
      </span>
      <Skeleton
        className="absolute inset-y-1 inset-x-0 rounded-md bg-[#f7f4ee]/30"
        aria-hidden
      />
    </span>
  );
}

type TopNotificationHeaderSkeletonProps = {
  message: string;
  joinLabel: string;
  noticeRef?: Ref<HTMLDivElement>;
};

/** Same shell as `TopNotifcationHeader` while the session or the sentence is still loading. */
export default function TopNotificationHeaderSkeleton({
  message,
  joinLabel,
  noticeRef,
}: TopNotificationHeaderSkeletonProps) {
  return (
    <div
      ref={noticeRef}
      data-student-notice=""
      className="w-full px-3 pt-3 sm:px-4"
      aria-hidden="true"
    >
      <div
        className="flex w-full md:w-1/2 mx-auto flex-col items-center justify-center gap-2.5 rounded-xl bkMainColor px-4 py-2.5 shadow-sm sm:flex-row sm:gap-4 sm:px-6"
        aria-busy="true"
      >
        <p className="flex min-w-0 items-center gap-2.5">
          <span className="h-3 w-3 shrink-0 rounded-full bg-[#25D366]/70" aria-hidden />
          <TopNotificationTextSkeleton text={message} />
        </p>
        <span className="scoundBgColor inline-flex w-full shrink-0 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white sm:w-auto">
          {joinLabel}
        </span>
      </div>
    </div>
  );
}
