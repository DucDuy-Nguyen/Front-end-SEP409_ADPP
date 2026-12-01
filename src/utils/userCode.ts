/** A public user ID: 5 letters or digits (e.g. "47th5"). */
export const USER_CODE_RE = /^[A-Za-z0-9]{5}$/;

export const isUserCode = (value: string): boolean => USER_CODE_RE.test(value.trim());

/** How a user ID is shown: upper case ("47TH5"); "" when there is none. */
export const formatUserCode = (code?: string | null): string => (code ? code.trim().toUpperCase() : "");

/** How a typed user ID is sent: as the Backend writes it (lower case, "47th5"). */
export const normalizeUserCode = (value: string): string => value.trim().toLowerCase();

/**
 * What the organizer typed in "ID người dùng hoặc email": a 5-character ID → { userCode }, anything with "@" →
 * { email }, else null (keep searching by name).
 */
export const parseUserIdentifier = (value: string): { userCode: string } | { email: string } | null => {
  const text = value.trim();
  if (!text) return null;
  if (text.includes("@")) return { email: text };
  if (isUserCode(text)) return { userCode: normalizeUserCode(text) };
  return null;
};

/** The Backend's answer when no user has the typed ID. */
export const USER_CODE_NOT_FOUND = "Không tìm thấy người dùng có ID này.";
