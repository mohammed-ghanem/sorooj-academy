"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Cookies from "js-cookie";
import { ChevronDown, User, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useLogoutMutation } from "@/store/auth/authApi";
import TranslateHook from "@/translate/TranslateHook";
import ConfirmLogoutDialog from "@/components/shared/ConfirmLogoutDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type NavbarUserMenuProps = {
  displayName: string | null;
  studentFallback?: string;
  lang: string;
  /** e.g. close mobile drawer after logout */
  onAfterLogout?: () => void;
  /** Wider trigger on mobile drawer */
  className?: string;
};

const clearAuthCookies = () => {
  Cookies.remove("access_token", { path: "/" });
  Cookies.remove("reset_token", { path: "/" });
  Cookies.remove("user", { path: "/" });
  Cookies.remove("reset_email", { path: "/" });
  Cookies.remove("auth_otp_flow", { path: "/" });
};

const ARABIC_LETTER =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

const WIDE_NAME_LENGTH = 15;

function nameDirection(text: string): "rtl" | "ltr" {
  return ARABIC_LETTER.test(text) ? "rtl" : "ltr";
}

function truncateDisplayName(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  const cut = trimmed.slice(0, maxLength).trimEnd();
  const isolate = nameDirection(cut) === "rtl" ? "\u2067" : "\u2066";
  return `${isolate}${cut} ...\u2069`;
}

export default function NavbarUserMenu({
  displayName,
  studentFallback,
  lang,
  onAfterLogout,
  className,
}: NavbarUserMenuProps) {
  const translate = TranslateHook();
  const router = useRouter();
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const fullLabel = displayName?.trim() || studentFallback || "Student";
  const wideLabel = truncateDisplayName(fullLabel, WIDE_NAME_LENGTH);
  const dd = translate?.pages?.userDropDown;

  const handleLogoutConfirm = async () => {
    try {
      const result = await logout().unwrap();
      clearAuthCookies();
      window.dispatchEvent(new Event("sorooj-auth-session"));
      toast.success(result?.message ?? dd?.logout ?? "");
      setLogoutDialogOpen(false);
      setMenuOpen(false);
      onAfterLogout?.();
      router.refresh();
      router.push(`/${lang}`);
    } catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message;
      toast.error(msg ?? dd?.logout ?? "Logout failed");
      clearAuthCookies();
      window.dispatchEvent(new Event("sorooj-auth-session"));
      setLogoutDialogOpen(false);
      setMenuOpen(false);
      onAfterLogout?.();
      router.push(`/${lang}`);
    }
  };

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} dir={lang === "en" ? "ltr" : "rtl"}>
        <DropdownMenuTrigger
          className={cn(
            "flex min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-sm font-bold mainColor outline-none",
            "hover:bg-black/5  focus-visible:ring-[#9F854E]/40 outline-none ",
            " border-none focus-visible:ring-0 focus-visible:ring-offset-0 cursor-pointer",
            className,
          )}
        >
          <span
            className="min-w-0 flex-1 truncate xl:hidden"
            dir={nameDirection(fullLabel)}
            title={fullLabel}
          >
            {fullLabel}
          </span>
          <span
            className="hidden whitespace-nowrap xl:inline"
            dir={nameDirection(fullLabel)}
            title={fullLabel}
          >
            {wideLabel}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-70" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          
          className="min-w-48 dir-rtl"
          sideOffset={6}
        >
          <DropdownMenuLabel
            className="max-w-60 font-semibold wrap-break-word"
            dir={nameDirection(fullLabel)}
            title={fullLabel}
          >
            {fullLabel}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link
              href={`/${lang}/profile`}
              className="flex cursor-pointer items-center gap-2"
            >
              <User className="size-4" />
              {dd?.profile ?? "Profile"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link
              href={`/${lang}/change-password`}
              className="flex cursor-pointer items-center gap-2"
            >
              <KeyRound className="size-4" />
              {dd?.changePassword ?? "Change Password"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="cursor-pointer scoundBgColor text-white! font-semibold"
            onSelect={(e) => {
              e.preventDefault();
              setLogoutDialogOpen(true);
            }}
          >
            {dd?.logout ?? "Logout"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmLogoutDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        onConfirm={handleLogoutConfirm}
        isLoading={isLoggingOut}
      />
    </>
  );
}
