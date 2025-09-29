import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useUser } from "@/hooks/use-user";
import { useSystemSettings } from "@/hooks/use-system-settings";
import { useCompany } from "@/hooks/use-company";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Award,
  Video,
  Building2,
  LogOut,
  Menu,
  X,
  BookOpen,
  Settings,
  Users,
  Loader2,
  CalendarDays,
  Shield,
  HelpCircle,
  GraduationCap,
  PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

type UserRole = "master_admin" | "company_admin" | "company_view_only" | "employee";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  role?: UserRole | UserRole[];
  id?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
    role: ["master_admin", "company_admin", "company_view_only"],
  },
  {
    href: "/companies",
    label: "Companies",
    icon: Building2,
    role: "master_admin",
    id: "companies",
  },
  {
    href: "/employees",
    label: "Employees",
    icon: Users,
    role: ["master_admin", "company_admin", "company_view_only"],
  },
  {
    href: "/certificates",
    label: "Certificates",
    icon: Award,
    id: "certificates",
  },
  {
    href: "/training-sessions",
    label: "Training Sessions",
    icon: CalendarDays,
    role: ["master_admin", "company_admin", "company_view_only"],
    id: "training-sessions",
  },

  {
    href: "/certification-offerings",
    label: "Certification Offerings",
    icon: BookOpen,
    role: ["master_admin", "company_admin", "company_view_only"],
    id: "certification-offerings",
  },
  {
    href: "/activity-logs",
    label: "Activity Logs",
    icon: Shield,
    role: ["master_admin", "company_admin"],
    id: "activity-logs",
  },
  {
    href: "/lms/admin-courses",
    label: "LMS Admin",
    icon: GraduationCap,
    role: ["master_admin", "company_admin"],
    id: "lms-admin",
  },
  {
    href: "/lms/my-courses",
    label: "My Courses",
    icon: PlayCircle,
    id: "my-courses",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    role: ["master_admin", "company_admin", "employee"],
  },
];

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [location] = useLocation();
  const { user, logout } = useUser();
  const { company } = useCompany();
  const { settings, isLoading: isSettingsLoading } = useSystemSettings();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (!user || !isMounted) {
    return null;
  }

  if (isSettingsLoading || !settings) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Safely handle hidden_pages which could be a string, array, or not exist
  const hiddenPages = (() => {
    try {
      // If it's already an array, use it
      if (Array.isArray(settings.hidden_pages)) {
        return settings.hidden_pages;
      }
      // If it's a string, try to parse it as JSON
      if (typeof settings.hidden_pages === 'string') {
        // Handle comma-separated format (e.g., "videos,certificates")
        if (settings.hidden_pages.includes(',') && !settings.hidden_pages.includes('[')) {
          return settings.hidden_pages.split(',').map(item => item.trim());
        }
        // Handle JSON format
        try {
          return JSON.parse(settings.hidden_pages);
        } catch (e) {
          console.error('Failed to parse hidden_pages as JSON:', e);
          // If it's a single value without commas, wrap it in an array
          if (!settings.hidden_pages.includes(',')) {
            return [settings.hidden_pages];
          }
          return [];
        }
      }
      // Default to empty array
      return [];
    } catch (e) {
      console.error('Error processing hidden_pages:', e);
      return [];
    }
  })();

  const navItems = NAV_ITEMS.filter((item) => {
    // Check if page is hidden via settings for all users
    if (item.id && hiddenPages && hiddenPages.includes(item.id)) {
      return false;
    }
    
    // Check role restrictions
    if (user?.role === "master_admin") {
      // Still respect role restrictions for master_admin
      if (item.role) {
        if (Array.isArray(item.role)) {
          if (!item.role.includes(user.role as UserRole)) {
            return false;
          }
        } else if (item.role !== user.role) {
          return false;
        }
      }
      return true;
    }

    // Check role restrictions
    if (item.role && user) {
      if (Array.isArray(item.role)) {
        if (!item.role.includes(user.role as UserRole)) {
          return false;
        }
      } else if (item.role !== user.role) {
        return false;
      }
    }

    return true;
  });

  const NavContent = (
    <div className="flex flex-col h-full">
      <div className="flex-1">
        <div className="space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <Button
                  variant={isActive ? "default" : "ghost"}
                  className={cn(
                    "w-full justify-start",
                    isActive && "bg-primary text-primary-foreground"
                  )}
                >
                  <item.icon className="h-5 w-5 mr-3" />
                  {item.label}
                </Button>
              </Link>
            );
          })}
        </div>
      </div>
      <div className="border-t pt-4">
        <div className="px-3 py-2 space-y-2">
          <Button
            variant="ghost"
            className="w-full justify-start text-muted-foreground hover:text-foreground"
            onClick={() => window.open('/api/user-manual', '_blank')}
          >
            <HelpCircle className="h-5 w-5 mr-3" />
            User Manual
          </Button>
          
          <div className="text-sm font-medium text-muted-foreground mt-3 mb-2">
            Signed in as {user?.firstName && user?.lastName ? `${user.firstName} ${user.lastName}` : user?.employeeNumber}
          </div>
          
          <Button
            variant="destructive"
            className="w-full justify-start"
            onClick={handleLogout}
          >
            <LogOut className="h-5 w-5 mr-3" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );

  // Determine logo and header color based on user role
  const logoUrl = user?.role === 'master_admin'
    ? '/uploads/logo-1738428211214-606705541.png'  // Anytime Safety Services logo
    : company?.logoUrl;

  const headerColor = user?.role === 'master_admin'
    ? '#ffffff'  // Default white background for master admin
    : company?.headerColor || '#ffffff';

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header
        className="w-full border-b h-[150px] flex items-center justify-center"
        style={{ backgroundColor: headerColor }}
      >
        <div className="h-full p-4 flex items-center justify-center">
          {logoUrl && !logoError ? (
            <img
              src={logoUrl}
              alt={user?.role === 'master_admin' ? 'Anytime Safety Services' : `${company?.name || 'Company'} logo`}
              className="h-[100px] w-auto object-contain" 
              onError={(e) => {
                console.error('Failed to load logo:', logoUrl);
                setLogoError(true);
              }}
            />
          ) : (
            <div className="h-24 w-24 flex items-center justify-center bg-muted rounded-lg">
              <Building2 className="h-12 w-12 text-muted-foreground" />
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-64 border-r bg-card">
          <div className="p-6">
            {NavContent}
          </div>
        </aside>

        {/* Mobile menu button */}
        <div className="md:hidden fixed top-4 left-4 z-50">
          <Button
            variant="outline"
            size="icon"
            onClick={() => isMounted && setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            {isMobileMenuOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <Menu className="h-6 w-6" />
            )}
          </Button>
        </div>

        {/* Mobile menu */}
        {isMobileMenuOpen && (
          <aside className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setIsMobileMenuOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-64 bg-background p-6">
              {NavContent}
            </div>
          </aside>
        )}

        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}