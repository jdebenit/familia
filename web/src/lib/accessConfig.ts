export const ACCESS_STORAGE_KEY = 'familia-access-hash-v1';
export const ACCESS_MEMBER_STORAGE_KEY = 'familia-access-member-v1';
export const ACCESS_EXPECTED_HASH = 'f4376ef96b56f1aa22799863ea751f34';

export interface ActiveFamilyMember {
  id: string;
  name: string;
  slug: string;
}

export function getActiveFamilyMember(): ActiveFamilyMember | null {
  if (typeof window === 'undefined') return null;
  const raw =
    localStorage.getItem(ACCESS_MEMBER_STORAGE_KEY) ||
    sessionStorage.getItem(ACCESS_MEMBER_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ActiveFamilyMember>;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string' && parsed.id) {
      return {
        id: parsed.id,
        name: parsed.name,
        slug: typeof parsed.slug === 'string' ? parsed.slug : '',
      };
    }
  } catch {
    return null;
  }
  return null;
}
