import { describe, expect, it } from 'vitest';
import { ProfileDraftSchema, ProfileInputSchema, PROFILE_ABOUT_MAX, profileProblems, profileState } from './profile.ts';

// Test values only: no real business, phone number or language.
describe('the business profile (B3, Q95)', () => {
  it('is saved with only its name, and sent with an about too', () => {
    expect(ProfileDraftSchema.parse({ display_name: 'Test Host' })).toEqual({
      display_name: 'Test Host',
      about: '',
      languages: [],
    });
    expect(ProfileDraftSchema.safeParse({ display_name: ' ' }).success).toBe(false);
    expect(ProfileInputSchema.safeParse({ display_name: 'Test Host', about: '' }).success).toBe(false);
    expect(
      ProfileInputSchema.safeParse({ display_name: 'Test Host', about: 'x'.repeat(PROFILE_ABOUT_MAX + 1) }).success,
    ).toBe(false);
  });

  it('keeps phone numbers, links and emails out of its words (Q89)', () => {
    expect(profileProblems({ display_name: 'Test Host', about: 'Test about.' })).toEqual([]);
    expect(profileProblems({ display_name: 'Test Host', about: 'Write to test@example.test' })).toEqual([
      { field: 'about', message: 'contact_in_text' },
    ]);
    expect(profileProblems({ display_name: 'www.example.test', about: 'Test about.' })).toEqual([
      { field: 'display_name', message: 'contact_in_text' },
    ]);
  });

  it('says where it stands, like a listing', () => {
    expect(profileState(null, false, null)).toBe('none');
    expect(profileState('draft', false, null)).toBe('draft');
    expect(profileState('draft', true, 'Test reason.')).toBe('sent_back');
    expect(profileState('in_review', false, null)).toBe('waiting');
    expect(profileState('in_review', true, null)).toBe('change_waiting');
    expect(profileState('published', true, null)).toBe('live');
  });
});
