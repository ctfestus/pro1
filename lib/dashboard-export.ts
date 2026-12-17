// Shared export helpers for the dashboard (content, assignments, datasets).
// Extracted from app/dashboard/page.tsx so individual sections can import them
// once they are split into their own files.

import { supabase } from '@/lib/supabase';

export function downloadJSON(data: any, name: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(name || 'export').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// The dashboard's config leaves out settings that live in their own columns (level, tags, category,
// cover video, ...). Read them from the row so an exported file carries them to the import
// (app/api/content-import), which writes the same keys back.
function exportConfig(form: any) {
  if (form.content_type === 'course') return {
    ...form.config,
    category:          form.category ?? null,
    difficulty:        form.difficulty ?? null,
    tags:              form.tags ?? [],
    tools:             form.tools ?? [],
    coverVideo:        form.cover_video ?? null,
    learnOutcomeIcons: form.learn_outcome_icons ?? {},
    badgeImageUrl:     form.badge_image_url ?? null,
    lessonTiming:      form.lesson_timing ?? null,
    showAnswers:       form.show_answers ?? 'per_question',
    maxAttempts:       form.max_attempts ?? null,
    enableAiTutor:     form.ai_tutor_enabled === true,
  };
  if (form.content_type === 'virtual_experience') return {
    ...form.config,
    tags:              form.tags ?? [],
    coverVideo:        form.cover_video ?? null,
    learnOutcomeIcons: form.learn_outcome_icons ?? {},
    isShortCourse:     form.is_short_course === true,
  };
  return form.config;
}

export function exportContent(form: any) {
  downloadJSON({
    exportVersion: 1,
    type: form.content_type,
    title: form.title,
    exportedAt: new Date().toISOString(),
    config: exportConfig(form),
  }, form.title);
}

export async function exportAssignment(a: any) {
  const { data: resources } = await supabase
    .from('assignment_resources')
    .select('name, url, resource_type')
    .eq('assignment_id', a.id);
  downloadJSON({
    exportVersion: 1,
    type: 'assignment',
    title: a.title,
    exportedAt: new Date().toISOString(),
    data: {
      title: a.title,
      scenario: a.scenario ?? null,
      brief: a.brief ?? null,
      tasks: a.tasks ?? null,
      requirements: a.requirements ?? null,
      submission_instructions: a.submission_instructions ?? null,
      cover_image: a.cover_image ?? null,
      type: a.type ?? null,
      config: a.config ?? null,
    },
    resources: (resources ?? []).map((r: any) => ({ name: r.name, url: r.url, resource_type: r.resource_type })),
  }, a.title);
}

export async function exportAllInSection(forms: any[], contentType: string, label: string) {
  const items = forms
    .filter(f => f.content_type === contentType)
    .map(f => ({
      exportVersion: 1,
      type: f.content_type,
      title: f.title,
      exportedAt: new Date().toISOString(),
      config: exportConfig(f),
    }));
  downloadJSON({ exportVersion: 1, bulkExport: true, exportedAt: new Date().toISOString(), items }, label);
}

export async function exportAllAssignments(assignments: any[], label: string) {
  if (!assignments.length) return;
  const ids = assignments.map(a => a.id);
  const { data: allResources } = await supabase
    .from('assignment_resources')
    .select('assignment_id, name, url, resource_type')
    .in('assignment_id', ids);
  const byId: Record<string, any[]> = {};
  for (const r of (allResources ?? [])) {
    if (!byId[r.assignment_id]) byId[r.assignment_id] = [];
    byId[r.assignment_id].push({ name: r.name, url: r.url, resource_type: r.resource_type });
  }
  const items = assignments.map(a => ({
    exportVersion: 1,
    type: 'assignment',
    title: a.title,
    exportedAt: new Date().toISOString(),
    data: {
      title: a.title,
      scenario: a.scenario ?? null,
      brief: a.brief ?? null,
      tasks: a.tasks ?? null,
      requirements: a.requirements ?? null,
      submission_instructions: a.submission_instructions ?? null,
      cover_image: a.cover_image ?? null,
      type: a.type ?? null,
      config: a.config ?? null,
    },
    resources: byId[a.id] ?? [],
  }));
  downloadJSON({ exportVersion: 1, bulkExport: true, exportedAt: new Date().toISOString(), items }, label);
}

// Status shown in exports. A submission wins; otherwise fall back to in-progress VE work
// so students who started but have not submitted are not reported as Not Started.
function statusLabel(row: any): string {
  if (row.sub?.status) return row.sub.status;
  if (row._status === 'done_unsubmitted') return 'Done, not submitted';
  if (row._status === 'in_progress') return row._pct != null ? `In Progress ${row._pct}%` : 'In Progress';
  return 'Not Started';
}

export function exportCSV(rows: any[], title: string, passMark = 85) {
  const headers = ['Name', 'Email', 'Status', 'Score', 'Result', 'Submitted At'];
  const csvRows = rows.map(row => {
    const sub = row.sub;
    const status = statusLabel(row);
    const score  = sub?.score != null ? sub.score : '';
    const result = sub?.score != null ? (sub.score >= passMark ? 'Passed' : 'Failed') : '';
    const date   = sub?.updated_at ? new Date(sub.updated_at).toLocaleDateString() : '';
    return [row.full_name || '', row.email || '', status, score, result, date]
      .map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });
  const csv  = [headers.join(','), ...csvRows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${title.replace(/\s+/g, '_')}_responses.csv`; a.click();
  URL.revokeObjectURL(url);
}

export function exportGroupCSV(rows: any[], title: string, passMark = 85) {
  const headers = ['Group', 'Leader', 'Members', 'Participants', 'Status', 'Score', 'Result', 'Submitted By', 'Submitted At'];
  const csvRows = rows.map(row => {
    const sub = row.sub;
    const status = statusLabel(row);
    const score  = sub?.score != null ? sub.score : '';
    const result = sub?.score != null ? (sub.score >= passMark ? 'Passed' : 'Failed') : '';
    const date   = sub?.updated_at ? new Date(sub.updated_at).toLocaleDateString() : '';
    return [
      row.name || '',
      row.leader?.full_name || row.leader?.email || '',
      row.members.length,
      sub ? `${row.participants.length}/${row.members.length}` : '',
      status,
      score,
      result,
      sub?.submitted_by_student?.full_name || sub?.student?.full_name || '',
      date,
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });
  const csv  = [headers.join(','), ...csvRows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${title.replace(/\s+/g, '_')}_group_responses.csv`; a.click();
  URL.revokeObjectURL(url);
}

export function reportExportCSV(headers: string[], rows: (string | number | null | undefined)[][], filename: string) {
  const escape = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
