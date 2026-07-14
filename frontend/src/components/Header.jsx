import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, Bell, ChevronDown, LogOut, User, CreditCard, FileText, Users, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/auth";
import Logo from "@/components/Logo";

export default function Header({ compact = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const initial = (user?.name || user?.user_id || "R").slice(0, 1).toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
        <Link to={user ? "/dashboard" : "/"} data-testid="brand-link">
          <Logo size={40} showText={!compact} />
        </Link>

        {user ? (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full"
              onClick={() => navigate("/dashboard?tab=alerts")}
              data-testid="header-alerts-btn"
              aria-label="Alerts"
            >
              <Bell className="h-5 w-5 text-slate-600" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild data-testid="header-user-menu-trigger">
                <Button variant="ghost" className="rounded-full h-11 pl-1 pr-3 gap-2">
                  <Avatar className="h-8 w-8 border border-slate-200">
                    {user.picture && <AvatarImage src={user.picture} alt={user.name || user.user_id} />}
                    <AvatarFallback className="bg-blue-50 text-blue-700 font-semibold">{initial}</AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:inline text-sm font-medium text-slate-800 max-w-[120px] truncate">
                    {user.name || user.user_id}
                  </span>
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs text-slate-500 uppercase tracking-wider">
                  Account
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => navigate("/pair-ring")} data-testid="menu-pair-ring">
                  <Radio className="mr-2 h-4 w-4" /> Pair ring
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/account")} data-testid="menu-account">
                  <User className="mr-2 h-4 w-4" /> Account
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/subscription")} data-testid="menu-subscription">
                  <CreditCard className="mr-2 h-4 w-4" /> Subscription
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/documents")} data-testid="menu-documents">
                  <FileText className="mr-2 h-4 w-4" /> Documents
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/shadows")} data-testid="menu-shadows">
                  <Users className="mr-2 h-4 w-4" /> Shadow contacts
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    await logout();
                    navigate("/");
                  }}
                  data-testid="menu-logout"
                  className="text-red-600 focus:text-red-700"
                >
                  <LogOut className="mr-2 h-4 w-4" /> Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="h-10 rounded-xl text-slate-700"
              onClick={() => navigate("/login")}
              data-testid="header-login-btn"
            >
              Log in
            </Button>
            <Button
              className="h-10 rounded-xl bg-blue-600 hover:bg-blue-700"
              onClick={() => navigate("/activate")}
              data-testid="header-activate-btn"
            >
              Activate Ring
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
