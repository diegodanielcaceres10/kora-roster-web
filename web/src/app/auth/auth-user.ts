export interface AuthUser {
  id: string;
  name: string;
  email: string;
  picture: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

// The account Supabase knows, as the app sees it. Name and photo come from what Google sent.
export function userFromSupabase(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): AuthUser | null {
  if (!user.id || !user.email) return null;
  const meta = user.user_metadata ?? {};
  const picture = [text(meta['avatar_url']), text(meta['picture'])].find((url) =>
    url.startsWith('https://'),
  );
  return {
    id: user.id,
    name: text(meta['full_name']) || text(meta['name']) || user.email,
    email: user.email,
    picture: picture ?? '',
  };
}
