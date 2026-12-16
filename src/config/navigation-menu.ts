import {
  Activity,
  BarChart2,
  Bot,
  Book,
  CalendarClock,
  ClipboardList,
  DollarSign,
  FileBarChart,
  FileCheck,
  FlaskConical,
  HelpCircle,
  Package,
  ScanLine,
  Users
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavSubmenuItem {
  name: string;
  path: string;
  exact?: boolean;
}

export interface NavMenuItem {
  name: string;
  path: string;
  icon: LucideIcon;
  badge?: string;
  exact?: boolean;
}

export interface NavMenuPermissions {
  canAccessLaboratorium?: boolean;
  canAccessRadiologi?: boolean;
  canAccessClinicalPathway?: boolean;
  canViewAuditHistory?: boolean;
}

export const DASHBOARD_ITEM: NavMenuItem = { name: 'Dashboard', path: '/', icon: BarChart2, exact: true };
export const PRESENSI_ITEM: NavMenuItem = { name: 'Presensi', path: '/presensi', icon: FileCheck };
export const PASIEN_ITEM: NavMenuItem = { name: 'Pasien', path: '/pasien', icon: Users };
export const STATISTIK_ITEM: NavMenuItem = { name: 'Statistik', path: '/statistik', icon: Activity };
export const PANDUAN_ITEM: NavMenuItem = { name: 'Panduan', path: '/panduan', icon: HelpCircle };

export const PASIEN_SUBMENU_ITEMS: NavSubmenuItem[] = [
  { name: 'Booking', path: '/pasien/booking' },
  { name: 'IGD', path: '/pasien/igd' },
  { name: 'Rawat Jalan', path: '/pasien/rawat-jalan' }
];

export const RAWAT_INAP_SUBMENU_ITEMS: NavSubmenuItem[] = [
  { name: 'Rawat Utama', path: '/pasien/rawat-inap/utama' },
  { name: 'Rawat Bersama', path: '/pasien/rawat-inap/raber' },
  { name: 'Rawat Konsul', path: '/pasien/rawat-inap/konsul' },
  { name: 'Rawat Gabung', path: '/pasien/rawat-gabung' },
  { name: 'Rawat Jaga', path: '/pasien/rawat-jaga' }
];

export const HEMODIALISA_SUBMENU_ITEMS: NavSubmenuItem[] = [
  { name: 'Hemo Dialisis', path: '/pasien/hemodialisa/hemo-dialisis' },
  { name: 'Peritoneal Dialisis', path: '/pasien/hemodialisa/peritoneal-dialisis' }
];

export const STATISTIK_SUBMENU_ITEMS: NavSubmenuItem[] = [
  { name: 'Statistik Pasien', path: '/statistik', exact: true },
  { name: 'Statistik Rawat Jalan', path: '/statistik/rawat-jalan' },
  { name: 'Statistik Rawat Inap', path: '/statistik/rawat-inap' }
];

export const buildSecondaryMenuItems = (permissions: NavMenuPermissions = {}): NavMenuItem[] => [
  ...(permissions.canAccessLaboratorium
    ? [{ name: 'Laboratorium', path: '/laboratorium', icon: FlaskConical }]
    : []),
  ...(permissions.canAccessRadiologi
    ? [{ name: 'Radiologi', path: '/radiologi', icon: ScanLine }]
    : []),
  { name: 'AI Asisten', path: '/ai-assistant', icon: Bot, badge: 'Beta' },
  ...(permissions.canAccessClinicalPathway
    ? [{ name: 'Clinical Pathway', path: '/clinical-pathway/master', icon: ClipboardList }]
    : []),
  ...(permissions.canViewAuditHistory
    ? [{ name: 'Riwayat Audit', path: '/riwayat-audit', icon: Book }]
    : []),
  { name: 'Data Farmasi', path: '/depo-farmasi', icon: Package },
  { name: 'Booking Operasi', path: '/booking', icon: CalendarClock },
  { name: 'Tarif INA-CBGs', path: '/tarif', icon: DollarSign },
  { name: 'Kode Medis', path: '/icd', icon: FileBarChart }
];
