import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useSettings } from '@/hooks/useSettings';
import { usePermissions } from '@/hooks/usePermissions';
import { getMenuItemsByRole } from '@/config/moduleRoutes';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  Shield, ChevronDown, ChevronRight, LogOut,
} from 'lucide-react';

// Feature 41 (2 Dec 2026): on a mouse screen (iconMode, from hooks/useIconSidebar) the sidebar is 72 px of icons;
// the mouse resting on it opens today's full sidebar OVER the page, and it shrinks back when the mouse leaves.
// Short delays stop it flashing when the mouse only crosses the edge (decision D); keyboard focus opens it too (H).
// docs/client-features-2026-12/41-bell-and-icon-sidebar-logic.md
const OPEN_DELAY_MS = 150;
const CLOSE_DELAY_MS = 300;

export default function Sidebar({ isOpen, onClose, iconMode = false }) {
  const [location] = useLocation();
  const searchString = useSearch(); // query string e.g. "status=Pending"
  const fullPath = searchString ? `${location}?${searchString}` : location;
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  const { hasModuleAccess, hasFeatureAccess } = usePermissions();
  const [expandedModules, setExpandedModules] = useState({});

  // Feature 41: hover open / close
  const [hoverOpen, setHoverOpen] = useState(false);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  const clearTimers = () => { clearTimeout(openTimer.current); clearTimeout(closeTimer.current); };
  useEffect(() => clearTimers, []);
  useEffect(() => { if (!iconMode) setHoverOpen(false); }, [iconMode]);
  const iconsOnly = iconMode && !hoverOpen;
  const hoverHandlers = iconMode ? {
    onMouseEnter: () => { clearTimers(); openTimer.current = setTimeout(() => setHoverOpen(true), OPEN_DELAY_MS); },
    onMouseLeave: () => { clearTimers(); closeTimer.current = setTimeout(() => setHoverOpen(false), CLOSE_DELAY_MS); },
    onFocus: () => { clearTimers(); setHoverOpen(true); },
    onBlur: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) { clearTimers(); setHoverOpen(false); } },
  } : {};

  const handleLogout = () => {
    logout();
    onClose?.();
  };

  const toggleModule = (moduleKey) => {
    setExpandedModules(prev => ({
      ...prev,
      [moduleKey]: !prev[moduleKey]
    }));
  };

  let roleMenuItems = getMenuItemsByRole(user?.role);

  const normalizedRole = user?.role === 'Super Admin' ? 'Superadmin'
    : user?.role === 'HR-Admin' ? 'Hr Admin'
      : user?.role;

  // Company logo shown at the top of the Sidebar — dynamic per company
  // (whatever the Company Admin uploaded on My Company), falling back to the
  // default Samtek logo when the company hasn't uploaded one. Superadmin
  // always sees the default Samtek logo regardless of company.
  const isSuperAdminRole = normalizedRole === 'Superadmin';
  const { data: sidebarCompanyData } = useQuery({
    queryKey: ['sidebar-my-company', user?.companyId],
    queryFn: () => apiRequest('GET', `/api/super-admin/companies/${user.companyId}`),
    enabled: !isSuperAdminRole && !!user?.companyId,
    staleTime: 1000 * 60 * 10,
  });
  // Feature 28 fix (26 Nov 2026): the Super Admin's logo is Platform Branding's (the only logo on
  // their screens now; the top bar shows just the name). Either way, no logo → the Samtek file.
  const logoPath = isSuperAdminRole ? settings?.company?.logo : sidebarCompanyData?.company?.logoUrl;
  const sidebarLogoSrc = logoPath
    ? (logoPath.startsWith('http') ? logoPath : `${(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace('/api', '')}${logoPath}`)
    : '/logo Semtek.webp';

  // Any "...Employee" role (Sales Employee, Production Employee, etc.) is treated
  // as employee-tier here too — same convention RoleBasedLayout.jsx/ProtectedRoute.jsx
  // already use — so their merged-in HRMS self-service submenus expand correctly.
  // HR-Admin and Manager have real permissions for their submenus, so they don't
  // skip the check: an unticked item leaves the menu (2026-11-11).
  const isHrmsRole = (user?.role || '').toLowerCase().endsWith('employee');
  const isManagerRole = user?.role === 'Manager';

  const shouldBypassSubmoduleCheck = isHrmsRole ||
    normalizedRole === 'Research & Development Head' ||
    normalizedRole === 'Research Development Employee' ||
    normalizedRole === 'Complaint Management Head' ||
    normalizedRole === 'Complaint Management Employee' ||
    normalizedRole === 'QC Head' ||
    normalizedRole === 'QC Employee' ||
    normalizedRole === 'Store Head' ||
    normalizedRole === 'Store Employee' ||
    normalizedRole === 'Company Admin';

  // Heads get the self-service block (2026-11-06). It's the only part of their menu
  // that skips a permission check: their department menu keeps its real one.
  const isHeadSelfService = (item) =>
    (normalizedRole || '').endsWith(' Head') && (item.path || '').startsWith('/hrms/Employee/');
  const skipsSubmoduleCheck = (item) => shouldBypassSubmoduleCheck || isHeadSelfService(item);

  const isHeadRole = normalizedRole?.includes('Head') || normalizedRole === 'Manager' || normalizedRole === 'Superadmin' || normalizedRole === 'Hr Admin' || normalizedRole === 'Company Admin';

  // ==========================================
  // 🔥 UNIVERSAL PRE-FILTER 
  // ==========================================
  roleMenuItems = roleMenuItems.filter(item => {
    if (item.label === 'Task Management' && !isHeadRole) return false;

    // THE FIX: This now applies cleanly to ALL departments. 
    // Heads see "Training Management", Employees see "Training"
    if (item.label === 'Training Management' && !isHeadRole) return false;
    if (item.label === 'Training' && isHeadRole) return false;

    return true;
  });

  // 🔥 THE FIX: Unlock ONLY the Head's menu. 
  // The Employee's "Training" menu must keep its DB check so normal employees don't see it!
  roleMenuItems = roleMenuItems.map(item => {
    if (item.label === 'Training Management') {
      return { ...item, feature: undefined };
    }
    return item;
  });

  // ==========================================
  // ROLE SPECIFIC FILTERING
  // ==========================================
  let filteredMenuItems;

  if (normalizedRole === 'Superadmin') {
    filteredMenuItems = roleMenuItems;
  } else if (normalizedRole === 'Production' || normalizedRole === 'Production Employee' || normalizedRole === 'Production Head') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'production' || item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess(item.module, item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (
    normalizedRole === 'Packing' || normalizedRole === 'Packing Employee' || normalizedRole === 'Packing Head' ||
    normalizedRole === 'Dispatch' || normalizedRole === 'Dispatch Employee' || normalizedRole === 'Dispatch Head'
  ) {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'packing' || item.module === 'dispatches' || item.module === 'dispatch') {
        if (item.feature) {
          return hasFeatureAccess(item.module, item.feature, 'view') || hasFeatureAccess('dispatches', item.feature, 'view');
        }
        return true;
      }
      if (item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess('hrms', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Accounts' || normalizedRole === 'Account Employee' || normalizedRole === 'Accounts Head') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      // 'purchase' (2026-11-16): Purchase is its own module on the Accounts roles.
      if (item.module === 'accounts' || item.module === 'hrms' || item.module === 'purchase') {
        if (item.feature) return hasFeatureAccess(item.module, item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Sales'|| normalizedRole === 'Sales Employee' || normalizedRole === 'Sales Head') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'sales' || item.module === 'customers' || item.module === 'marketing') {
        if (item.feature && item.module === 'sales') return hasFeatureAccess('sales', item.feature, 'view');
        return true;
      }
      if (item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess('hrms', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Hr Admin' || normalizedRole === 'Manager' || normalizedRole === 'Employee' || normalizedRole === 'Company Admin') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess('hrms', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Research & Development Head') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module || isHeadSelfService(item)) return true;
      if (item.module === 'rnd') {
        if (item.feature) return hasFeatureAccess('rnd', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Complaint Management Head') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module || isHeadSelfService(item)) return true;
      if (item.module === 'complaints') {
        if (item.feature) return hasFeatureAccess('complaints', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'QC Head' || normalizedRole === 'QC Employee') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'quality-control' || item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess(item.module, item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Store Head' || normalizedRole === 'Store Employee') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      // Store permissions are saved under 'Store' (Company Admin flow) or
      // 'store' (HR-Admin "Add Employee" flow) depending on how the account was created.
      if (item.module === 'Store' || item.module === 'store') {
        if (item.feature) {
          return hasFeatureAccess('Store', item.feature, 'view') || hasFeatureAccess('store', item.feature, 'view');
        }
        return true;
      }
      if (item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess('hrms', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Marketing Employee') {
    // Marketing Head deliberately stays out of this branch — it's untouched and
    // keeps going through the generic fallback below, which enforces the real
    // hasModuleAccess('marketing') permission check as before.
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'marketing' || item.module === 'hrms') {
        if (item.feature) return hasFeatureAccess(item.module, item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'MIS Admin') {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (!item.module) return true;
      if (item.module === 'mis') {
        if (item.feature) return hasFeatureAccess('mis', item.feature, 'view');
        return true;
      }
      return false;
    });
  } else if (normalizedRole === 'Research Development Employee' || normalizedRole === 'Complaint Management Employee') {
    // These employee-tier roles are provisioned through a separate flow (HR-Admin's
    // "Add Employee" page) whose stored module name doesn't match the RD/Complaint
    // modules above, so fall back to showing their fixed menu unfiltered rather than
    // hiding everything for them.
    filteredMenuItems = roleMenuItems;
  } else {
    filteredMenuItems = roleMenuItems.filter(item => {
      if (isHeadSelfService(item)) return true;
      const hasAccess = hasModuleAccess(item.module);
      if (!hasAccess) return false;
      if (item.feature) return hasFeatureAccess(item.module, item.feature, 'view');
      if (settings?.modules && settings.modules[item.module] === false) return false;
      return true;
    });
  }

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        {...hoverHandlers}
        className={cn(
          "fixed inset-y-0 left-0 z-50 bg-white/95 backdrop-blur-sm border-r border-slate-200 transition-all duration-200 ease-in-out md:translate-x-0 overflow-hidden",
          iconsOnly ? "w-[72px] shadow-sm" : "w-80 sm:w-72",
          !iconsOnly && (iconMode ? "shadow-2xl" : "shadow-xl"),
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo (feature 41: shrinks to fit the 72 px band when only the icons show) */}
          <div className={cn("flex items-center justify-between h-16 border-b border-slate-200 bg-white", iconsOnly ? "px-2" : "px-3")}>
            <div className="flex-1 min-w-0 flex items-center justify-center h-full py-2">
              <img
                src={sidebarLogoSrc}
                alt="Company Logo"
                className="max-h-full max-w-full object-contain"
                onError={(e) => { e.target.onerror = null; e.target.src = '/logo Semtek.webp'; }}
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="md:hidden text-slate-500 hover:bg-slate-100 rounded-full w-8 h-8 flex-shrink-0"
              onClick={onClose}
            >
              ×
            </Button>
          </div>

          {/* Navigation Menu */}
          {/* Feature 41 browser test: no scrollbar inside the 72 px strip (the wheel still scrolls); it shows when open. */}
          <ScrollArea className={cn("flex-1 py-4", iconsOnly ? "px-2 [&_[data-orientation=vertical]]:!hidden" : "px-3 sm:px-4")}>
            <nav className="space-y-2">
              {filteredMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = fullPath === item.path ||
                  (item.module === 'dashboard' && location === '/') ||
                  (item.module === 'dashboard' && location === '/super-admin-dashboard') ||
                  (item.module === 'rnd' && location === '/r&d-dashboard') ||
                  (item.module === 'complaints' && location === '/complaints') ||
                  // Fabrication Master lives at its own route but isn't a sidebar
                  // item anymore — it's opened from Inventory, so Inventory stays
                  // highlighted while viewing it.
                  (item.path === '/r&d/inventory' && location === '/r&d/fabrication-master');
                const hasSubmodules = item.submodules && item.submodules.length > 0;
                const isExpanded = expandedModules[item.path];
                // Feature 41: when only the icons show, a group holding the open page is lit, so you see where you are.
                const groupHoldsActive = hasSubmodules && item.submodules.some(sub => fullPath === sub.path);

                // 🔥 THE FIX: Always allow Training Management to reveal its submodules
                const hasAccessibleSubmodules = hasSubmodules &&
                  (item.label === 'Training Management' || skipsSubmoduleCheck(item) || item.submodules.some(sub => hasFeatureAccess(item.module, sub.feature, 'view')));

                return (
                  <div key={item.path} className="space-y-1">
                    {/* Main Module Button */}
                    <div className="flex items-center">
                      {hasAccessibleSubmodules ? (
                        <Button
                          variant="ghost"
                          aria-label={item.label}
                          title={iconsOnly ? item.label : undefined}
                          className={cn(
                            "w-full h-12 sm:h-12 transition-all duration-200 group relative overflow-hidden",
                            iconsOnly ? "justify-center px-0" : "justify-start px-3 sm:px-4",
                            iconsOnly && groupHoldsActive
                              ? "bg-blue-100 text-blue-700"
                              : "text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-purple-50:from-blue-900/20:to-purple-900/20 hover:text-slate-900:text-slate-100"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleModule(item.path);
                          }}
                        >
                          <Icon className={cn(
                            "w-5 h-5 shrink-0 transition-all duration-200 group-hover:scale-110",
                            !iconsOnly && "mr-2 sm:mr-3"
                          )} />
                          {!iconsOnly && (
                            <>
                              <span className="font-medium text-sm sm:text-base whitespace-nowrap">{item.label}</span>
                              <div className="ml-auto">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </div>
                            </>
                          )}
                        </Button>
                      ) : (
                        <Link href={item.path} className="flex-1">
                          <Button
                            variant={isActive ? "default" : "ghost"}
                            aria-label={item.label}
                            title={iconsOnly ? item.label : undefined}
                            className={cn(
                              "w-full h-12 sm:h-12 transition-all duration-200 group relative overflow-hidden",
                              iconsOnly ? "justify-center px-0" : "justify-start px-3 sm:px-4",
                              isActive
                                ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg hover:shadow-xl transform hover:scale-[1.02]"
                                : "text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-purple-50:from-blue-900/20:to-purple-900/20 hover:text-slate-900:text-slate-100"
                            )}
                            onClick={onClose}
                          >
                            <Icon className={cn(
                              "w-5 h-5 shrink-0 transition-all duration-200",
                              !iconsOnly && "mr-2 sm:mr-3",
                              isActive ? "drop-shadow-sm" : "group-hover:scale-110"
                            )} />
                            {!iconsOnly && <span className="font-medium text-sm sm:text-base whitespace-nowrap">{item.label}</span>}
                            {isActive && (
                              <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-50" />
                            )}
                          </Button>
                        </Link>
                      )}
                    </div>

                    {/* Submodules */}
                    {hasAccessibleSubmodules && isExpanded && !iconsOnly && (
                      <div className="ml-6 sm:ml-8 space-y-1">
                        {item.submodules
                          // 🔥 THE FIX: Bypass DB checks for LMS submodules so they render perfectly for Heads
                          .filter(sub => item.label === 'Training Management' || skipsSubmoduleCheck(item) || hasFeatureAccess(item.module, sub.feature, 'view'))
                          .map((submodule) => {
                            const isSubActive = fullPath === submodule.path;
                            return (
                              <Link key={submodule.path} href={submodule.path}>
                                <Button
                                  variant={isSubActive ? "default" : "ghost"}
                                  size="sm"
                                  className={cn(
                                    "w-full justify-start h-9 sm:h-9 px-2 sm:px-3 transition-all duration-200",
                                    isSubActive
                                      ? "bg-blue-100 text-blue-800"
                                      : "text-slate-600 hover:bg-slate-100:bg-slate-800"
                                  )}
                                  onClick={onClose}
                                >
                                  <span className="text-xs sm:text-sm">{submodule.label}</span>
                                </Button>
                              </Link>
                            );
                          })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Profile - Always available */}
              <Separator className="my-4" />
              <Link href="/profile">
                <Button
                  variant={location === '/profile' ? "default" : "ghost"}
                  aria-label="Profile"
                  title={iconsOnly ? 'Profile' : undefined}
                  className={cn(
                    "w-full h-12 transition-all duration-200 group relative overflow-hidden",
                    iconsOnly ? "justify-center px-0" : "justify-start px-4",
                    location === '/profile'
                      ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg hover:shadow-xl transform hover:scale-[1.02]"
                      : "text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-purple-50:from-blue-900/20:to-purple-900/20 hover:text-slate-900:text-slate-100"
                  )}
                  onClick={onClose}
                >
                  <Shield className={cn(
                    "w-5 h-5 shrink-0 transition-all duration-200",
                    !iconsOnly && "mr-3",
                    location === '/profile' ? "drop-shadow-sm" : "group-hover:scale-110"
                  )} />
                  {!iconsOnly && <span className="font-medium whitespace-nowrap">Profile</span>}
                  {location === '/profile' && (
                    <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-50" />
                  )}
                </Button>
              </Link>
            </nav>
          </ScrollArea>

          {/* Logout */}
          <div className={cn("border-t border-slate-200", iconsOnly ? "p-2" : "p-4")}>
            <Button
              variant="ghost"
              aria-label="Logout"
              title={iconsOnly ? 'Logout' : undefined}
              className={cn(
                "w-full text-slate-700 hover:bg-red-50 hover:text-red-600:bg-red-900/20:text-red-400 transition-colors duration-200",
                iconsOnly ? "justify-center px-0" : "justify-start"
              )}
              onClick={handleLogout}
            >
              <LogOut className={cn("w-5 h-5 shrink-0", !iconsOnly && "mr-3")} />
              {!iconsOnly && <span className="whitespace-nowrap">Logout</span>}
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
