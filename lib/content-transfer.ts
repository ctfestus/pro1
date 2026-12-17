// Settings kept in their own columns (level, tags, category, ...) that a course or virtual
// experience carries when it moves between workspaces: export file, import, sync push and receive.
// One list here so the four paths cannot drift apart again.

import { normalizeCoverVideo } from '@/lib/course-schema';
import { cleanOutcomeIcons } from '@/lib/lesson-icons';
import { dropUnsentColumns } from '@/lib/unsent-columns';

/** The config keys for a course or VE row's column settings, for an export file or a sync push. */
export function transferSettings(row: any, type: 'course' | 'virtual_experience') {
  if (type === 'course') return {
    category:          row.category ?? null,
    difficulty:        row.difficulty ?? null,
    tags:              row.tags ?? [],
    tools:             row.tools ?? [],
    coverVideo:        row.cover_video ?? null,
    learnOutcomeIcons: row.learn_outcome_icons ?? {},
    badgeImageUrl:     row.badge_image_url ?? null,
    lessonTiming:      row.lesson_timing ?? null,
    showAnswers:       row.show_answers ?? 'per_question',
    maxAttempts:       row.max_attempts ?? null,
    enableAiTutor:     row.ai_tutor_enabled === true,
  };
  return {
    tags:              row.tags ?? [],
    coverVideo:        row.cover_video ?? null,
    learnOutcomeIcons: row.learn_outcome_icons ?? {},
    isShortCourse:     row.is_short_course === true,
  };
}

/**
 * The columns to write from an incoming config. `cfg` is the normalized config; `body` is the raw
 * request or payload, given only for an update: a file or a platform from before these settings
 * existed does not send them, and then the saved values are kept rather than cleared.
 */
export function courseSettingsColumns(cfg: any, body?: unknown) {
  const columns = {
    category:            cfg.category ?? null,
    difficulty:          cfg.difficulty ?? null,
    tags:                cfg.tags ?? [],
    tools:               cfg.tools ?? [],
    cover_video:         normalizeCoverVideo(cfg.coverVideo),
    learn_outcome_icons: cleanOutcomeIcons(cfg.learnOutcomes, cfg.learnOutcomeIcons),
    badge_image_url:     cfg.badgeImageUrl ?? null,
    lesson_timing:       cfg.lessonTiming ?? null,
    show_answers:        cfg.showAnswers ?? 'per_question',
    max_attempts:        cfg.maxAttempts ?? null,
    ai_tutor_enabled:    cfg.enableAiTutor === true,
  };
  return body === undefined ? columns : dropUnsentColumns(columns, body);
}

export function experienceSettingsColumns(cfg: any, body?: unknown) {
  const columns = {
    tags:                Array.isArray(cfg.tags) ? cfg.tags.filter((t: unknown) => typeof t === 'string' && t.trim()) : [],
    cover_video:         normalizeCoverVideo(cfg.coverVideo),
    learn_outcome_icons: cleanOutcomeIcons(cfg.learnOutcomes, cfg.learnOutcomeIcons),
  };
  return body === undefined ? columns : dropUnsentColumns(columns, body);
}
