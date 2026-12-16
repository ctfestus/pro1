// PUT /api/forms builds a full row from the request. A caller that leaves a setting out (an API
// or MCP client that does not know about it) must not blank the saved value, so the columns whose
// setting was not sent are dropped from the update. An explicit null or empty value still clears.

type Keys = Record<string, string[]>;

/** Column -> the top-level request keys it can come from. */
const BODY_KEYS: Keys = {
  title: ['title'],
  description: ['description'],
  deadline_days: ['deadline_days'],
};

/** Column -> the config keys it can come from, with the legacy names normalizeFormConfig accepts. */
const POINTS_KEYS = ['pointsSystem', 'points_system', 'pointsEnabled', 'points_enabled', 'pointsBase', 'points_base'];
const CONFIG_KEYS: Keys = {
  deadline_days: ['deadline_days'],
  cover_image: ['coverImage'],
  theme: ['theme'],
  mode: ['mode'],
  font: ['font'],
  custom_accent: ['customAccent'],
  badge_image_url: ['badgeImageUrl'],
  cover_video: ['coverVideo'],
  questions: ['questions'],
  fields: ['fields'],
  passmark: ['passmark'],
  course_timer: ['courseTimer', 'timer', 'course_timer'],
  learn_outcomes: ['learnOutcomes'],
  learn_outcome_icons: ['learnOutcomeIcons'],
  points_enabled: POINTS_KEYS,
  points_base: POINTS_KEYS,
  points_system: POINTS_KEYS,
  post_submission: ['postSubmission'],
  category: ['category'],
  partner_id: ['partnerId'],
  lesson_timing: ['lessonTiming'],
  show_answers: ['showAnswers'],
  max_attempts: ['maxAttempts'],
  ai_tutor_enabled: ['enableAiTutor'],
  difficulty: ['difficulty'],
  tags: ['tags'],
  tools: ['tools'],
};

/** Column -> the config.eventDetails keys it can come from. */
const EVENT_KEYS: Keys = {
  event_date: ['date'],
  event_time: ['time'],
  timezone: ['timezone'],
  location: ['location'],
  event_type: ['eventType'],
  capacity: ['capacity'],
  meeting_link: ['meetingLink'],
  is_private: ['isPrivate'],
  public_registration: ['publicRegistration'],
  speakers: ['speakers'],
  recurrence: ['recurrence'],
  recurrence_end_date: ['recurrenceEndDate'],
  recurrence_days: ['recurrenceDays'],
};

/** The update without the columns whose setting is missing from the raw request body. */
export function dropUnsentColumns(update: Record<string, unknown>, body: any): Record<string, unknown> {
  const sources: [Keys, any][] = [
    [BODY_KEYS, body],
    [CONFIG_KEYS, body?.config],
    [EVENT_KEYS, body?.config?.eventDetails],
  ];
  return Object.fromEntries(Object.entries(update).filter(([column]) => {
    const known = sources.filter(([keys]) => keys[column]);
    return !known.length || known.some(([keys, sent]) => keys[column].some(key => sent?.[key] !== undefined));
  }));
}
