import { Skeleton } from "@/components/ui/skeleton";

/** Same shell as `TopNotifcationHeader` so the navbar does not jump while the session or the text is still loading. */
export default function TopNotificationHeaderSkeleton() {
  return (
    <div className="w-full px-3 pt-3 sm:px-4" aria-hidden="true">
      <div
        className="flex w-full md:w-1/2 mx-auto flex-col items-center justify-center gap-2.5 rounded-xl bkMainColor px-4 py-2.5 shadow-sm sm:flex-row sm:gap-4 sm:px-6"
        aria-busy="true"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Skeleton className="h-2.5 w-3 shrink-0 rounded-full bg-[#25D366]/40" />
          <Skeleton className="h-4 w-full max-w-sm rounded-md bg-[#f7f4ee]/25" />
        </div>
        <Skeleton className="h-9 w-full shrink-0 rounded-lg opacity-80 scoundBgColor sm:w-36" />
      </div>
    </div>
  );
}
