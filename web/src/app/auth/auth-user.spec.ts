import { userFromSupabase } from './auth-user';

const base = {
  id: 'user-1',
  email: 'diego@example.com',
  user_metadata: {
    full_name: 'Diego Daniel Caceres',
    avatar_url: 'https://lh3.googleusercontent.com/a/photo=s96-c',
  },
};

describe('userFromSupabase', () => {
  it('takes the identity, name, email and photo of the account', () => {
    expect(userFromSupabase(base)).toEqual({
      id: 'user-1',
      name: 'Diego Daniel Caceres',
      email: 'diego@example.com',
      picture: 'https://lh3.googleusercontent.com/a/photo=s96-c',
    });
  });

  it('gives nobody when the account has no id or no email', () => {
    expect(userFromSupabase({ ...base, id: '' })).toBeNull();
    expect(userFromSupabase({ ...base, email: undefined })).toBeNull();
    expect(userFromSupabase({ ...base, email: '' })).toBeNull();
  });

  it('falls back from full_name to name and then to the email', () => {
    expect(userFromSupabase({ ...base, user_metadata: { name: 'Diego' } })?.name).toBe('Diego');
    expect(userFromSupabase({ ...base, user_metadata: { full_name: '', name: '' } })?.name).toBe(
      'diego@example.com',
    );
    expect(userFromSupabase({ ...base, user_metadata: undefined })?.name).toBe('diego@example.com');
  });

  it('takes the photo from avatar_url or picture, only when it is https', () => {
    expect(
      userFromSupabase({ ...base, user_metadata: { picture: 'https://x.test/p.png' } })?.picture,
    ).toBe('https://x.test/p.png');
    expect(
      userFromSupabase({ ...base, user_metadata: { avatar_url: 'http://x.test/p.png' } })?.picture,
    ).toBe('');
    expect(userFromSupabase({ ...base, user_metadata: {} })?.picture).toBe('');
  });
});
