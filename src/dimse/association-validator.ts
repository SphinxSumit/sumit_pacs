import { CONFIG } from '../config/env';

export function validateCalledAeTitle(calledAe: string | undefined): boolean {
  if (!calledAe) return false;
  return calledAe.trim() === CONFIG.PACS_AET;
}