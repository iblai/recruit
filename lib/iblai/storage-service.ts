/** The SDK's data layer keeps the session in localStorage, through this. */
export const storageService = {
  getItem: async <T>(key: string) => localStorage.getItem(key) as T | null,
  setItem: async <T>(key: string, item: T) => localStorage.setItem(key, String(item)),
  removeItem: async (key: string) => localStorage.removeItem(key),
};
