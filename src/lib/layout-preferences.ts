export type LayoutMode = 'sidebar' | 'topbar';

export const LAYOUT_PREFERENCES_STORAGE_KEY = 'doctor-layout-mode';
export const LAYOUT_PREFERENCES_CHANGED_EVENT = 'doctor-layout-mode-changed';

export const DEFAULT_LAYOUT_MODE: LayoutMode = 'sidebar';

export const loadLayoutMode = (): LayoutMode => {
  if (typeof window === 'undefined') {
    return DEFAULT_LAYOUT_MODE;
  }

  const rawValue = window.localStorage.getItem(LAYOUT_PREFERENCES_STORAGE_KEY);
  return rawValue === 'topbar' ? 'topbar' : DEFAULT_LAYOUT_MODE;
};

export const saveLayoutMode = (mode: LayoutMode) => {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedMode: LayoutMode = mode === 'topbar' ? 'topbar' : 'sidebar';
  window.localStorage.setItem(LAYOUT_PREFERENCES_STORAGE_KEY, normalizedMode);
  window.dispatchEvent(new CustomEvent(LAYOUT_PREFERENCES_CHANGED_EVENT, {
    detail: normalizedMode
  }));
};
