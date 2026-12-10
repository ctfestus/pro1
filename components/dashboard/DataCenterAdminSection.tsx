'use client';

// Extracted verbatim from app/dashboard/page.tsx -- no behavior or styling changes.

import { useState, useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, Check, Copy, Database, Download, Eye, Plus, Upload, X, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { uploadToStorage } from '@/lib/uploadToStorage';
import { safeEmbedUrl } from '@/lib/safe-embed-url';
import { downloadJSON } from '@/lib/dashboard-export';
import {
  ArrowDown, ArrowLeft as PhArrowLeft, ArrowRight, ArrowUp, ArrowsOut, Browser, ChartBar, Check as PhCheck, CircleNotch, Clock, Copy as PhCopy,
  Database as PhDatabase, DotsSixVertical, Eye as PhEye, FileZip, ImageSquare, Info, LinkSimple, Plus as PhPlus, SidebarSimple, Sparkle, Trash,
  UploadSimple, X as PhX, XCircle as PhXCircle,
  DownloadSimple, PencilSimple,
} from '@phosphor-icons/react';
import { PexelsImagePicker } from '@/components/PexelsImagePicker';
import { RichTextEditor } from '@/components/RichTextEditor';
import { LIGHT_C, DARK_C, type ThemeColors } from '@/lib/theme';
import { MenuSelect } from '@/components/MenuSelect';
import { ConfirmModal } from '@/components/dashboard/cohorts/CohortModals';
import { SearchBox } from '@/components/dashboard/cohorts/StudentsTab';
import { CARD_GRID, ContentCard, Kpis, PageHeader, StatusChips, matchesFilters, type Status } from '@/components/dashboard/content/kit';
import { BUTTON, FIELD, Modal, inputStyle as fieldStyle } from '@/components/dashboard/subscriptions/Modal';
import { Switch } from '@/components/dashboard/subscriptions/PlanForm';
import { Card, DISPLAY_FONT, Pill, btnClass, btnStyle, palette, plural } from '@/components/dashboard/subscriptions/ui';

function WhatsAppIcon({ size = 24, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

type DatasetFile = { name: string; url: string };
type DatasetQuestionType = 'sql' | 'analytics';
type AnalystTask = { id?: string; prompt: string; description?: string; type?: DatasetQuestionType };
type AnalystSection = { id?: string; title: string; brief?: string; videoUrl?: string; difficulty?: string; duration?: string; tasks: AnalystTask[] };

type DatasetRow = {
  id: string; title: string; description: string | null; cover_image_url: string | null;
  cover_image_alt: string | null; tags: string[]; category: string | null;
  sample_questions: string[]; sample_question_types?: DatasetQuestionType[] | null; analyst_sections?: AnalystSection[] | null; file_url: string | null; file_name: string | null;
  files: DatasetFile[];
  row_count: number | null; source: string | null; source_url: string | null;
  scenario: string | null; disclaimer: string | null;
  table_type: 'single' | 'multiple' | null;
  sql_workbench_enabled: boolean;
  is_published: boolean; created_at: string;
};

const BLANK_DATASET: Omit<DatasetRow, 'id' | 'created_at'> = {
  title: '', description: '', cover_image_url: null, cover_image_alt: null,
  tags: [], category: '', sample_questions: [], sample_question_types: [], analyst_sections: [], file_url: '', file_name: '',
  files: [],
  row_count: null, source: null, source_url: null, scenario: null, disclaimer: null, table_type: null, sql_workbench_enabled: true, is_published: false,
};

export function DataCenterAdminSection({ C }: { C: typeof LIGHT_C }) {
  const [datasets, setDatasets]   = useState<DatasetRow[]>([]);
  const [loading, setLoading]     = useState(true);
  const [view, setView]           = useState<'list' | 'editor'>('list');
  const [editing, setEditing]     = useState<DatasetRow | null>(null);
  const [form, setForm]           = useState({ ...BLANK_DATASET });
  // The editor: three steps, the open phase and question, the outline, and the optional detail boxes.
  const [editorStep, setEditorStep] = useState<'data' | 'details' | 'questions'>('data');
  const [openPhase, setOpenPhase] = useState(0);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [outlineClosed, setOutlineClosed] = useState(false);
  const [extras, setExtras] = useState({ tags: false, source: false, note: false });
  const [newCategory, setNewCategory] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  // Saving is automatic: a pause after the last change saves it.
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const lastSavedRef = useRef('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const editingRef = useRef<DatasetRow | null>(null);
  const formRef = useRef(form);
  const [saving, setSaving]       = useState(false);
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [error, setError]         = useState('');
  const [tagInput, setTagInput]   = useState('');
  const [fileMode, setFileMode]         = useState<'link' | 'upload'>('link');
  const [fileUploading, setFileUploading] = useState(false);
  const dataFileRef               = useRef<HTMLInputElement>(null);
  // Drag-and-drop reordering for analysis phases and their tasks.
  const [dragState, setDragState] = useState<{ kind: 'section' | 'task'; sectionId: string; id: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  // Community WhatsApp link (stored in platform_settings, shown as a banner on the Data Playground).
  const [waOpen, setWaOpen]     = useState(false);
  const [waLink, setWaLink]     = useState('');
  const [waLoading, setWaLoading] = useState(false);
  const [waSaving, setWaSaving] = useState(false);
  const [waMsg, setWaMsg]       = useState<{ ok: boolean; text: string } | null>(null);
  // The list: filters, the dataset asked to be deleted, and the list's own blue for selection controls.
  const [search, setSearch]     = useState('');
  const [status, setStatus]     = useState<Status>('all');
  const [confirmDelete, setConfirmDelete] = useState<DatasetRow | null>(null);
  const LC = useMemo(() => ({ ...C, cta: DARK_C.cta }), [C]);

  async function getToken() {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? '';
  }

  async function openWhatsApp() {
    setWaMsg(null);
    setWaOpen(true);
    setWaLoading(true);
    try {
      const res = await fetch('/api/platform-settings');
      if (res.ok) {
        const { data } = await res.json();
        setWaLink(data?.whatsapp_community_url ?? '');
      }
    } catch {}
    setWaLoading(false);
  }

  async function saveWhatsApp() {
    setWaSaving(true);
    setWaMsg(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/platform-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ whatsappCommunityUrl: waLink }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Save failed');
      setWaMsg({ ok: true, text: 'Saved. The banner updates on the Data Playground within 60 seconds.' });
      setTimeout(() => setWaOpen(false), 1400);
    } catch (e: any) {
      setWaMsg({ ok: false, text: e.message });
    } finally {
      setWaSaving(false);
    }
  }

  async function load() {
    setLoading(true);
    const token = await getToken();
    const res = await fetch('/api/data-center', { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json();
    setDatasets(json.datasets ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    openEditor({ ...BLANK_DATASET }, null, 'data');
  }

  function openEdit(d: DatasetRow) {
    const files = normalizeDatasetFiles(d);
    openEditor({
      title: d.title, description: d.description ?? '', cover_image_url: d.cover_image_url,
      cover_image_alt: d.cover_image_alt, tags: d.tags, category: d.category ?? '',
      sample_questions: d.sample_questions, sample_question_types: normalizeQuestionTypes(d.sample_questions, d.sample_question_types), file_url: d.file_url ?? '',
      analyst_sections: normalizeAnalystSections(d.analyst_sections, d.sample_questions, d.sample_question_types),
      file_name: d.file_name ?? '', row_count: d.row_count,
      files,
      source: d.source ?? '', source_url: d.source_url ?? '', scenario: d.scenario ?? '', disclaimer: d.disclaimer ?? '',
      table_type: d.table_type ?? null,
      sql_workbench_enabled: d.sql_workbench_enabled ?? true,
      is_published: d.is_published,
    }, d, 'questions');
  }

  function openEditor(next: typeof BLANK_DATASET, row: DatasetRow | null, step: 'data' | 'details' | 'questions') {
    setEditing(row);
    editingRef.current = row;
    setForm(next);
    formRef.current = next;
    lastSavedRef.current = JSON.stringify(datasetBody(next));
    setSaveState('idle');
    setTagInput('');
    setError('');
    setEditorStep(step);
    setOpenPhase(0);
    setOpenTask(null);
    setNewCategory(false);
    setShowMedia(false);
    // The file row or the drop zone first; the link fields open from Paste a link / Edit the link.
    setFileMode('upload');
    setExtras({ tags: (next.tags ?? []).length > 0, source: !!(next.source || next.source_url), note: !!next.disclaimer });
    setView('editor');
  }

  /** What is sent to the API for a form, publish state as it stands unless given. */
  function datasetBody(f: typeof BLANK_DATASET, publish?: boolean) {
    const files = normalizeDatasetFiles(f);
    const primary = files.find(file => file.url === f.file_url) ?? files[0];
    const analyst_sections = compactAnalystSections(normalizeAnalystSections(f.analyst_sections, f.sample_questions, f.sample_question_types));
    const flattenedQuestions = flattenAnalystQuestions(analyst_sections);
    return {
      ...f,
      is_published: publish === undefined ? f.is_published : publish,
      analyst_sections,
      sample_questions: flattenedQuestions.sample_questions,
      sample_question_types: flattenedQuestions.sample_question_types,
      files,
      file_url: primary?.url ?? '',
      file_name: primary?.name ?? '',
    };
  }

  // Save a pause after the last change. One save at a time; a change made during a save is
  // saved right after it, so a new dataset is created once and then updated.
  async function autosave() {
    const f = formRef.current;
    if (!f.title.trim()) return;
    const snapshot = JSON.stringify(datasetBody(f));
    if (snapshot === lastSavedRef.current) return;
    if (savingRef.current) { saveTimer.current = setTimeout(autosave, 600); return; }
    savingRef.current = true;
    setSaveState('saving');
    try {
      const token = await getToken();
      const row = editingRef.current;
      const res = await fetch('/api/data-center', {
        method: row ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...JSON.parse(snapshot), ...(row ? { id: row.id } : {}) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Save failed');
      lastSavedRef.current = snapshot;
      if (!row && json.dataset) { editingRef.current = json.dataset; setEditing(json.dataset); }
      setSaveState('saved');
    } catch (e: any) {
      setSaveState('error');
      setError(e?.message || 'Could not save. Check your connection; your changes are still here.');
    } finally {
      savingRef.current = false;
    }
  }

  useEffect(() => {
    formRef.current = form;
    if (view !== 'editor') return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(autosave, 1200);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
    // autosave reads the latest form from formRef; re-running on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, view]);

  /** Back to the list, saving anything not yet saved first. */
  async function leaveEditor() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    while (savingRef.current) await new Promise(r => setTimeout(r, 150));
    await autosave();
    await load();
    setView('list');
  }


  function normalizeQuestionTypes(questions: string[] = [], types?: (DatasetQuestionType | string)[] | null): DatasetQuestionType[] {
    return questions.map((_, i) => types?.[i] === 'sql' ? 'sql' : 'analytics');
  }

  function newAnalystId(prefix: string) {
    return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function normalizeAnalystSections(sections?: AnalystSection[] | null, questions: string[] = [], types?: (DatasetQuestionType | string)[] | null): AnalystSection[] {
    const cleaned = (Array.isArray(sections) ? sections : [])
      .map((section, sectionIndex) => {
        const tasks = (Array.isArray(section.tasks) ? section.tasks : [])
          .map((task, taskIndex) => ({
            id: task.id || `task-${sectionIndex + 1}-${taskIndex + 1}`,
            // Do NOT trim here: this runs on every keystroke while editing, and trimming
            // would strip spaces as you type. Final trimming happens in compactAnalystSections (on save).
            prompt: String(task.prompt ?? ''),
            description: String(task.description ?? ''),
            type: task.type === 'sql' ? 'sql' as const : 'analytics' as const,
          }));
        return {
          id: section.id || `section-${sectionIndex + 1}`,
          title: String(section.title ?? '') || `Analysis Phase ${sectionIndex + 1}`,
          brief: String(section.brief ?? ''),
          videoUrl: String(section.videoUrl ?? ''),
          difficulty: String(section.difficulty ?? ''),
          duration: String(section.duration ?? ''),
          tasks,
        };
      });

    if (cleaned.length > 0) return cleaned;

    const qTypes = normalizeQuestionTypes(questions, types);
    const sqlTasks = questions
      .map((prompt, i) => ({ prompt: prompt.trim(), type: qTypes[i], id: `legacy-task-${i + 1}` }))
      .filter(task => task.prompt && task.type === 'sql');
    const analyticsTasks = questions
      .map((prompt, i) => ({ prompt: prompt.trim(), type: qTypes[i], id: `legacy-task-${i + 1}` }))
      .filter(task => task.prompt && task.type === 'analytics');

    return [
      sqlTasks.length ? { id: 'legacy-sql-practice', title: 'SQL Practice', brief: 'Tasks students should answer directly in the SQL Workbench.', tasks: sqlTasks } : null,
      analyticsTasks.length ? { id: 'legacy-analytics', title: 'Analytics Questions', brief: 'Broader analysis and business interpretation tasks.', tasks: analyticsTasks } : null,
    ].filter(Boolean) as AnalystSection[];
  }

  function flattenAnalystQuestions(sections: AnalystSection[]) {
    const tasks = sections.flatMap(section => section.tasks).filter(task => task.prompt.trim());
    return {
      sample_questions: tasks.map(task => task.prompt),
      sample_question_types: tasks.map(task => task.type === 'sql' ? 'sql' as const : 'analytics' as const),
    };
  }

  function compactAnalystSections(sections: AnalystSection[]) {
    return sections
      .map(section => ({
        ...section,
        title: section.title.trim(),
        brief: section.brief?.trim() ?? '',
        videoUrl: section.videoUrl?.trim() ?? '',
        difficulty: section.difficulty?.trim() ?? '',
        duration: section.duration?.trim() ?? '',
        tasks: section.tasks
          .map(task => ({ ...task, prompt: task.prompt.trim(), description: task.description?.trim() ?? '', type: task.type === 'sql' ? 'sql' as const : 'analytics' as const }))
          .filter(task => task.prompt),
      }))
      .filter(section => section.title || section.tasks.length > 0);
  }

  function normalizeDatasetFiles(d: { file_url?: string | null; file_name?: string | null; files?: DatasetFile[] | null }) {
    const seen = new Set<string>();
    const files: DatasetFile[] = [];
    const add = (name: string | null | undefined, url: string | null | undefined) => {
      const cleanUrl = url?.trim();
      if (!cleanUrl || seen.has(cleanUrl)) return;
      seen.add(cleanUrl);
      files.push({ name: name?.trim() || cleanUrl.split('/').pop() || 'Dataset file', url: cleanUrl });
    };
    add(d.file_name, d.file_url);
    (d.files ?? []).forEach(file => add(file.name, file.url));
    return files;
  }

  function setPrimaryFile(file: DatasetFile | null) {
    setForm(f => ({ ...f, file_url: file?.url ?? '', file_name: file?.name ?? '' }));
  }

  function unlinkDatasetFile(url: string) {
    setForm(f => {
      const files = normalizeDatasetFiles(f).filter(file => file.url !== url);
      const currentPrimaryRemoved = f.file_url === url;
      const nextPrimary = currentPrimaryRemoved ? files[0] : files.find(file => file.url === f.file_url) ?? files[0];
      return {
        ...f,
        files,
        file_url: nextPrimary?.url ?? '',
        file_name: nextPrimary?.name ?? '',
      };
    });
  }

  async function removeDatasetFile(url: string) {
    setError('');
    try {
      const token = await getToken();
      const res = await fetch('/api/data-center/github-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ url }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? 'Could not delete file from storage.');
        return;
      }
      unlinkDatasetFile(url);
    } catch {
      setError('Could not delete file from storage.');
    }
  }

  /** AI from the data. By default it fills the details and the phases; with questionsOnly it only
   *  drafts phases (or, given a phase, adds suggested questions to that phase). */
  async function generateMetadata(questionsOnly = false, intoPhaseId?: string) {
    if (!form.file_url) { setError('Upload or paste a file URL first before generating metadata.'); return; }
    setGenerating(true);
    setError('');
    try {
      const token = await getToken();
      const res = await fetch('/api/data-center/generate-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ file_url: form.file_url, file_name: form.file_name }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Generation failed'); return; }
      const generatedSections = normalizeAnalystSections(data.analyst_sections, data.sample_questions, data.sample_question_types);
      if (questionsOnly) {
        setForm(f => {
          const current = normalizeAnalystSections(f.analyst_sections, f.sample_questions, f.sample_question_types);
          let sections: AnalystSection[];
          if (intoPhaseId) {
            const at = current.findIndex(sec => sec.id === intoPhaseId);
            const suggested = generatedSections[at] ?? generatedSections[0];
            sections = current.map(sec => sec.id === intoPhaseId
              ? { ...sec, tasks: [...sec.tasks, ...(suggested?.tasks ?? []).map(t => ({ ...t, id: newAnalystId('task') }))] }
              : sec);
          } else {
            sections = generatedSections;
          }
          return { ...f, analyst_sections: sections, ...flattenAnalystQuestions(sections) };
        });
        return;
      }
      setForm(f => {
        const flattened = generatedSections.length
          ? flattenAnalystQuestions(generatedSections)
          : {
              sample_questions: data.sample_questions?.length ? data.sample_questions : f.sample_questions,
              sample_question_types: data.sample_questions?.length ? data.sample_questions.map(() => 'analytics' as const) : f.sample_question_types,
            };
        return {
          ...f,
          title:            data.title            ?? f.title,
          description:      data.description      ?? f.description,
          scenario:         data.scenario         ?? f.scenario,
          category:         data.category         ?? f.category,
          tags:             data.tags?.length      ? data.tags : f.tags,
          analyst_sections: generatedSections.length ? generatedSections : f.analyst_sections,
          sample_questions: flattened.sample_questions,
          sample_question_types: flattened.sample_question_types,
        };
      });
    } catch {
      setError('AI generation failed. Please try again.');
    } finally {
      setGenerating(false);
    }
  }

  async function save(publish?: boolean) {
    if (!form.title.trim()) { setError('Title is required'); return; }
    setSaving(true);
    setError('');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    while (savingRef.current) await new Promise(r => setTimeout(r, 150));
    const token = await getToken();
    const row = editingRef.current;
    const payload = { ...datasetBody(form, publish), ...(row ? { id: row.id } : {}) };
    const res = await fetch('/api/data-center', {
      method: row ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? 'Save failed'); setSaving(false); return; }
    await load();
    setView('list');
    setSaving(false);
  }

  async function deleteDataset(id: string) {
    const token = await getToken();
    await fetch(`/api/data-center?id=${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    await load();
  }

  async function togglePublish(d: DatasetRow) {
    const token = await getToken();
    await fetch('/api/data-center', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: d.id, is_published: !d.is_published }),
    });
    await load();
  }

  function datasetPayload(d: DatasetRow | typeof BLANK_DATASET) {
    const analyst_sections = compactAnalystSections(normalizeAnalystSections(d.analyst_sections, d.sample_questions, d.sample_question_types));
    const flattenedQuestions = flattenAnalystQuestions(analyst_sections);
    return {
      title: d.title, description: d.description, cover_image_url: d.cover_image_url,
      cover_image_alt: d.cover_image_alt, tags: d.tags, category: d.category,
      sample_questions: flattenedQuestions.sample_questions, sample_question_types: flattenedQuestions.sample_question_types, analyst_sections, file_url: d.file_url, file_name: d.file_name,
      files: normalizeDatasetFiles(d),
      source: d.source, source_url: (d as any).source_url ?? null, scenario: (d as any).scenario ?? null, disclaimer: d.disclaimer,
      table_type: d.table_type, sql_workbench_enabled: d.sql_workbench_enabled, is_published: d.is_published,
    };
  }

  function exportDataset(d: DatasetRow) {
    downloadJSON({ exportVersion: 1, type: 'dataset', exportedAt: new Date().toISOString(), data: datasetPayload(d) }, d.title);
  }

  function exportAllDatasets() {
    const items = datasets.map(d => ({ exportVersion: 1, type: 'dataset', exportedAt: new Date().toISOString(), data: datasetPayload(d) }));
    downloadJSON({ exportVersion: 1, bulkExport: true, type: 'dataset', exportedAt: new Date().toISOString(), items }, 'all_datasets');
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportMsg(null);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      if (payload.exportVersion !== 1) throw new Error('Unrecognised export file.');
      const token = await getToken();
      const items: any[] = payload.bulkExport ? (payload.items ?? []) : [payload];
      const invalid = items.find(it => it.type !== 'dataset');
      if (invalid) throw new Error(`File contains "${invalid.type}" items, expected dataset.`);
      let created = 0; let failed = 0; let lastError = '';
      for (const item of items) {
        const res = await fetch('/api/data-center', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(item.data),
        });
        if (res.ok) {
          created++;
        } else {
          failed++;
          const j = await res.json().catch(() => ({}));
          lastError = j.error ?? `HTTP ${res.status}`;
        }
      }
      await load();
      if (failed === 0) {
        setImportMsg({ ok: true, text: `${created} dataset${created !== 1 ? 's' : ''} imported` });
      } else {
        setImportMsg({ ok: false, text: `${created} imported, ${failed} failed${lastError ? ': ' + lastError : ''}` });
      }
      setTimeout(() => setImportMsg(null), 4000);
    } catch (err: any) {
      setImportMsg({ ok: false, text: err.message || 'Import failed.' });
    } finally {
      setImporting(false);
      if (importRef.current) importRef.current.value = '';
    }
  }

  async function uploadBlob(blob: Blob, fileName: string): Promise<DatasetFile | null> {
    const token = await getToken();
    const fd = new FormData();
    fd.append('file', new File([blob], fileName, { type: blob.type || 'application/octet-stream' }));
    const res = await fetch('/api/data-center/github-upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? 'Upload failed'); return null; }
    const record = { name: json.name ?? fileName, url: json.url };
    setForm(f => {
      const files = normalizeDatasetFiles({ ...f, files: [...normalizeDatasetFiles(f), record] });
      const primary = f.file_url ? files.find(file => file.url === f.file_url) : record;
      return { ...f, files, file_url: primary?.url ?? '', file_name: primary?.name ?? '' };
    });
    return record;
  }

  async function handleDataFileUpload(file: File) {
    setError('');
    setFileUploading(true);
    try {
      await uploadBlob(file, file.name);
    } catch {
      setError('File upload failed.');
    } finally {
      setFileUploading(false);
      if (dataFileRef.current) dataFileRef.current.value = '';
    }
  }

  async function handleDataFilesUpload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    for (const file of list) {
      await handleDataFileUpload(file);
    }
  }

  function syncAnalystSections(sections: AnalystSection[]) {
    const cleaned = normalizeAnalystSections(sections);
    const flattened = flattenAnalystQuestions(cleaned);
    setForm(f => ({
      ...f,
      analyst_sections: cleaned,
      sample_questions: flattened.sample_questions,
      sample_question_types: flattened.sample_question_types,
    }));
  }

  function addAnalystSection() {
    const section: AnalystSection = {
      id: newAnalystId('section'),
      title: 'New Analysis Phase',
      brief: '',
      tasks: [{ id: newAnalystId('task'), prompt: '', type: 'analytics' }],
    };
    setForm(f => ({ ...f, analyst_sections: [...normalizeAnalystSections(f.analyst_sections, f.sample_questions, f.sample_question_types), section] }));
  }

  function updateAnalystSection(sectionId: string, updates: Partial<AnalystSection>) {
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .map(section => section.id === sectionId ? { ...section, ...updates } : section);
    syncAnalystSections(sections);
  }

  function removeAnalystSection(sectionId: string) {
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .filter(section => section.id !== sectionId);
    syncAnalystSections(sections);
  }

  function addAnalystTask(sectionId: string, type: DatasetQuestionType = 'analytics') {
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .map(section => section.id === sectionId
        ? { ...section, tasks: [...section.tasks, { id: newAnalystId('task'), prompt: '', type }] }
        : section);
    syncAnalystSections(sections);
  }

  function updateAnalystTask(sectionId: string, taskId: string, updates: Partial<AnalystTask>) {
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .map(section => section.id === sectionId
        ? { ...section, tasks: section.tasks.map(task => task.id === taskId ? { ...task, ...updates } : task) }
        : section);
    syncAnalystSections(sections);
  }

  function removeAnalystTask(sectionId: string, taskId: string) {
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .map(section => section.id === sectionId
        ? { ...section, tasks: section.tasks.filter(task => task.id !== taskId) }
        : section);
    syncAnalystSections(sections);
  }

  function reorderArray<T>(arr: T[], from: number, to: number): T[] {
    if (from === -1 || to === -1 || from === to) return arr;
    const next = [...arr];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  }

  function reorderAnalystTasks(sectionId: string, draggedId: string, targetId: string) {
    if (draggedId === targetId) return;
    const sections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types)
      .map(section => section.id === sectionId
        ? { ...section, tasks: reorderArray(section.tasks, section.tasks.findIndex(t => t.id === draggedId), section.tasks.findIndex(t => t.id === targetId)) }
        : section);
    syncAnalystSections(sections);
  }

  if (view === 'editor') {
    // The admin editor style: the dark-mode blue for buttons and selection controls, fields from the shared kit.
    const EC = LC;
    const P = palette(EC);
    const analystSections = normalizeAnalystSections(form.analyst_sections, form.sample_questions, form.sample_question_types);
    const files = normalizeDatasetFiles(form);
    const field = fieldStyle(EC);
    const tile = EC.page;
    const iconBtn = 'w-8 h-8 rounded-[10px] grid place-items-center flex-shrink-0 transition-opacity hover:opacity-80 disabled:opacity-30';
    const CATEGORIES = ['Finance', 'Human Resources', 'Fintech', 'E-Commerce', 'Marketing', 'Health Care', 'Hospitality', 'Sport', 'Retail', 'Banking', 'Telecom'];
    const customCategory = !!form.category && !CATEGORIES.includes(form.category);
    const note = (tone: 'good' | 'warn', children: React.ReactNode) => (
      <div className="px-3.5 py-2.5 rounded-xl text-[12.5px] leading-relaxed" style={tone === 'good'
        ? { background: EC.successBg, color: EC.successText }
        : { background: P.warnSoft, color: P.warn }}>{children}</div>
    );
    const stepDone = {
      data: files.length > 0,
      details: !!form.title.trim() && !!(form.description ?? '').trim(),
      questions: analystSections.some(s => s.tasks.some(t => t.prompt.trim())),
    };
    const STEPS = [['data', 'Data'], ['details', 'Details'], ['questions', 'Questions']] as const;
    const chipBtn = (on: boolean) => ({ background: on ? P.sel : EC.page, color: on ? P.onSel : EC.muted });
    const smallBtn = 'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-[13px] font-semibold transition-opacity hover:opacity-85 disabled:opacity-40';
    const nextButton = (to: typeof editorStep, text: string) => (
      <div className="flex justify-end mt-6 pt-4" style={{ borderTop: `1px solid ${EC.divider}` }}>
        <button type="button" onClick={() => { setEditorStep(to); window.scrollTo({ top: 0 }); }} className={btnClass} style={btnStyle('pri', EC)}>
          {text} <ArrowRight weight="bold" className="w-4 h-4"/>
        </button>
      </div>
    );
    const stepHead = (title: string, line: string) => (
      <div className="mb-5">
        <h2 className="text-[20px] font-semibold" style={{ color: EC.text }}>{title}</h2>
        <p className="text-sm mt-1" style={{ color: EC.faint }}>{line}</p>
      </div>
    );
    const growArea = (el: HTMLTextAreaElement | null) => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } };

    // The open phase in the Questions step, and the question open inside it.
    const phaseIdx = Math.min(openPhase, Math.max(0, analystSections.length - 1));
    const phase = analystSections[phaseIdx] ?? null;
    const phaseId = phase ? (phase.id || `section-${phaseIdx + 1}`) : '';
    const typesLine = (s: AnalystSection) => {
      const kinds = [...new Set(s.tasks.map(t => (t.type === 'sql' ? 'SQL' : 'Analysis')))];
      return kinds.length ? `${kinds.join(' and ')} questions` : 'No questions yet';
    };
    const moveSection = (from: number, to: number) => {
      if (to < 0 || to >= analystSections.length) return;
      syncAnalystSections(reorderArray(analystSections, from, to));
      setOpenPhase(to);
    };
    const addPhase = () => { addAnalystSection(); setOpenPhase(analystSections.length); setOpenTask(null); };
    const addTask = (type: DatasetQuestionType) => {
      if (!phase) return;
      const id = newAnalystId('task');
      syncAnalystSections(analystSections.map((s, i) => i === phaseIdx ? { ...s, tasks: [...s.tasks, { id, prompt: '', type }] } : s));
      setOpenTask(id);
    };
    const duplicateTask = (taskId: string) => {
      if (!phase) return;
      const id = newAnalystId('task');
      syncAnalystSections(analystSections.map((s, i) => {
        if (i !== phaseIdx) return s;
        const at = s.tasks.findIndex(t => t.id === taskId);
        const tasks = [...s.tasks];
        tasks.splice(at + 1, 0, { ...s.tasks[at], id });
        return { ...s, tasks };
      }));
      setOpenTask(id);
    };
    const embedUrl = phase ? safeEmbedUrl(phase.videoUrl ?? '') : null;

    return (
      <div className="pb-12">
        {/* Top bar: back, the dataset, whether it is saved, Preview and Publish. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button type="button" onClick={leaveEditor} aria-label="All datasets" className="w-9 h-9 rounded-[10px] grid place-items-center flex-shrink-0" style={{ background: EC.card, color: EC.muted }}>
              <PhArrowLeft weight="bold" className="w-4 h-4"/>
            </button>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold" style={{ color: EC.faint }}>Dataset</p>
              <h1 className="text-[18px] font-semibold truncate" style={{ color: EC.text, fontFamily: DISPLAY_FONT }}>{form.title.trim() || 'New dataset'}</h1>
            </div>
            {editing?.is_published ? <Pill tone="good" dot C={EC}>Published</Pill> : <Pill tone="warn" C={EC}>Draft</Pill>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[13px]" style={{ color: saveState === 'error' ? EC.errorText : EC.faint }} aria-live="polite">
              {saveState === 'saving' ? <><CircleNotch weight="bold" className="w-3.5 h-3.5 animate-spin"/>Saving</>
                : saveState === 'error' ? 'Not saved'
                : saveState === 'saved' ? <><PhCheck weight="bold" className="w-3.5 h-3.5" style={{ color: EC.successText }}/>Saved</>
                : form.title.trim() ? null : 'Add a title to save'}
            </span>
            {editing && (
              <a href="/data-playground" target="_blank" rel="noreferrer" className={`${btnClass} no-underline`} style={btnStyle('sec', EC)}>
                <PhEye weight="duotone" className="w-4 h-4"/>Preview
              </a>
            )}
            {!editing?.is_published && (
              <button type="button" onClick={() => save(true)} disabled={saving || !form.title.trim()} className={btnClass} style={btnStyle('pri', EC)}>
                {saving ? <CircleNotch weight="bold" className="w-4 h-4 animate-spin"/> : null}Publish
              </button>
            )}
          </div>
        </div>

        {/* The three steps; each gets a tick once it has what it needs. */}
        <div role="tablist" aria-label="Dataset steps" className="flex flex-wrap gap-1.5 mt-4">
          {STEPS.map(([id, name], i) => {
            const on = editorStep === id;
            const done = stepDone[id];
            return (
              <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setEditorStep(id)}
                className="inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-[13px] font-semibold"
                style={{ background: on ? EC.text : EC.card, color: on ? EC.card : EC.muted }}>
                <span className="w-5 h-5 rounded-full grid place-items-center text-[11px] font-bold"
                  style={done ? { background: on ? EC.card : '#16a34a', color: on ? EC.text : '#ffffff' } : { background: EC.card, color: EC.muted, boxShadow: `inset 0 0 0 2px ${EC.divider}` }}>
                  {done ? <PhCheck weight="bold" className="w-3 h-3"/> : i + 1}
                </span>
                {name}
              </button>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-2xl px-4 py-3 text-sm flex items-center gap-3" style={{ background: EC.errorBg, color: EC.errorText }}>
            <PhXCircle weight="duotone" className="w-4 h-4 flex-shrink-0"/><span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss" className="w-6 h-6 grid place-items-center rounded-full flex-shrink-0"><PhX weight="bold" className="w-4 h-4"/></button>
          </div>
        )}

        {editorStep === 'data' && (
          <Card C={EC} className="mt-4 p-5 sm:p-6">
            {stepHead('Add the data', 'The file learners download, and query in the SQL workbench.')}
            <input ref={dataFileRef} type="file" multiple accept=".csv,.xlsx,.json,.zip,.pdf" className="hidden" onChange={e => { if (e.target.files?.length) handleDataFilesUpload(e.target.files); }}/>
            {files.length === 0 && fileMode !== 'link' && (
              <div
                onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = EC.cta; }}
                onDragLeave={e => { e.currentTarget.style.borderColor = EC.divider; }}
                onDrop={e => { e.preventDefault(); e.currentTarget.style.borderColor = EC.divider; if (e.dataTransfer.files.length) handleDataFilesUpload(e.dataTransfer.files); }}
                className="rounded-[18px] px-5 py-8 grid place-items-center text-center" style={{ background: tile, border: `2px dashed ${EC.divider}` }}>
                {fileUploading ? <CircleNotch weight="bold" className="w-7 h-7 animate-spin" style={{ color: EC.muted }}/> : (<>
                  <span className="w-[52px] h-[52px] rounded-[14px] grid place-items-center" style={{ background: EC.card }}><UploadSimple weight="bold" className="w-6 h-6" style={{ color: EC.text }}/></span>
                  <p className="mt-3 text-[15.5px] font-semibold" style={{ color: EC.text }}>Drop a CSV, Excel or ZIP file</p>
                  <p className="mt-1 text-[13px]" style={{ color: EC.faint }}>Or paste a link to it. Up to 50 MB.</p>
                  <div className="flex flex-wrap justify-center gap-2 mt-4">
                    <button type="button" onClick={() => dataFileRef.current?.click()} className={smallBtn} style={{ background: P.sel, color: P.onSel }}><UploadSimple weight="bold" className="w-3.5 h-3.5"/>Choose file</button>
                    <button type="button" onClick={() => setFileMode('link')} className={smallBtn} style={{ background: EC.card, color: EC.text }}><LinkSimple weight="bold" className="w-3.5 h-3.5"/>Paste a link</button>
                  </div>
                </>)}
              </div>
            )}

            {files.length > 0 && (
              <div className="grid gap-2">
                {files.map(file => {
                  const isPrimary = file.url === form.file_url;
                  return (
                    <div key={file.url} className="flex flex-wrap items-center gap-3 rounded-[14px] px-3.5 py-3" style={{ background: tile }}>
                      <span className="w-10 h-10 rounded-xl grid place-items-center flex-shrink-0" style={{ background: EC.card }}><FileZip weight="duotone" className="w-[22px] h-[22px]" style={{ color: EC.muted }}/></span>
                      <span className="min-w-[160px] flex-1">
                        <span className="block truncate text-sm font-semibold" style={{ color: EC.text }}>{file.name}</span>
                        <span className="block text-[12.5px] mt-0.5" style={{ color: EC.faint }}>{isPrimary ? 'Primary file' : 'Extra file'}{form.row_count != null ? `, ${form.row_count.toLocaleString('en-GB')} rows` : ''}</span>
                      </span>
                      {!isPrimary && <button type="button" onClick={() => setPrimaryFile(file)} className={smallBtn} style={{ background: EC.card, color: EC.text }}>Make primary</button>}
                      <button type="button" onClick={() => navigator.clipboard.writeText(file.url)} aria-label={`Copy link to ${file.name}`} className={iconBtn} style={{ color: EC.muted }}><PhCopy weight="duotone" className="w-4 h-4"/></button>
                      <button type="button" onClick={() => removeDatasetFile(file.url)} aria-label={`Remove ${file.name}`} className={iconBtn} style={{ color: EC.muted }}><PhX weight="bold" className="w-4 h-4"/></button>
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-x-5 gap-y-2 mt-1">
                  <button type="button" onClick={() => dataFileRef.current?.click()} disabled={fileUploading} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: EC.muted }}>
                    {fileUploading ? <CircleNotch weight="bold" className="w-3.5 h-3.5 animate-spin"/> : <PhPlus weight="bold" className="w-3.5 h-3.5"/>}Add another file
                  </button>
                  <button type="button" onClick={() => setFileMode(fileMode === 'link' ? 'upload' : 'link')} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: EC.muted }}>
                    <LinkSimple weight="bold" className="w-3.5 h-3.5"/>{fileMode === 'link' ? 'Hide the link' : 'Edit the link'}
                  </button>
                </div>
              </div>
            )}

            {fileMode === 'link' && (
              <div className="grid gap-3 sm:grid-cols-2 mt-4">
                <div className="min-w-0">
                  <label htmlFor="ds-file-url" className="text-xs font-semibold mb-2 block" style={{ color: EC.muted }}>File link</label>
                  <input id="ds-file-url" value={form.file_url ?? ''} placeholder="https://" className={FIELD} style={field}
                    onChange={e => {
                      let url = e.target.value;
                      // GitHub file pages become raw links, so the file itself is fetched.
                      if (/github\.com\/.+\/blob\//i.test(url)) url = url.replace('github.com', 'raw.githubusercontent.com').replace('/blob/', '/');
                      setForm(f => ({ ...f, file_url: url }));
                    }}/>
                </div>
                <div className="min-w-0">
                  <label htmlFor="ds-file-name" className="text-xs font-semibold mb-2 block" style={{ color: EC.muted }}>File name</label>
                  <input id="ds-file-name" value={form.file_name ?? ''} onChange={e => setForm(f => ({ ...f, file_name: e.target.value }))} placeholder="sales_data.csv" className={FIELD} style={field}/>
                </div>
                <div className="sm:col-span-2 empty:hidden">
                  {/github\.com|raw\.githubusercontent\.com/i.test(form.file_url ?? '') && note('good', <>
                    <strong>GitHub link.</strong> {/raw\.githubusercontent\.com/i.test(form.file_url ?? '') ? 'It is a raw link, so the file can be read directly.' : 'Changed to a raw link so the file can be read directly.'}
                  </>)}
                  {/box\.com/i.test(form.file_url ?? '') && note('warn', <>
                    <strong>Box link.</strong> Box direct downloads need a paid plan, so a standard Box shared link cannot be read.<br/>
                    Free options that work: a public GitHub repo (the link is changed to a raw link here); Google Drive shared publicly, with <code>/file/d/ID/view</code> changed to <code>/uc?export=download&id=ID</code>; Dropbox with <code>?dl=0</code> changed to <code>?dl=1</code>; or upload the file directly.
                  </>)}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-7 gap-y-3 mt-5 text-sm">
              <span className="inline-flex items-center gap-2.5 font-semibold" style={{ color: EC.muted }}>
                Tables
                <span className="inline-flex p-[3px] rounded-[10px]" style={{ background: EC.page }} role="radiogroup" aria-label="Tables">
                  {([['single', 'One'], ['multiple', 'Several']] as const).map(([opt, name]) => {
                    const on = form.table_type === opt;
                    return (
                      <button key={opt} type="button" role="radio" aria-checked={on} onClick={() => setForm(f => ({ ...f, table_type: f.table_type === opt ? null : opt }))}
                        className="px-3 py-1.5 rounded-lg text-[13px] font-semibold" style={on ? { background: EC.card, color: EC.text, boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: EC.muted }}>{name}</button>
                    );
                  })}
                </span>
              </span>
              <span className="inline-flex items-center gap-2.5 font-semibold" style={{ color: EC.muted }}>
                <Switch on={form.sql_workbench_enabled} onChange={on => setForm(f => ({ ...f, sql_workbench_enabled: on }))} label="SQL workbench" C={EC}/>
                Learners can query it in the SQL workbench
              </span>
            </div>
            {nextButton('details', 'Next: details')}
          </Card>
        )}

        {editorStep === 'details' && (
          <Card C={EC} className="mt-4 p-5 sm:p-6">
            {stepHead('Describe it', 'The name, picture and words learners see first.')}
            <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] items-start">
              <PexelsImagePicker
                value={form.cover_image_url}
                altValue={form.cover_image_alt}
                onChange={(url, alt) => setForm(f => ({ ...f, cover_image_url: url, cover_image_alt: alt }))}
                onClear={() => setForm(f => ({ ...f, cover_image_url: null, cover_image_alt: null }))}
                C={EC}
                token=""
                renderTrigger={({ open }) => form.cover_image_url ? (
                  <button type="button" onClick={open} className="relative block w-full max-w-[180px] aspect-square rounded-[18px] overflow-hidden" aria-label="Change cover image">
                    <img src={form.cover_image_url} alt={form.cover_image_alt ?? ''} className="w-full h-full object-cover"/>
                    <span className="absolute left-2 bottom-2 inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[12.5px] font-semibold" style={{ background: 'rgba(17,17,17,0.72)', color: '#ffffff' }}>
                      <ImageSquare weight="duotone" className="w-3.5 h-3.5"/>Change
                    </span>
                  </button>
                ) : (
                  <button type="button" onClick={open} className="grid place-items-center content-center gap-2 w-full max-w-[180px] aspect-square rounded-[18px] text-[12.5px] font-semibold"
                    style={{ background: tile, border: `2px dashed ${EC.divider}`, color: EC.muted }}>
                    <ImageSquare weight="duotone" className="w-6 h-6"/>Add cover
                  </button>
                )}
              />
              <div className="min-w-0">
                <input id="ds-title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} aria-label="Dataset title"
                  placeholder="Dataset title" className={`${FIELD} text-[18px] font-semibold`} style={field}/>
                <label htmlFor="ds-desc" className="text-xs font-semibold mt-4 mb-2 block" style={{ color: EC.muted }}>Description</label>
                <textarea id="ds-desc" value={form.description ?? ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3}
                  placeholder="One or two sentences: what the data is and what learners will find out." className={`${FIELD} resize-y`} style={field}/>
                <span className="text-xs font-semibold mt-4 mb-2 block" style={{ color: EC.muted }}>Category</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
                  {CATEGORIES.map(c => (
                    <button key={c} type="button" role="radio" aria-checked={form.category === c} onClick={() => setForm(f => ({ ...f, category: f.category === c ? '' : c }))}
                      className="px-3 py-1.5 rounded-full text-[13px] font-semibold" style={chipBtn(form.category === c)}>{c}</button>
                  ))}
                  {customCategory || newCategory ? (
                    <input autoFocus={newCategory && !customCategory} value={customCategory ? form.category ?? '' : ''} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                      placeholder="Name the category" aria-label="New category" className="px-3 py-1.5 rounded-full text-[13px] font-semibold outline-none w-44"
                      style={{ background: customCategory ? P.sel : EC.page, color: customCategory ? P.onSel : EC.text }}/>
                  ) : (
                    <button type="button" onClick={() => setNewCategory(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold" style={chipBtn(false)}>
                      <PhPlus weight="bold" className="w-3.5 h-3.5"/>New category
                    </button>
                  )}
                </div>

                {/* Extras open only when asked for, or when they already hold something. */}
                <div className="grid gap-2.5 mt-4">
                  {extras.tags && (
                    <div className="rounded-[14px] px-3.5 py-3" style={{ background: tile }}>
                      <div className="flex items-center justify-between text-[13.5px] font-semibold" style={{ color: EC.text }}>Tags
                        <button type="button" onClick={() => { setExtras(x => ({ ...x, tags: false })); setForm(f => ({ ...f, tags: [] })); setTagInput(''); }} aria-label="Remove tags" style={{ color: EC.faint }}><PhX weight="bold" className="w-3.5 h-3.5"/></button>
                      </div>
                      <input value={tagInput || form.tags.join(', ')} onChange={e => { setTagInput(e.target.value); setForm(f => ({ ...f, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })); }}
                        onBlur={() => setTagInput('')} placeholder="Comma separated, for example Banking, Ratios, Ghana" aria-label="Tags" className={`${FIELD} mt-2`} style={{ ...field, background: EC.card }}/>
                    </div>
                  )}
                  {extras.source && (
                    <div className="rounded-[14px] px-3.5 py-3" style={{ background: tile }}>
                      <div className="flex items-center justify-between text-[13.5px] font-semibold" style={{ color: EC.text }}>Source
                        <button type="button" onClick={() => { setExtras(x => ({ ...x, source: false })); setForm(f => ({ ...f, source: '', source_url: '' })); }} aria-label="Remove source" style={{ color: EC.faint }}><PhX weight="bold" className="w-3.5 h-3.5"/></button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 mt-2">
                        <input value={form.source ?? ''} onChange={e => setForm(f => ({ ...f, source: e.target.value }))} placeholder="For example, World Bank or Kaggle" aria-label="Source" className={FIELD} style={{ ...field, background: EC.card }}/>
                        <input value={form.source_url ?? ''} onChange={e => setForm(f => ({ ...f, source_url: e.target.value }))} placeholder="https://" aria-label="Source link" className={FIELD} style={{ ...field, background: EC.card }}/>
                      </div>
                    </div>
                  )}
                  {extras.note && (
                    <div className="rounded-[14px] px-3.5 py-3" style={{ background: tile }}>
                      <div className="flex items-center justify-between text-[13.5px] font-semibold" style={{ color: EC.text }}>Note for learners
                        <button type="button" onClick={() => { setExtras(x => ({ ...x, note: false })); setForm(f => ({ ...f, disclaimer: '' })); }} aria-label="Remove note" style={{ color: EC.faint }}><PhX weight="bold" className="w-3.5 h-3.5"/></button>
                      </div>
                      <textarea value={form.disclaimer ?? ''} onChange={e => setForm(f => ({ ...f, disclaimer: e.target.value }))} rows={2} aria-label="Note for learners"
                        placeholder="Usage limits, accuracy notes or attribution." className={`${FIELD} resize-y mt-2`} style={{ ...field, background: EC.card }}/>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3.5">
                  {([['tags', 'Tags'], ['source', 'Source'], ['note', 'Note for learners']] as const).filter(([k]) => !extras[k]).map(([k, name]) => (
                    <button key={k} type="button" onClick={() => setExtras(x => ({ ...x, [k]: true }))} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: EC.muted }}>
                      <PhPlus weight="bold" className="w-3.5 h-3.5"/>{name}
                    </button>
                  ))}
                  <button type="button" onClick={() => generateMetadata()} disabled={generating || !form.file_url} title={!form.file_url ? 'Add the data first' : 'Fill the title, description, tags, category and questions with AI'}
                    className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold disabled:opacity-40" style={{ color: EC.muted }}>
                    {generating ? <CircleNotch weight="bold" className="w-3.5 h-3.5 animate-spin"/> : <Sparkle weight="duotone" className="w-3.5 h-3.5"/>}{generating ? 'Filling...' : 'Fill with AI'}
                  </button>
                </div>
              </div>
            </div>
            {nextButton('questions', 'Next: questions')}
          </Card>
        )}

        {editorStep === 'questions' && (
          <div className={`grid gap-4 mt-4 items-start ${outlineClosed ? 'grid-cols-[58px_minmax(0,1fr)]' : 'md:grid-cols-[260px_minmax(0,1fr)]'}`}>
            {/* The outline of phases: collapses to a strip of numbers. */}
            {outlineClosed ? (
              <Card C={EC} className="p-2 grid gap-1.5 justify-items-center md:sticky md:top-4">
                <button type="button" onClick={() => setOutlineClosed(false)} aria-label="Show the outline" aria-expanded={false} className={iconBtn} style={{ background: EC.page, color: EC.muted }}><SidebarSimple weight="duotone" className="w-4 h-4"/></button>
                {analystSections.map((s, i) => (
                  <button key={s.id || i} type="button" onClick={() => { setOpenPhase(i); setOpenTask(null); }} title={s.title} aria-label={`Phase ${i + 1}: ${s.title}`}
                    className="w-[38px] h-[38px] rounded-xl grid place-items-center" style={{ background: i === phaseIdx ? 'rgba(62,147,255,0.12)' : 'transparent' }}>
                    <span className="w-[26px] h-[26px] rounded-full grid place-items-center text-[12px] font-bold" style={i === phaseIdx ? { background: P.sel, color: P.onSel } : { background: EC.card, color: EC.muted, boxShadow: `inset 0 0 0 2px ${EC.divider}` }}>{i + 1}</span>
                  </button>
                ))}
                <button type="button" onClick={addPhase} aria-label="Add a phase" className="w-[38px] h-[34px] rounded-xl grid place-items-center mt-1" style={{ border: `2px dashed ${EC.divider}`, color: EC.muted }}><PhPlus weight="bold" className="w-3.5 h-3.5"/></button>
              </Card>
            ) : (
              <Card C={EC} className="p-3 md:sticky md:top-4">
                <div className="flex items-center justify-between pl-2 mb-2">
                  <span className="text-[12px] font-bold uppercase tracking-[0.08em]" style={{ color: EC.faint }}>Phases</span>
                  <button type="button" onClick={() => setOutlineClosed(true)} aria-label="Hide the outline" aria-expanded className={`${iconBtn} hidden md:grid`} style={{ background: EC.page, color: EC.muted }}><SidebarSimple weight="duotone" className="w-4 h-4"/></button>
                </div>
                {analystSections.map((s, i) => {
                  const on = i === phaseIdx;
                  return (
                    <div key={s.id || i}>
                      <button type="button" onClick={() => { setOpenPhase(i); setOpenTask(null); }}
                        className="w-full grid grid-cols-[26px_minmax(0,1fr)] gap-2.5 p-2 rounded-xl text-left" style={{ background: on ? 'rgba(62,147,255,0.10)' : 'transparent' }}>
                        <span className="w-[26px] h-[26px] rounded-full grid place-items-center text-[12px] font-bold" style={on ? { background: P.sel, color: P.onSel } : { background: EC.card, color: EC.muted, boxShadow: `inset 0 0 0 2px ${EC.divider}` }}>{i + 1}</span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-semibold leading-snug" style={{ color: EC.text }}>{s.title || 'Untitled phase'}</span>
                          <span className="block text-[12px] mt-0.5" style={{ color: EC.faint }}>{typesLine(s)}</span>
                        </span>
                      </button>
                      {on && s.tasks.map(t => (
                        <button key={t.id} type="button" onClick={() => setOpenTask(t.id ?? null)}
                          className="ml-9 w-[calc(100%-36px)] flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[12.5px]" style={{ color: openTask === t.id ? EC.text : EC.muted, fontWeight: openTask === t.id ? 700 : 500 }}>
                          {t.type === 'sql' ? <PhDatabase weight="duotone" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: EC.faint }}/> : <ChartBar weight="duotone" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: EC.faint }}/>}
                          <span className="truncate">{t.prompt || 'New question'}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
                <button type="button" onClick={addPhase} className="w-full mt-2 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold" style={{ border: `2px dashed ${EC.divider}`, color: EC.muted }}>
                  <PhPlus weight="bold" className="w-3.5 h-3.5"/>Add a phase
                </button>
              </Card>
            )}

            {/* The phase being written. */}
            <Card C={EC} className="p-5 sm:p-6 min-w-0">
              {!phase ? (
                <div className="grid place-items-center text-center py-8 gap-3">
                  <p className="text-[15px] font-semibold" style={{ color: EC.text }}>No phases yet</p>
                  <p className="text-[13.5px] max-w-sm" style={{ color: EC.faint }}>Group the questions into phases learners work through in order. AI can draft them from the data.</p>
                  <div className="flex flex-wrap justify-center gap-2 mt-1">
                    <button type="button" onClick={addPhase} className={btnClass} style={btnStyle('pri', EC)}><PhPlus weight="bold" className="w-4 h-4"/>Add a phase</button>
                    <button type="button" onClick={() => generateMetadata(true)} disabled={generating || !form.file_url} className={btnClass} style={btnStyle('sec', EC)}>
                      {generating ? <CircleNotch weight="bold" className="w-4 h-4 animate-spin"/> : <Sparkle weight="duotone" className="w-4 h-4"/>}Draft with AI
                    </button>
                  </div>
                </div>
              ) : (<>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold flex-1" style={{ color: EC.faint }}>Phase {phaseIdx + 1} of {analystSections.length}</span>
                  <button type="button" onClick={() => moveSection(phaseIdx, phaseIdx - 1)} disabled={phaseIdx === 0} aria-label="Move phase up" className={iconBtn} style={{ background: EC.page, color: EC.muted }}><ArrowUp weight="bold" className="w-4 h-4"/></button>
                  <button type="button" onClick={() => moveSection(phaseIdx, phaseIdx + 1)} disabled={phaseIdx === analystSections.length - 1} aria-label="Move phase down" className={iconBtn} style={{ background: EC.page, color: EC.muted }}><ArrowDown weight="bold" className="w-4 h-4"/></button>
                  <button type="button" onClick={() => { removeAnalystSection(phaseId); setOpenPhase(Math.max(0, phaseIdx - 1)); setOpenTask(null); }} aria-label="Delete phase" className={iconBtn} style={{ background: EC.page, color: EC.muted }}><Trash weight="duotone" className="w-4 h-4"/></button>
                </div>
                <input value={phase.title} onChange={e => updateAnalystSection(phaseId, { title: e.target.value })} aria-label="Phase title"
                  placeholder="Phase title, for example Clean the data" className="w-full mt-2 bg-transparent outline-none text-[22px] font-semibold py-1" style={{ color: EC.text }}/>
                <span className="text-xs font-semibold mt-4 mb-2 block" style={{ color: EC.muted }}>Brief for learners</span>
                <RichTextEditor value={phase.brief ?? ''} onChange={html => updateAnalystSection(phaseId, { brief: html })}
                  placeholder="What this phase is about and why it matters, in two or three sentences." bgOverride={EC.input} enableAiAssist/>

                {(phase.videoUrl || showMedia) && (
                  <div className="flex flex-wrap items-center gap-2.5 rounded-xl px-3 py-2.5 mt-3" style={{ background: tile }}>
                    <Browser weight="duotone" className="w-5 h-5 flex-shrink-0" style={{ color: EC.muted }}/>
                    <input value={phase.videoUrl ?? ''} onChange={e => updateAnalystSection(phaseId, { videoUrl: e.target.value })} placeholder="Paste a video or interactive tool link" aria-label="Video or interactive tool link"
                      className="flex-1 min-w-[180px] bg-transparent outline-none text-sm" style={{ color: EC.text }}/>
                    {/* Interactive HTML embed: uploads to the public form-assets bucket; the player
                        renders it sandboxed at full height (same treatment as Canva) */}
                    <label title="Upload a self-contained HTML file with inline assets (max 10 MB)" className={`${smallBtn} cursor-pointer`} style={{ background: EC.card, color: EC.text }}>
                      <input type="file" accept=".html,.htm,text/html" className="hidden" onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        e.target.value = '';
                        if (file.size > 10 * 1024 * 1024) { setError(`HTML file is too large (${(file.size / 1048576).toFixed(1)} MB). Maximum is 10 MB.`); return; }
                        setError('');
                        try {
                          const url = await uploadToStorage(file, 'lesson-html');
                          updateAnalystSection(phaseId, { videoUrl: url });
                        } catch (err: any) { setError(err?.message || 'HTML upload failed. Please try again.'); }
                      }}/>
                      <UploadSimple weight="bold" className="w-3.5 h-3.5"/>Upload HTML
                    </label>
                    {embedUrl && (
                      <a href={embedUrl} target="_blank" rel="noreferrer" className={smallBtn} style={{ background: EC.card, color: EC.text }}>
                        <ArrowsOut weight="bold" className="w-3.5 h-3.5"/>Preview
                      </a>
                    )}
                    <button type="button" onClick={() => { updateAnalystSection(phaseId, { videoUrl: '' }); setShowMedia(false); }} aria-label="Remove video or tool" className={iconBtn} style={{ color: EC.faint }}><PhX weight="bold" className="w-4 h-4"/></button>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {!phase.videoUrl && !showMedia && (
                    <button type="button" onClick={() => setShowMedia(true)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold" style={chipBtn(false)}>
                      <Browser weight="duotone" className="w-3.5 h-3.5"/>Add a video or interactive tool
                    </button>
                  )}
                  <span className="w-[170px]">
                    <MenuSelect label="Difficulty" value={phase.difficulty ?? ''} onChange={v => updateAnalystSection(phaseId, { difficulty: v })} C={EC}
                      options={[{ value: '', label: 'Difficulty: Auto' }, { value: 'Beginner', label: 'Beginner' }, { value: 'Intermediate', label: 'Intermediate' }, { value: 'Advanced', label: 'Advanced' }]}/>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full pl-3 pr-1 py-0.5 text-[12.5px] font-semibold" style={{ background: EC.page, color: EC.muted }}>
                    <Clock weight="duotone" className="w-3.5 h-3.5 flex-shrink-0"/>
                    <input value={phase.duration ?? ''} onChange={e => updateAnalystSection(phaseId, { duration: e.target.value })} placeholder="Time, for example 30 mins" aria-label="Time"
                      className="w-40 bg-transparent outline-none py-1" style={{ color: EC.text }}/>
                  </span>
                </div>

                <div className="flex items-center justify-between mt-6 mb-2.5">
                  <span className="text-[15px] font-semibold" style={{ color: EC.text }}>Questions</span>
                  <span className="text-[12.5px]" style={{ color: EC.faint }}>Learners answer these in order</span>
                </div>
                {phase.tasks.map((task, taskIndex) => {
                  const taskId = task.id || `task-${phaseIdx + 1}-${taskIndex + 1}`;
                  const open = openTask === taskId;
                  const type = task.type ?? 'analytics';
                  const dragging = dragState?.kind === 'task' && dragState.id === taskId;
                  const dropTarget = dragState?.kind === 'task' && dragState.sectionId === phaseId && dragOverId === taskId && dragState.id !== taskId;
                  return (
                    <div key={taskId} data-taskcard
                      onDragOver={e => { if (dragState?.kind === 'task' && dragState.sectionId === phaseId) { e.preventDefault(); setDragOverId(taskId); } }}
                      onDrop={e => { if (dragState?.kind === 'task' && dragState.sectionId === phaseId) { e.preventDefault(); reorderAnalystTasks(phaseId, dragState.id, taskId); } setDragOverId(null); }}
                      className="rounded-2xl mt-2 overflow-hidden"
                      style={{ background: open ? EC.card : tile, boxShadow: open ? `inset 0 0 0 2px ${P.sel}` : dropTarget ? `inset 0 0 0 2px ${P.sel}` : 'none', opacity: dragging ? 0.45 : 1 }}>
                      <div role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpenTask(open ? null : taskId)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenTask(open ? null : taskId); } }}
                        className="grid grid-cols-[26px_minmax(0,1fr)] sm:grid-cols-[16px_26px_minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 py-3 cursor-pointer">
                        <span draggable title="Drag to reorder" onClick={e => e.stopPropagation()} className="hidden sm:block cursor-grab" style={{ color: EC.faint }}
                          onDragStart={e => { setDragState({ kind: 'task', sectionId: phaseId, id: taskId }); e.dataTransfer.effectAllowed = 'move'; const card = (e.currentTarget as HTMLElement).closest('[data-taskcard]'); if (card) e.dataTransfer.setDragImage(card, 20, 20); }}
                          onDragEnd={() => { setDragState(null); setDragOverId(null); }}>
                          <DotsSixVertical weight="bold" className="w-4 h-4"/>
                        </span>
                        <span className="w-[26px] h-[26px] rounded-full grid place-items-center text-[12px] font-bold" style={{ background: open ? EC.page : EC.card, color: EC.muted }}>{taskIndex + 1}</span>
                        <span className="text-sm font-semibold leading-snug" style={{ color: task.prompt ? EC.text : EC.faint }}>{task.prompt || 'Write the question'}</span>
                        <span className="col-start-2 sm:col-start-auto justify-self-start inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: open ? EC.page : EC.card, color: EC.muted }}>
                          {type === 'sql' ? <PhDatabase weight="duotone" className="w-3.5 h-3.5"/> : <ChartBar weight="duotone" className="w-3.5 h-3.5"/>}{type === 'sql' ? 'SQL' : 'Analysis'}
                        </span>
                      </div>
                      {open && (
                        <div className="px-4 pb-4 sm:pl-[66px]">
                          <div className="inline-flex p-[3px] rounded-[11px]" style={{ background: EC.page }} role="radiogroup" aria-label="Question type">
                            {(['analytics', 'sql'] as const).map(t => (
                              <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => updateAnalystTask(phaseId, taskId, { type: t })}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[13px] font-semibold" style={type === t ? { background: P.sel, color: P.onSel } : { color: EC.muted }}>
                                {t === 'sql' ? <PhDatabase weight="duotone" className="w-3.5 h-3.5"/> : <ChartBar weight="duotone" className="w-3.5 h-3.5"/>}{t === 'sql' ? 'SQL' : 'Analysis'}
                              </button>
                            ))}
                          </div>
                          <p className="flex items-start gap-1.5 mt-2 text-[12.5px]" style={{ color: EC.faint }}>
                            <Info weight="duotone" className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"/>
                            {type === 'sql' ? 'Learners answer in the SQL workbench. Use SQL only when a SELECT or WITH query can answer it.' : 'Learners answer in their own words or with a chart; no workbench button.'}
                          </p>
                          <label htmlFor={`q-${taskId}`} className="text-xs font-semibold mt-4 mb-2 block" style={{ color: EC.muted }}>Question</label>
                          <textarea id={`q-${taskId}`} autoFocus={!task.prompt} value={task.prompt} rows={2} ref={growArea} onInput={e => growArea(e.currentTarget)}
                            onChange={e => updateAnalystTask(phaseId, taskId, { prompt: e.target.value })}
                            placeholder={type === 'sql' ? 'For example, which channel has the highest conversion rate?' : 'For example, what targeting should the team recommend?'}
                            className={`${FIELD} resize-none overflow-hidden`} style={field}/>
                          <label htmlFor={`qd-${taskId}`} className="text-xs font-semibold mt-4 mb-2 block" style={{ color: EC.muted }}>Instructions for the learner <span className="font-normal" style={{ color: EC.faint }}>(optional)</span></label>
                          <textarea id={`qd-${taskId}`} value={task.description ?? ''} rows={2} ref={growArea} onInput={e => growArea(e.currentTarget)}
                            onChange={e => updateAnalystTask(phaseId, taskId, { description: e.target.value })}
                            placeholder="Hints, definitions or the format you expect." className={`${FIELD} resize-none overflow-hidden`} style={field}/>
                          <div className="flex flex-wrap items-center gap-2 mt-4">
                            <button type="button" onClick={() => duplicateTask(taskId)} className={smallBtn} style={{ background: EC.page, color: EC.text }}><PhCopy weight="duotone" className="w-3.5 h-3.5"/>Duplicate</button>
                            <button type="button" onClick={() => { removeAnalystTask(phaseId, taskId); setOpenTask(null); }} className={smallBtn} style={{ background: EC.page, color: EC.text }}><Trash weight="duotone" className="w-3.5 h-3.5"/>Delete</button>
                            <span className="flex-1"/>
                            <button type="button" onClick={() => setOpenTask(null)} className={smallBtn} style={{ background: P.sel, color: P.onSel }}>Done</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-2 mt-3">
                  <button type="button" onClick={() => addTask('analytics')} className={smallBtn} style={{ background: EC.page, color: EC.text }}><PhPlus weight="bold" className="w-3.5 h-3.5"/>Analysis question</button>
                  <button type="button" onClick={() => addTask('sql')} className={smallBtn} style={{ background: EC.page, color: EC.text }}><PhPlus weight="bold" className="w-3.5 h-3.5"/>SQL question</button>
                  <button type="button" onClick={() => generateMetadata(true, phaseId)} disabled={generating || !form.file_url} title={!form.file_url ? 'Add the data first' : 'Suggest questions for this phase from the data'}
                    className={smallBtn} style={{ background: EC.page, color: EC.text }}>
                    {generating ? <CircleNotch weight="bold" className="w-3.5 h-3.5 animate-spin"/> : <Sparkle weight="duotone" className="w-3.5 h-3.5"/>}Suggest questions with AI
                  </button>
                </div>
              </>)}
            </Card>
          </div>
        )}
      </div>
    );
  }

  // -- List ---
  const P = palette(LC);
  // The list reads a dataset's status from is_published, as Published or Draft.
  const rows = datasets.map(d => ({ ...d, status: d.is_published ? 'published' : 'draft' }));
  const term = search.trim().toLowerCase();
  const visible = rows.filter(d => matchesFilters(d, status, term, [d.title, d.category, ...(d.tags ?? [])]));
  const published = rows.filter(d => d.status === 'published').length;
  const sqlOn = rows.filter(d => d.sql_workbench_enabled).length;
  const categories = [...new Set(rows.map(d => d.category).filter(Boolean))] as string[];

  return (
    <div className="space-y-5 pb-12">
      <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
      <PageHeader title="Data playground" sub="Datasets learners explore and practise SQL on." C={LC} actions={<>
        <button type="button" onClick={() => { setImportMsg(null); importRef.current?.click(); }} disabled={importing} className={btnClass} style={btnStyle('sec', LC)}>
          <Upload className="w-4 h-4" />
          {importing ? 'Importing...' : 'Import'}
        </button>
        {datasets.length > 0 && (
          <button type="button" onClick={exportAllDatasets} className={btnClass} style={btnStyle('sec', LC)}>
            <Download className="w-4 h-4" />
            Export all
          </button>
        )}
        <button type="button" onClick={openWhatsApp} title="Set the WhatsApp community link shown on the Data Playground" className={btnClass} style={btnStyle('sec', LC)}>
          <WhatsAppIcon size={16} />
          WhatsApp community
        </button>
        <button type="button" onClick={openCreate} className={btnClass} style={btnStyle('pri', LC)}>
          <Plus className="w-4 h-4" />
          New dataset
        </button>
      </>} />
      {importMsg && (
        <div role={importMsg.ok ? 'status' : 'alert'} className="rounded-2xl px-4 py-3 text-sm"
          style={importMsg.ok ? { background: LC.successBg, color: LC.successText, border: `1px solid ${LC.successBorder}` } : { background: LC.errorBg, color: LC.errorText, border: `1px solid ${LC.errorBorder}` }}>
          {importMsg.text}
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl animate-pulse" style={{ background: LC.card }} />
      ) : datasets.length === 0 ? (
        <Card C={LC} className="px-5 py-16 text-center">
          <p className="text-sm font-semibold" style={{ color: LC.text }}>No datasets yet</p>
          <p className="text-sm mt-1" style={{ color: LC.muted }}>Create your first dataset to share with learners.</p>
        </Card>
      ) : (
        <>
          <Kpis C={LC} items={[
            { label: 'Datasets', n: rows.length, sub: categories.length ? categories.slice(0, 3).join(', ') + (categories.length > 3 ? ` and ${categories.length - 3} more` : '') : 'No categories yet', color: LC.text },
            { label: 'Published', n: published, sub: rows.length - published ? `${rows.length - published} still in draft` : 'No drafts', color: published ? P.good : LC.text },
            { label: 'SQL workbench on', n: sqlOn, sub: 'Learners can query these', color: LC.text },
          ]} />
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={search} onChange={setSearch} placeholder="Search datasets" C={LC} />
            <StatusChips value={status} onChange={setStatus} C={LC} />
          </div>
          {visible.length === 0 ? (
            <Card C={LC} className="px-5 py-12 text-center"><p className="text-sm" style={{ color: LC.muted }}>No datasets match these filters.</p></Card>
          ) : (
            <div className={CARD_GRID}>
              {visible.map(d => {
                const files = normalizeDatasetFiles(d).length;
                const detail = [d.category, d.row_count ? `${d.row_count.toLocaleString()} rows` : '', files ? plural(files, 'file') : ''].filter(Boolean).join(', ');
                return (
                  <ContentCard key={d.id} item={d} cover={d.cover_image_url} Icon={PhDatabase} detail={detail || null} reach={null} C={LC}
                    audienceText={d.sql_workbench_enabled ? 'SQL workbench on' : 'SQL workbench off'}
                    onOpen={() => openEdit(d)}
                    menu={(close) => [
                      { label: 'Edit', sub: 'Overview, dataset, phases', icon: PencilSimple, onClick: () => { close(); openEdit(d); } },
                      { label: d.is_published ? 'Move to draft' : 'Publish', sub: d.is_published ? 'Hide it from learners' : 'Show it to learners', icon: PhEye, onClick: () => { close(); togglePublish(d); } },
                      { label: 'Export', sub: 'Download as a file', icon: DownloadSimple, onClick: () => { close(); exportDataset(d); } },
                      null,
                      { label: 'Delete', sub: 'Asks first', icon: Trash, danger: true, onClick: () => { close(); setConfirmDelete(d); } },
                    ]} />
                );
              })}
            </div>
          )}
        </>
      )}

      {confirmDelete && (
        <ConfirmModal title="Delete dataset?" eyebrow={confirmDelete.title} body="This cannot be undone." action="Delete dataset"
          danger onClose={() => setConfirmDelete(null)} onConfirm={async () => { const d = confirmDelete; setConfirmDelete(null); await deleteDataset(d.id); }} C={LC} />
      )}
      {waOpen && (
        <Modal title="WhatsApp community link" eyebrow="Shown as a Join our community banner on the Data Playground" onClose={() => { if (!waSaving) setWaOpen(false); }} C={LC}>
          <div className="grid gap-3">
            <p className="text-sm" style={{ color: LC.muted }}>Paste your group invite link. Leave it blank to hide the banner.</p>
            <input type="url" value={waLink} onChange={e => setWaLink(e.target.value)} aria-label="WhatsApp community link"
              placeholder={waLoading ? 'Loading...' : 'https://chat.whatsapp.com/...'} disabled={waLoading} className={FIELD} style={fieldStyle(LC)} />
            {waMsg && <p className="text-sm" style={{ color: waMsg.ok ? P.good : P.bad }}>{waMsg.text}</p>}
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
            <button type="button" onClick={() => setWaOpen(false)} disabled={waSaving} className={BUTTON} style={{ background: LC.pill, color: LC.text }}>Cancel</button>
            <button type="button" onClick={saveWhatsApp} disabled={waSaving || waLoading} className={BUTTON} style={{ background: LC.cta, color: LC.ctaText }}>
              {waSaving ? 'Saving...' : 'Save link'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
