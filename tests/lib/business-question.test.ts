// When an SQL exercise's business question counts as present and still waiting for a reply. The
// course player uses this to keep the slide incomplete (so the sidebar cannot unlock past it) and to
// resume on the slide until the learner replies.
import { describe, expect, it } from 'vitest';
import { awaitsBusinessReply, businessReplyKey, hasBusinessQuestion } from '@/lib/business-question';

const slide = { id: 'q1', type: 'sql_exercise', businessQuestion: { from: 'A Manager', message: '<p>Which one first?</p>' } };

describe('business question rules', () => {
  it('counts a request only when its message has text', () => {
    expect(hasBusinessQuestion(slide)).toBe(true);
    expect(hasBusinessQuestion({ ...slide, businessQuestion: { from: '', message: '<p></p>' } })).toBe(false);
    expect(hasBusinessQuestion({ id: 'q1', type: 'sql_exercise' })).toBe(false);
    expect(hasBusinessQuestion({ ...slide, type: 'written_response' })).toBe(false);
  });

  it('waits for a reply until one is saved under the slide key', () => {
    expect(awaitsBusinessReply(slide, {})).toBe(true);
    expect(awaitsBusinessReply(slide, { q1: '{"passed":true}' })).toBe(true);
    expect(awaitsBusinessReply(slide, { [businessReplyKey('q1')]: '{"count":1}' })).toBe(false);
  });

  it('never waits on a slide without a request', () => {
    expect(awaitsBusinessReply({ id: 'q2', type: 'sql_exercise' }, {})).toBe(false);
  });
});
