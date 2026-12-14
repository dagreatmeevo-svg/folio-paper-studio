import { Capacitor, registerPlugin } from '@capacitor/core';
export const native = Capacitor.getPlatform() === 'android';
export const device = registerPlugin<{
  saveFile(args: { name: string; mime: string; data: string }): Promise<void>;
  secure(args: { value: string }): Promise<void>;
  read(): Promise<{ value: string }>;
  lock(args: { enabled: boolean }): Promise<void>;
  status(): Promise<{ enabled: boolean }>;
  unlock(): Promise<void>;
  consume(): Promise<{ text: string }>;
  vibrate(): Promise<void>;
  addListener(name: 'resumeFolio', fn: () => void): Promise<{ remove: () => Promise<void> }>;
}>('FolioDevice');
export function pulse() {
  if (localStorage.getItem('folio_haptics') === 'off') return;
  if (native) void device.vibrate().catch(() => {});
  else navigator.vibrate?.(12);
}
