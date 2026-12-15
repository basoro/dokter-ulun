import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Menu as MenuIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { dispatchCloseAllMedicalRecordTabs } from '@/lib/medical-record-tabs';
import {
  DASHBOARD_ITEM,
  HEMODIALISA_SUBMENU_ITEMS,
  PANDUAN_ITEM,
  PASIEN_ITEM,
  PASIEN_SUBMENU_ITEMS,
  PRESENSI_ITEM,
  RAWAT_INAP_SUBMENU_ITEMS,
  STATISTIK_ITEM,
  STATISTIK_SUBMENU_ITEMS,
  buildSecondaryMenuItems,
  type NavSubmenuItem
} from '@/config/navigation-menu';

interface TopbarNavProps {
  canViewAuditHistory?: boolean;
  canAccessLaboratorium?: boolean;
  canAccessRadiologi?: boolean;
  canAccessClinicalPathway?: boolean;
}

const TopbarNav: React.FC<TopbarNavProps> = ({
  canViewAuditHistory = false,
  canAccessLaboratorium = false,
  canAccessRadiologi = false,
  canAccessClinicalPathway = false
}) => {
  const location = useLocation();
  const pathname = location.pathname;

  const secondaryMenuItems = buildSecondaryMenuItems({
    canAccessLaboratorium,
    canAccessRadiologi,
    canAccessClinicalPathway,
    canViewAuditHistory
  });

  const navItemClass = (active: boolean) => cn(
    'inline-flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/15 hover:text-white',
    active && 'bg-white/20 text-white'
  );

  const isSecondaryMenuActive = secondaryMenuItems.some((item) => pathname.startsWith(item.path));

  const handleNavigate = () => {
    dispatchCloseAllMedicalRecordTabs();
  };

  const renderSubmenuLink = (item: NavSubmenuItem) => (
    <DropdownMenuItem key={item.path} asChild>
      <Link to={item.path} onClick={handleNavigate} className="cursor-pointer">
        {item.name}
      </Link>
    </DropdownMenuItem>
  );

  return (
    <nav className="flex items-center gap-1">
      <Link to={DASHBOARD_ITEM.path} className={navItemClass(pathname === '/')}>
        <DASHBOARD_ITEM.icon className="h-4 w-4" />
        {DASHBOARD_ITEM.name}
      </Link>

      <Link to={PRESENSI_ITEM.path} className={navItemClass(pathname.startsWith(PRESENSI_ITEM.path))}>
        <PRESENSI_ITEM.icon className="h-4 w-4" />
        {PRESENSI_ITEM.name}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={navItemClass(pathname.startsWith(PASIEN_ITEM.path))}>
            <PASIEN_ITEM.icon className="h-4 w-4" />
            {PASIEN_ITEM.name}
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {PASIEN_SUBMENU_ITEMS.map(renderSubmenuLink)}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Rawat Inap</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {RAWAT_INAP_SUBMENU_ITEMS.map(renderSubmenuLink)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Hemodialisa</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {HEMODIALISA_SUBMENU_ITEMS.map(renderSubmenuLink)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={navItemClass(pathname.startsWith(STATISTIK_ITEM.path))}>
            <STATISTIK_ITEM.icon className="h-4 w-4" />
            {STATISTIK_ITEM.name}
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {STATISTIK_SUBMENU_ITEMS.map(renderSubmenuLink)}
        </DropdownMenuContent>
      </DropdownMenu>

      <Link to={PANDUAN_ITEM.path} className={navItemClass(pathname.startsWith(PANDUAN_ITEM.path))}>
        <PANDUAN_ITEM.icon className="h-4 w-4" />
        {PANDUAN_ITEM.name}
      </Link>

      {secondaryMenuItems.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={navItemClass(isSecondaryMenuActive)}>
              <MenuIcon className="h-4 w-4" />
              Lainnya
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {secondaryMenuItems.map((item) => (
              <DropdownMenuItem key={item.path} asChild>
                <Link to={item.path} onClick={handleNavigate} className="flex cursor-pointer items-center gap-2">
                  <item.icon className="h-4 w-4 text-muted-foreground" />
                  <span>{item.name}</span>
                  {item.badge ? (
                    <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
  );
};

export default TopbarNav;
