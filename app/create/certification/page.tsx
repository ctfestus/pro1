'use client';

// Dedicated, thin certification authoring editor. Intentionally simpler than the course editor:
// no outline/left pane, no course nav, no points UI -- just exam settings + a sortable question
// list. Reuses the shared CourseQuestion shape, QuestionTypePicker, the dashboard theme,
// and the dnd-kit sortable pattern. Persists to /api/certifications.

import { normalizeCoverVideo, type CoverVideo } from '@/lib/course-schema';
import { CoverVideoField } from '@/components/CoverVideoField';
import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2, ChevronDown, ChevronUp, Plus, Loader2, Check, ImagePlus, Upload, FileText, MonitorPlay, Route, Search, X, ArrowUp, ArrowDown } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { uploadToCloudinary } from '@/lib/uploadToCloudinary';
import { uploadToGithub } from '@/lib/uploadToGithub';
import { PlanAccessPicker } from '@/components/PlanAccessPicker';
import { FreeUntilField } from '@/components/FreeUntilField';
import { promotionToSend, type Promotion } from '@/lib/free-promotions';
import { DARK_C, useC, type ThemeColors } from '@/lib/theme';
import { THEME_ACCENT_COLORS, accentColorFor, type ThemeColor } from '@/lib/theme-types';
import { inputCls, labelCls } from '@/components/create/shared';
import { MenuSelect } from '@/components/MenuSelect';
import { ConfirmModal, Tick } from '@/components/dashboard/cohorts/CohortModals';
import { EditorHeader, Sect, SwitchRow } from '@/components/create/EditorKit';
import { itemIssues } from '@/lib/course-validation';
import { FIELD } from '@/components/dashboard/subscriptions/Modal';
import { Switch } from '@/components/dashboard/subscriptions/PlanForm';
import { Card, Pill, btnClass, btnSmClass, btnStyle, palette } from '@/components/dashboard/subscriptions/ui';
import { QuestionTypePicker, TYPE_LABELS, type QuestionTypeOrDownloads } from '@/components/create/QuestionTypePicker';
import { RichTextEditor } from '@/components/RichTextEditor';
import { ImageLibrary } from '@/components/ImageLibrary';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { CompareEditor } from '@/components/create/CompareEditor';
import { compareTables, newCompareQuestion } from '@/lib/compare';
import { newChartFindQuestion, newChartFixQuestion } from '@/lib/chart-questions';
import { ChartBuildEditor, ChartFindEditor, ChartFixEditor } from '@/components/create/ChartQuestionEditor';
import { newChartBuildQuestion } from '@/lib/chart-build';
import type { CourseQuestion, QuestionType, SkillArea, CertificationPrepItem, CertificationType, PlaygroundData, CertificationScenario } from '@/lib/course-schema';

const EXAM_TYPES: QuestionTypeOrDownloads[] = ['multiple_choice', 'fill_blank', 'arrange', 'image', 'image_choice', 'code', 'python_exercise', 'compare', 'chart_fix', 'chart_find', 'chart_build'];

type EditorTab = 'details' | 'design' | 'skills' | 'questions' | 'rules' | 'preparation' | 'publish';

const EDITOR_TABS: { id: EditorTab; label: string }[] = [
  { id: 'details', label: 'Details' },
  { id: 'design', label: 'Design' },
  { id: 'skills', label: 'Skills and cases' },
  { id: 'questions', label: 'Questions' },
  { id: 'rules', label: 'Exam rules' },
  { id: 'preparation', label: 'Preparation' },
  { id: 'publish', label: 'Access and publish' },
];

// Type names in sentence case ("Multiple choice"), whatever casing the shared labels use.
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

const newId = () => { try { return crypto.randomUUID(); } catch { return `q-${Math.random().toString(36).slice(2)}`; } };

function blankQuestion(type: QuestionType): CourseQuestion {
  const base: CourseQuestion = { id: newId(), type, question: '', options: [], correctAnswer: '' };
  switch (type) {
    case 'multiple_choice':
    case 'code':
      return { ...base, options: ['', '', '', ''], correctAnswer: '' };
    case 'image_choice':
      return { ...base, options: ['', '', '', ''], correctAnswer: '', imageUrl: '' };
    case 'image':
      return { ...base, options: ['', ''], optionImages: ['', ''], correctAnswer: '0' };
    case 'arrange':
      return { ...base, options: ['', '', ''], correctAnswer: '' };
    case 'compare':
      return { ...base, ...newCompareQuestion() };
    case 'chart_fix':
      return { ...base, ...newChartFixQuestion() };
    case 'chart_find':
      return { ...base, ...newChartFindQuestion() };
    case 'chart_build':
      return { ...base, ...newChartBuildQuestion() };
    case 'python_exercise':
      return { ...base, pythonStarterCode: '', pythonSolution: '', pythonExpectedOutput: '', pythonHasExpectedOutput: true };
    case 'fill_blank':
    default:
      return base;
  }
}

interface CertState {
  title: string;
  description: string;
  overview: string;
  certType: CertificationType; // 'career' | 'technology'; groups the certifications listing
  slug: string;               // public URL; blank keeps the current/auto-generated one
  coverImage: string;
  coverVideo: CoverVideo | null;
  badgeImageUrl: string;      // awarded on pass; shown on the certificate, report, and badges
  passmark: number;
  timeLimit: number;          // minutes; 0 = untimed
  maxAttempts: number;        // 0 = unlimited
  retakeCooldownHours: number; // min wait after a fail before a retake; 0 = none
  examProtection: boolean;
  cohortIds: string[];
  availableToEveryone: boolean;
  /** Last free day, "YYYY-MM-DD", or empty for no end date. */
  freeUntil: string;
  skillAreas: SkillArea[];
  scenarios: CertificationScenario[];  // case studies (shared stimulus referenced by questions)
  studyGuideUrl: string;
  studyGuideName: string;
  studyGuidePublished: boolean;
  posterUrl: string;
  posterPublished: boolean;
  practiceTestUrl: string;
  prepItems: CertificationPrepItem[];  // published courses / learning paths to complete before the exam
  playgroundData: PlaygroundData;      // shared runnable-playground data reused across question playgrounds
  randomizeQuestions: boolean;         // exam integrity: shuffle question order per attempt
  shuffleOptions: boolean;             // exam integrity: shuffle answer options per attempt
  questionPoolSize: number;            // exam integrity: draw N questions per attempt (0 = all)
  questions: CourseQuestion[];
  practiceQuestions: CourseQuestion[]; // separate practice-only bank (reveals feedback; never the exam)
  theme: string;                       // accent swatch key (THEME_ACCENT_COLORS); blank = the light theme's blue
  customAccent: string;                // custom accent hex; wins over theme
}

const DEFAULTS: CertState = {
  title: '', description: '', overview: '', certType: 'technology', slug: '', coverImage: '', coverVideo: null, badgeImageUrl: '',
  passmark: 70, timeLimit: 30, maxAttempts: 1, retakeCooldownHours: 24, examProtection: true,
  cohortIds: [],
  availableToEveryone: false,
  freeUntil: '',
  skillAreas: [], scenarios: [], studyGuideUrl: '', studyGuideName: '', studyGuidePublished: false,
  posterUrl: '', posterPublished: false, practiceTestUrl: '', prepItems: [], playgroundData: {},
  randomizeQuestions: false, shuffleOptions: false, questionPoolSize: 0,
  questions: [], practiceQuestions: [], theme: '', customAccent: '',
};

function CertificationEditor() {
  const theme = useC();
  // The dashboard theme with the shared blue for buttons and selection controls, like the other editors.
  const C = useMemo(() => ({ ...theme, cta: DARK_C.cta }), [theme]);
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get('id');

  const [state, setState] = useState<CertState>(DEFAULTS);
  const [cohorts, setCohorts] = useState<{ id: string; name: string }[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [expandedPractice, setExpandedPractice] = useState<string | null>(null);
  const [pickingPractice, setPickingPractice] = useState(false);
  // The question whose type is being changed from its type chip, and the one waiting on a delete confirm.
  const [changingType, setChangingType] = useState<{ list: QuestionBank; id: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ list: QuestionBank; id: string; no: number } | null>(null);
  // Shared image library for case-study rich text (Cloudinary + Pexels), opened via RichTextEditor's
  // onRequestImage. One modal serves all scenario editors; the resolver returns the picked URL.
  const [scenarioImgOpen, setScenarioImgOpen] = useState(false);
  const scenarioImgResolver = useRef<((url: string | null) => void) | null>(null);
  const requestScenarioImage = useCallback(() => new Promise<string | null>(resolve => {
    scenarioImgResolver.current = resolve;
    setScenarioImgOpen(true);
  }), []);
  const resolveScenarioImage = useCallback((url: string | null) => {
    scenarioImgResolver.current?.(url);
    scenarioImgResolver.current = null;
    setScenarioImgOpen(false);
  }, []);
  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editorTab, setEditorTab] = useState<EditorTab>('details');
  const [savedStatus, setSavedStatus] = useState<'draft' | 'published'>('draft');
  // Free access as loaded: a save sends it only when it changed here.
  const loadedPromotion = useRef<Promotion | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    supabase.from('cohorts').select('id, name').eq('cohort_kind', 'bootcamp').order('name').then(({ data }) => setCohorts(data ?? []));
  }, []);

  useEffect(() => {
    if (!editId) return;
    supabase.from('certifications').select('*').eq('id', editId).single().then(({ data }) => {
      if (data) {
        setSavedStatus(data.status === 'published' ? 'published' : 'draft');
        loadedPromotion.current = { free: data.available_to_everyone === true, until: data.free_until ?? null };
        setState({
          title: data.title ?? '', description: data.description ?? '', overview: data.overview ?? '', certType: data.cert_type === 'career' ? 'career' : 'technology',
          slug: data.slug ?? '', coverImage: data.cover_image ?? '', coverVideo: normalizeCoverVideo(data.cover_video),
          badgeImageUrl: data.badge_image_url ?? '',
          passmark: data.passmark ?? 70, timeLimit: data.time_limit ?? 0, maxAttempts: data.max_attempts ?? 1,
          retakeCooldownHours: data.retake_cooldown_hours ?? 24,
          examProtection: data.exam_protection !== false, cohortIds: data.cohort_ids ?? [], availableToEveryone: data.available_to_everyone === true, freeUntil: data.free_until ?? '',
          skillAreas: Array.isArray(data.skill_areas) ? data.skill_areas : [],
          scenarios: Array.isArray(data.scenarios) ? data.scenarios : [],
          studyGuideUrl: data.study_guide_url ?? '', studyGuideName: data.study_guide_name ?? '',
          studyGuidePublished: data.study_guide_published === true,
          posterUrl: data.poster_url ?? '', posterPublished: data.poster_published === true,
          practiceTestUrl: data.practice_test_url ?? '',
          prepItems: Array.isArray(data.prep_items)
            ? data.prep_items.filter((p: any) => p?.id && (p?.type === 'course' || p?.type === 'path'))
            : [],
          playgroundData: (data.playground_data && typeof data.playground_data === 'object' && !Array.isArray(data.playground_data)) ? data.playground_data : {},
          randomizeQuestions: data.randomize_questions === true, shuffleOptions: data.shuffle_options === true,
          questionPoolSize: Number(data.question_pool_size) > 0 ? Number(data.question_pool_size) : 0,
          questions: Array.isArray(data.questions) ? data.questions : [],
          practiceQuestions: Array.isArray(data.practice_questions) ? data.practice_questions : [],
          theme: data.theme ?? '', customAccent: data.custom_accent ?? '',
        });
      }
      setLoading(false);
    });
  }, [editId]);

  const update = useCallback((patch: Partial<CertState>) => setState(prev => ({ ...prev, ...patch })), []);
  // Only the bootcamp cohorts listed here; a plan's own cohort is managed by the plan picker.
  const listedCohortCount = state.cohortIds.filter(id => cohorts.some(c => c.id === id)).length;
  const updateQuestion = useCallback((id: string, patch: Partial<CourseQuestion>) => {
    setState(prev => ({ ...prev, questions: prev.questions.map(q => q.id === id ? { ...q, ...patch } : q) }));
  }, []);
  const inputStyle = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };

  // Skill areas: add / rename / remove. Removing a skill also clears it from any question mapped to it.
  const addSkill = () => setState(prev => ({ ...prev, skillAreas: [...prev.skillAreas, { id: newId(), name: '' }] }));
  const setSkill = (id: string, name: string) => setState(prev => ({ ...prev, skillAreas: prev.skillAreas.map(s => s.id === id ? { ...s, name } : s) }));
  const removeSkill = (id: string) => setState(prev => ({
    ...prev,
    skillAreas: prev.skillAreas.filter(s => s.id !== id),
    questions: prev.questions.map(q => q.skillAreaId === id ? { ...q, skillAreaId: undefined } : q),
  }));

  // Case studies: add / edit / remove. Removing a scenario also detaches it from any question (exam or practice).
  const addScenario = () => setState(prev => ({ ...prev, scenarios: [...prev.scenarios, { id: newId(), title: '', content: '' }] }));
  const setScenario = (id: string, patch: Partial<CertificationScenario>) => setState(prev => ({ ...prev, scenarios: prev.scenarios.map(s => s.id === id ? { ...s, ...patch } : s) }));
  const removeScenario = (id: string) => setState(prev => ({
    ...prev,
    scenarios: prev.scenarios.filter(s => s.id !== id),
    questions: prev.questions.map(q => q.scenarioId === id ? { ...q, scenarioId: undefined } : q),
    practiceQuestions: prev.practiceQuestions.map(q => q.scenarioId === id ? { ...q, scenarioId: undefined } : q),
  }));

  const addQuestion = (type: QuestionTypeOrDownloads) => {
    const q = blankQuestion(type as QuestionType);
    setState(prev => ({ ...prev, questions: [...prev.questions, q] }));
    setExpanded(q.id);
    setPicking(false);
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setState(prev => {
      const from = prev.questions.findIndex(q => q.id === active.id);
      const to = prev.questions.findIndex(q => q.id === over.id);
      return from < 0 || to < 0 ? prev : { ...prev, questions: arrayMove(prev.questions, from, to) };
    });
  };

  // Practice-only bank: same authoring as the exam questions, but a separate list.
  const updatePracticeQuestion = useCallback((id: string, patch: Partial<CourseQuestion>) => {
    setState(prev => ({ ...prev, practiceQuestions: prev.practiceQuestions.map(q => q.id === id ? { ...q, ...patch } : q) }));
  }, []);
  const addPracticeQuestion = (type: QuestionTypeOrDownloads) => {
    const q = blankQuestion(type as QuestionType);
    setState(prev => ({ ...prev, practiceQuestions: [...prev.practiceQuestions, q] }));
    setExpandedPractice(q.id);
    setPickingPractice(false);
  };
  const onPracticeDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setState(prev => {
      const from = prev.practiceQuestions.findIndex(q => q.id === active.id);
      const to = prev.practiceQuestions.findIndex(q => q.id === over.id);
      return from < 0 || to < 0 ? prev : { ...prev, practiceQuestions: arrayMove(prev.practiceQuestions, from, to) };
    });
  };

  // A new type starts the type's fields fresh but keeps what the question says and where it sits.
  const changeType = (list: QuestionBank, id: string, type: QuestionType) => setState(prev => ({
    ...prev,
    [list]: prev[list].map(q => q.id !== id || q.type === type ? q : {
      ...blankQuestion(type), id: q.id, question: q.question, section: q.section,
      skillAreaId: q.skillAreaId, scenarioId: q.scenarioId, playground: q.playground,
    }),
  }));
  const removeQuestion = (list: QuestionBank, id: string) => setState(prev => ({ ...prev, [list]: prev[list].filter(q => q.id !== id) }));

  const save = async (status: 'draft' | 'published') => {
    setError('');
    if (!state.title.trim()) { setError('Add a title.'); return; }
    if (!state.questions.length) { setError('Add at least one question.'); return; }
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const body = {
        id: editId || undefined,
        title: state.title,
        description: state.description,
        slug: state.slug.trim() || undefined,
        cohort_ids: state.cohortIds,
        ...promotionToSend({ free: state.availableToEveryone, until: state.freeUntil || null }, editId ? loadedPromotion.current : null),
        status,
        config: {
          overview: state.overview,
          certType: state.certType,
          coverImage: state.coverImage,
          coverVideo: state.coverVideo,
          badgeImageUrl: state.badgeImageUrl || null,
          questions: state.questions,
          passmark: state.passmark,
          timeLimit: state.timeLimit || null,
          maxAttempts: state.maxAttempts,
          retakeCooldownHours: state.retakeCooldownHours,
          examProtection: state.examProtection,
          skillAreas: state.skillAreas,
          scenarios: state.scenarios,
          studyGuideUrl: state.studyGuideUrl,
          studyGuideName: state.studyGuideName,
          studyGuidePublished: state.studyGuidePublished,
          posterUrl: state.posterUrl,
          posterPublished: state.posterPublished,
          practiceTestUrl: state.practiceTestUrl,
          prepItems: state.prepItems,
          playgroundData: state.playgroundData,
          randomizeQuestions: state.randomizeQuestions,
          shuffleOptions: state.shuffleOptions,
          questionPoolSize: state.questionPoolSize,
          practiceQuestions: state.practiceQuestions,
          theme: state.theme || null,
          customAccent: state.customAccent || null,
        },
      };
      const res = await fetch('/api/certifications', {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to save.');
      router.push('/dashboard#certifications');
    } catch (err: any) {
      setError(err?.message || 'Failed to save.');
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center" style={{ background: C.page }}><Loader2 className="w-7 h-7 animate-spin" style={{ color: C.muted }} /></div>;
  }

  const P = palette(C);
  const onSoft = { ...inputStyle, background: C.card };
  const chip = (on: boolean) => (on ? { background: P.sel, color: P.onSel } : { color: C.muted, background: C.pill });
  const questionCount = (id: string) => state.questions.filter(q => q.skillAreaId === id).length;
  const readiness = [
    { label: 'Certification', detail: state.title.trim() || 'Add a name', ready: !!state.title.trim(), tab: 'details' as EditorTab },
    { label: 'Exam questions', detail: `${state.questions.length} graded question${state.questions.length === 1 ? '' : 's'}`, ready: state.questions.length > 0, tab: 'questions' as EditorTab },
    { label: 'Badge', detail: state.badgeImageUrl ? 'Added' : 'Optional, not added', ready: !!state.badgeImageUrl, tab: 'design' as EditorTab },
    { label: 'Preparation', detail: `${state.prepItems.length} course${state.prepItems.length === 1 ? '' : 's'}, ${state.practiceQuestions.length} practice question${state.practiceQuestions.length === 1 ? '' : 's'}`, ready: state.prepItems.length > 0 || state.practiceQuestions.length > 0, tab: 'preparation' as EditorTab },
  ];

  return (
    <div className="min-h-screen pb-12" style={{ background: C.page, color: C.text }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <EditorHeader C={C} back="All certifications" onBack={() => router.push('/dashboard#certifications')}
          title={state.title.trim() || (editId ? 'Edit certification' : 'New certification')}
          pill={savedStatus === 'published' ? <Pill tone="good" dot C={C}>Published</Pill> : <Pill tone="warn" C={C}>Draft</Pill>}
          error={error} onDismissError={() => setError('')}
          actions={<>
            <button type="button" onClick={() => save('draft')} disabled={saving} className={btnClass} style={btnStyle('sec', C)}>
              <Check className="w-4 h-4" /> Save draft
            </button>
            <button type="button" onClick={() => save('published')} disabled={saving} className={btnClass} style={btnStyle('pri', C)}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} {savedStatus === 'published' ? 'Publish changes' : 'Publish'}
            </button>
          </>}>
          <div role="tablist" aria-label="Certification steps" className="inline-flex max-w-full gap-1 p-1 mt-5 rounded-[14px] overflow-x-auto" style={{ background: C.card }}>
            {EDITOR_TABS.map(tab => {
              const active = editorTab === tab.id;
              return (
                <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setEditorTab(tab.id)}
                  className="h-9 px-3 sm:px-4 rounded-[10px] text-[13px] font-semibold whitespace-nowrap"
                  style={active ? { background: P.sel, color: P.onSel } : { color: C.muted }}>
                  {tab.label}
                </button>
              );
            })}
          </div>
        </EditorHeader>

        <Card C={C} className="mt-4">
        {editorTab === 'details' && (<>
          <Sect C={C} title="About the certification" first>
            <div>
              <label className={labelCls} style={{ color: C.muted }}>Name</label>
              <input value={state.title} onChange={e => update({ title: e.target.value })} placeholder="Enter the certification name" className={FIELD} style={inputStyle} />
            </div>
            <div>
              <label className={labelCls} style={{ color: C.muted }}>Short description</label>
              <textarea value={state.description} onChange={e => update({ description: e.target.value })} placeholder="Shown before the exam starts" rows={3} className={FIELD} style={inputStyle} />
            </div>
            <div>
              <span className={labelCls} style={{ color: C.muted }}>Overview</span>
              <RichTextEditor value={state.overview} onChange={html => update({ overview: html })} bgOverride={C.card}
                placeholder="What the certification covers, who it is for, and what passing it proves." />
              <p className="text-xs mt-2" style={{ color: C.muted }}>Shown as the first section on the certification page.</p>
            </div>
            <div>
              <span className={labelCls} style={{ color: C.muted }}>Type</span>
              <div className="flex flex-wrap gap-2">
                {(['career', 'technology'] as const).map(tp => (
                  <button key={tp} type="button" aria-pressed={state.certType === tp} onClick={() => update({ certType: tp })}
                    className="h-8 px-3 rounded-full text-xs font-semibold" style={chip(state.certType === tp)}>
                    {tp === 'career' ? 'Career' : 'Technology'}
                  </button>
                ))}
              </div>
              <p className="text-xs mt-2" style={{ color: C.muted }}>Groups it on the certifications page.</p>
            </div>
            <div>
              <label className={labelCls} style={{ color: C.muted }}>Public link</label>
              <div className="field-shell flex items-center gap-2 px-3 py-3 rounded-[10px]" style={inputStyle}>
                <span className="text-sm" style={{ color: C.faint }}>/</span>
                <input value={state.slug} onChange={e => update({ slug: e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') })}
                  placeholder="auto-generated" className="flex-1 bg-transparent text-sm outline-none" style={{ color: C.text }} />
              </div>
              <p className="text-xs mt-2" style={{ color: C.muted }}>The link learners open. Leave blank to keep the current one.</p>
            </div>
          </Sect>
        </>)}

        {editorTab === 'design' && (<>
          <Sect C={C} title="Cover and badge" first>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className={labelCls} style={{ color: C.muted }}>Cover image</span>
                <ImagePickerField C={C} value={state.coverImage} onChange={url => update({ coverImage: url })} folder="certification-covers" placeholder="Select or upload a cover" />
              </div>
              <div>
                <span className={labelCls} style={{ color: C.muted }}>Badge</span>
                <ImagePickerField C={C} value={state.badgeImageUrl} onChange={url => update({ badgeImageUrl: url })} folder="certification-badges" placeholder="Select or upload a badge" contain />
                <p className="text-xs mt-2" style={{ color: C.muted }}>Awarded on pass; shown on the report and in badges.</p>
              </div>
            </div>
            <div className="mt-5 pt-5" style={{ borderTop: `1px solid ${C.divider}` }}>
              <CoverVideoField value={state.coverVideo} onChange={coverVideo => update({ coverVideo })} noun="certification" />
            </div>
          </Sect>
          <Sect C={C} title="Accent colour">
            <AccentPicker C={C} theme={state.theme} customAccent={state.customAccent} onChange={update} />
          </Sect>
        </>)}

        {editorTab === 'skills' && (<>
          <Sect C={C} title="Skill areas" first>
            <p className="text-xs -mt-2" style={{ color: C.muted }}>The skills the exam assesses. Each question is linked to one.</p>
            {state.skillAreas.map((s, i) => (
              <div key={s.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: C.page }}>
                <span className="w-7 h-7 rounded-full grid place-items-center text-xs font-bold flex-shrink-0" style={{ background: P.sel, color: P.onSel }}>{i + 1}</span>
                <input value={s.name} onChange={e => setSkill(s.id, e.target.value)} placeholder={`Skill area ${i + 1}`} aria-label={`Skill area ${i + 1}`} className={`${FIELD} flex-1`} style={onSoft} />
                <span className="text-xs flex-shrink-0 hidden sm:block" style={{ color: C.muted }}>{questionCount(s.id)} question{questionCount(s.id) === 1 ? '' : 's'}</span>
                <button type="button" onClick={() => removeSkill(s.id)} aria-label="Remove skill area" className="w-8 h-8 rounded-[10px] grid place-items-center flex-shrink-0" style={{ background: P.badSoft, color: P.bad }}><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <div><button type="button" onClick={addSkill} className={btnSmClass} style={btnStyle('sec', C)}><Plus className="w-3.5 h-3.5" /> Add skill area</button></div>
          </Sect>
          <Sect C={C} title="Case studies">
            <p className="text-xs -mt-2" style={{ color: C.muted }}>A shared scenario that several questions build on. Learners see it beside each attached question.</p>
            {state.scenarios.length === 0 && <p className="rounded-xl px-4 py-5 text-center text-[13px]" style={{ border: `2px dashed ${C.divider}`, color: C.muted }}>No case studies yet</p>}
            {state.scenarios.map((s, i) => (
              <div key={s.id} className="rounded-xl p-3 space-y-2" style={{ background: C.page }}>
                <div className="flex items-center gap-2">
                  <input value={s.title} onChange={e => setScenario(s.id, { title: e.target.value })} placeholder={`Case study ${i + 1} title`} aria-label="Case study title" className={FIELD} style={onSoft} />
                  <button type="button" onClick={() => removeScenario(s.id)} aria-label="Remove case study" className="w-8 h-8 rounded-[10px] grid place-items-center flex-shrink-0" style={{ background: P.badSoft, color: P.bad }}><Trash2 className="w-4 h-4" /></button>
                </div>
                <RichTextEditor value={s.content} onChange={html => setScenario(s.id, { content: html })} bgOverride={C.card}
                  placeholder="The scenario shown to the learner. Use the toolbar for images, quotes, tables and lists."
                  onRequestImage={requestScenarioImage} />
              </div>
            ))}
            <div><button type="button" onClick={addScenario} className={btnSmClass} style={btnStyle('sec', C)}><Plus className="w-3.5 h-3.5" /> Add case study</button></div>
          </Sect>
          <Sect C={C} title="Datasets">
            <SharedPlaygroundField C={C} inputStyle={inputStyle} value={state.playgroundData} onChange={pd => update({ playgroundData: pd })} />
          </Sect>
        </>)}

        {editorTab === 'questions' && (<>
          <Sect C={C} title="Exam questions" first>
            <p className="text-xs -mt-2" style={{ color: C.muted }}>Questions in the scored exam. Drag to reorder.</p>
            <QuestionList C={C} questions={state.questions} sensors={sensors} onDragEnd={onDragEnd}
              expandedId={expanded} onToggle={id => setExpanded(expanded === id ? null : id)}
              cardProps={{ skillAreas: state.skillAreas, scenarios: state.scenarios, sharedData: state.playgroundData }}
              onUpdate={updateQuestion} onChangeType={id => setChangingType({ list: 'questions', id })}
              onDelete={(id, no) => setPendingDelete({ list: 'questions', id, no })}
              onAdd={() => setPicking(true)} addLabel="Add question" />
          </Sect>
        </>)}

        {editorTab === 'rules' && (<>
          <Sect C={C} title="Scoring and time" first>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumField C={C} label="Pass mark (%)" value={state.passmark} min={0} max={100} onChange={v => update({ passmark: v })} />
              <NumField C={C} label="Time limit (minutes, 0 for none)" value={state.timeLimit} min={0} max={600} onChange={v => update({ timeLimit: v })} />
              <NumField C={C} label="Attempts (0 for unlimited)" value={state.maxAttempts} min={0} max={20} onChange={v => update({ maxAttempts: v })} />
              <NumField C={C} label="Wait before a retake (hours, 0 for none)" value={state.retakeCooldownHours} min={0} max={720} onChange={v => update({ retakeCooldownHours: v })} />
            </div>
          </Sect>
          <Sect C={C} title="Exam integrity">
            <SwitchRow C={C} title="Exam protection" sub="Blocks copy and paste and right-click, asks for full screen and logs tab switches." on={state.examProtection} onChange={v => update({ examProtection: v })} />
            <div className="pt-4" style={{ borderTop: `1px solid ${C.divider}` }}>
              <SwitchRow C={C} title="Randomise question order" sub="Each attempt gets the questions in a new order." on={state.randomizeQuestions} onChange={v => update({ randomizeQuestions: v })} />
            </div>
            <div className="pt-4" style={{ borderTop: `1px solid ${C.divider}` }}>
              <SwitchRow C={C} title="Shuffle answer options" sub="So answers cannot be shared as easily." on={state.shuffleOptions} onChange={v => update({ shuffleOptions: v })} />
            </div>
            <div className="pt-4" style={{ borderTop: `1px solid ${C.divider}` }}>
              <NumField C={C} label={`Questions per attempt (0 for all${state.questions.length ? `; ${state.questions.length} in the bank` : ''})`}
                value={state.questionPoolSize} min={0} max={Math.max(0, state.questions.length)} onChange={v => update({ questionPoolSize: v })} />
            </div>
          </Sect>
        </>)}

        {/* Everything a learner uses to get ready: required learning, the practice bank (never the graded exam) and downloads. */}
        {editorTab === 'preparation' && (<>
          <Sect C={C} title="Required courses and paths" first>
            <PrepItemsField C={C} value={state.prepItems} onChange={items => update({ prepItems: items })} />
          </Sect>
          <Sect C={C} title="Practice questions">
            <p className="text-xs -mt-2" style={{ color: C.muted }}>Learners see the right answers and explanations after practising. These never appear in the exam; leave it empty to hide Practice.</p>
            <QuestionList C={C} questions={state.practiceQuestions} sensors={sensors} onDragEnd={onPracticeDragEnd}
              expandedId={expandedPractice} onToggle={id => setExpandedPractice(expandedPractice === id ? null : id)}
              cardProps={{ skillAreas: state.skillAreas, scenarios: state.scenarios, sharedData: state.playgroundData }}
              onUpdate={updatePracticeQuestion} onChangeType={id => setChangingType({ list: 'practiceQuestions', id })}
              onDelete={(id, no) => setPendingDelete({ list: 'practiceQuestions', id, no })}
              onAdd={() => setPickingPractice(true)} addLabel="Add practice question" empty="No practice questions yet" />
          </Sect>
          <Sect C={C} title="Practice test">
            <div>
              <label className={labelCls} style={{ color: C.muted }}>Link</label>
              <input value={state.practiceTestUrl} onChange={e => update({ practiceTestUrl: e.target.value })} placeholder="https://" className={FIELD} style={inputStyle} />
              <p className="text-xs mt-2" style={{ color: C.muted }}>Learners can open it from the certification before the exam.</p>
            </div>
          </Sect>
          <Sect C={C} title="Study guide">
            <StudyGuideField C={C} url={state.studyGuideUrl} name={state.studyGuideName} published={state.studyGuidePublished}
              onChange={(url, name) => update({ studyGuideUrl: url, studyGuideName: name, ...(url ? {} : { studyGuidePublished: false }) })}
              onPublish={v => update({ studyGuidePublished: v })} />
          </Sect>
          <Sect C={C} title="Poster">
            <PosterField C={C} url={state.posterUrl} published={state.posterPublished}
              onChange={url => update({ posterUrl: url, ...(url ? {} : { posterPublished: false }) })}
              onPublish={v => update({ posterPublished: v })} />
          </Sect>
        </>)}

        {editorTab === 'publish' && (<>
          <Sect C={C} title="Who can take it" first aside={state.availableToEveryone ? 'Everyone' : `${listedCohortCount} cohort${listedCohortCount === 1 ? '' : 's'}`}>
            <SwitchRow C={C} title="Available to everyone" sub="Anyone with an account can take it. Cohorts and plans keep their access when this is turned off." on={state.availableToEveryone}
              onChange={v => update({ availableToEveryone: v, ...(v ? {} : { freeUntil: '' }) })} />
            {state.availableToEveryone && <FreeUntilField value={state.freeUntil} onChange={freeUntil => update({ freeUntil })} C={C} />}
            {cohorts.length === 0 ? (
              <p className="text-sm" style={{ color: C.muted }}>No bootcamp cohorts yet.</p>
            ) : (
              <div>
                {cohorts.map((c, i) => {
                  const on = state.cohortIds.includes(c.id);
                  return (
                    <button key={c.id} type="button" role="checkbox" aria-checked={on}
                      onClick={() => update({ cohortIds: on ? state.cohortIds.filter(x => x !== c.id) : [...state.cohortIds, c.id] })}
                      className="w-full flex items-center gap-3 px-1 py-3 text-left text-sm font-semibold" style={{ color: C.text, borderTop: i ? `1px solid ${C.divider}` : undefined }}>
                      <Tick on={on} C={C} />{c.name}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="pt-4" style={{ borderTop: `1px solid ${C.divider}` }}>
              <PlanAccessPicker contentTable="certifications" contentId={editId} />
            </div>
          </Sect>
          <Sect C={C} title="Status">
            <div>
              {savedStatus === 'published' ? <Pill tone="good" dot C={C}>Published</Pill> : <Pill tone="warn" C={C}>Draft</Pill>}
              <p className="text-sm mt-1.5" style={{ color: C.muted }}>{savedStatus === 'published' ? 'Learners it is given to can take the exam.' : 'Learners cannot see it yet.'}</p>
            </div>
          </Sect>
          <Sect C={C} title="Ready to publish">
            <div>
              {readiness.map((item, i) => (
                <div key={item.label} className="flex items-center gap-3 py-2.5 px-0.5" style={i ? { borderTop: `1px solid ${C.divider}` } : undefined}>
                  <span className="w-5 h-5 rounded-full grid place-items-center flex-shrink-0" style={item.ready ? { background: P.good, color: '#fff' } : { boxShadow: `inset 0 0 0 2px ${C.faint}` }}>
                    {item.ready && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold" style={{ color: C.text }}>{item.label}</span>
                    <span className="block truncate text-xs" style={{ color: C.muted }}>{item.detail}</span>
                  </span>
                  {!item.ready && <button type="button" onClick={() => setEditorTab(item.tab)} className={btnSmClass} style={btnStyle('sec', C)}>Add</button>}
                </div>
              ))}
            </div>
          </Sect>
        </>)}
        </Card>
      </div>

      {picking && (
        <QuestionTypePicker allowedTypes={EXAM_TYPES} includeDownloads={false}
          onSelect={(type) => addQuestion(type)} onClose={() => setPicking(false)} />
      )}
      {pickingPractice && (
        <QuestionTypePicker allowedTypes={EXAM_TYPES} includeDownloads={false}
          onSelect={(type) => addPracticeQuestion(type)} onClose={() => setPickingPractice(false)} />
      )}
      {changingType && (
        <QuestionTypePicker allowedTypes={EXAM_TYPES} includeDownloads={false}
          onSelect={(type) => { changeType(changingType.list, changingType.id, type as QuestionType); setChangingType(null); }}
          onClose={() => setChangingType(null)} />
      )}
      {pendingDelete && (
        <ConfirmModal C={C} danger title={`Delete Q${pendingDelete.no}?`} action="Delete question"
          body={`It will be removed from the ${pendingDelete.list === 'questions' ? 'exam' : 'practice questions'}.`}
          onConfirm={() => { removeQuestion(pendingDelete.list, pendingDelete.id); setPendingDelete(null); }}
          onClose={() => setPendingDelete(null)} />
      )}
      {scenarioImgOpen && (
        <ImageLibrary uploadFolder="certification-scenarios" initialFolder="certification-scenarios"
          onSelect={(url) => resolveScenarioImage(url)} onClose={() => resolveScenarioImage(null)} />
      )}
    </div>
  );
}

function NumField({ C, label, value, min, max, onChange }: { C: any; label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className={labelCls} style={{ color: C.muted }}>{label}</label>
      <input type="number" min={min} max={max} value={value}
        onChange={e => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
        className={FIELD} style={{ background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text }} />
    </div>
  );
}

// Cover / badge picker: surfaces the shared Cloudinary image gallery (pick an existing image or
// upload a new one) and shows a preview of what's attached. `contain` fits badges without cropping.
function ImagePickerField({ C, value, onChange, folder, placeholder, contain }: {
  C: any; value: string; onChange: (url: string) => void; folder: string; placeholder: string; contain?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {value ? (
        <div className="relative w-full h-28 rounded-xl overflow-hidden group" style={{ border: `1px solid ${C.inputBorder}`, background: C.input }}>
          <img src={value} alt="" className="w-full h-full" style={{ objectFit: contain ? 'contain' : 'cover' }} onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2" style={{ background: 'rgba(0,0,0,0.5)' }}>
            <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.92)', color: '#111' }}><ImagePlus className="w-3.5 h-3.5" /> Change</button>
            <button type="button" onClick={() => onChange('')} className="flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.85)', color: '#dc2626' }}><Trash2 className="w-3.5 h-3.5" /> Remove</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="block w-full">
          <div className="w-full rounded-xl px-3 py-6 flex flex-col items-center justify-center gap-2 transition-colors hover:opacity-80" style={{ background: C.input, border: `1.5px dashed ${C.inputBorder}` }}>
            <ImagePlus className="w-5 h-5" style={{ color: C.faint }} />
            <span className="text-xs" style={{ color: C.faint }}>{placeholder}</span>
          </div>
        </button>
      )}
      {open && (
        <ImageLibrary uploadFolder={folder} initialFolder={folder} onSelect={v => onChange(v)} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

// Courses / learning paths a learner completes before the exam. These render on the certification
// overview's "Required preparation" section as landing-page-style cards with hover previews. Instructors
// pick from PUBLISHED courses and learning paths (the same public views the landing page reads);
// only ids + type are stored, so details resolve fresh at render time and unpublished items drop out.
type PrepOption = { id: string; title: string; coverImage: string; type: 'course' | 'path' };

function PrepItemsField({ C, value, onChange }: {
  C: any; value: CertificationPrepItem[]; onChange: (items: CertificationPrepItem[]) => void;
}) {
  const [options, setOptions] = useState<PrepOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    Promise.all([
      supabase.from('published_courses').select('id,title,cover_image').limit(200),
      supabase.from('published_learning_paths').select('id,title,cover_image').limit(200),
    ]).then(([c, lp]) => {
      const courses: PrepOption[] = (c.data ?? []).map((r: any) => ({ id: r.id, title: r.title, coverImage: r.cover_image ?? '', type: 'course' as const }));
      const paths: PrepOption[] = (lp.data ?? []).map((r: any) => ({ id: r.id, title: r.title, coverImage: r.cover_image ?? '', type: 'path' as const }));
      setOptions([...courses, ...paths]);
      setLoading(false);
    });
  }, []);

  const byId = useMemo(() => {
    const m: Record<string, PrepOption> = {};
    options.forEach(o => { m[o.id] = o; });
    return m;
  }, [options]);

  const isSelected = (o: PrepOption) => value.some(v => v.id === o.id && v.type === o.type);
  const toggle = (o: PrepOption) => onChange(
    isSelected(o) ? value.filter(v => !(v.id === o.id && v.type === o.type)) : [...value, { id: o.id, type: o.type }],
  );
  const remove = (p: CertificationPrepItem) => onChange(value.filter(v => !(v.id === p.id && v.type === p.type)));

  const q = query.trim().toLowerCase();
  const filtered = q ? options.filter(o => o.title.toLowerCase().includes(q)) : options;

  const Thumb = ({ o, size }: { o?: PrepOption; size: number }) => (
    <div className="rounded-md overflow-hidden flex-shrink-0 flex items-center justify-center" style={{ width: size, height: size, background: C.pill }}>
      {o?.coverImage
        ? <img src={resolveCoverUrl(o.coverImage)} alt="" className="w-full h-full object-cover" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />
        : (o?.type === 'path' ? <Route className="w-4 h-4" style={{ color: C.faint }} /> : <MonitorPlay className="w-4 h-4" style={{ color: C.faint }} />)}
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs -mt-2" style={{ color: C.muted }}>Attach the courses or learning paths that build the skills for this certification. They appear on the certification page under Required preparation.</p>
      </div>

      {value.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {value.map(p => {
            const o = byId[p.id];
            return (
              <div key={`${p.type}:${p.id}`} className="flex items-center gap-3 p-2 rounded-lg" style={{ background: C.pill }}>
                <Thumb o={o ?? (p as any)} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate" style={{ color: C.text }}>{o?.title ?? (loading ? 'Loading...' : 'No longer published')}</p>
                  <p className="text-xs" style={{ color: C.faint }}>{p.type === 'path' ? 'Learning path' : 'Course'}</p>
                </div>
                <button type="button" onClick={() => remove(p)} style={{ color: C.faint }} aria-label="Remove"><X className="w-4 h-4" /></button>
              </div>
            );
          })}
        </div>
      )}

      <div><button type="button" onClick={() => setOpen(o => !o)} className={btnSmClass} style={btnStyle('sec', C)}>
        <Plus className="w-3.5 h-3.5" /> Add courses or learning paths
      </button></div>

      {open && (
        <div className="pt-3 space-y-2" style={{ borderTop: `1px solid ${C.divider}` }}>
          <div className="flex items-center gap-2 px-3 py-3 rounded-lg" style={{ background: C.input, border: `1px solid ${C.inputBorder}` }}>
            <Search className="w-3.5 h-3.5 flex-shrink-0" style={{ color: C.faint }} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search courses and paths" className="flex-1 bg-transparent text-sm outline-none" style={{ color: C.text }} />
          </div>
          <div className="max-h-64 overflow-y-auto space-y-1">
            {loading ? <p className="text-xs p-2" style={{ color: C.faint }}>Loading...</p>
              : filtered.length === 0 ? <p className="text-xs p-2" style={{ color: C.faint }}>No published courses or paths found.</p>
              : filtered.map(o => {
                const on = isSelected(o);
                return (
                  <button type="button" key={`${o.type}:${o.id}`} onClick={() => toggle(o)} className="w-full flex items-center gap-3 p-2 rounded-md text-left" style={{ background: on ? C.pill : 'transparent' }}>
                    <Thumb o={o} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate" style={{ color: C.text }}>{o.title}</p>
                      <p className="text-xs" style={{ color: C.faint }}>{o.type === 'path' ? 'Learning path' : 'Course'}</p>
                    </div>
                    <span className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0" style={{ background: on ? C.cta : 'transparent', border: on ? 'none' : `1.5px solid ${C.inputBorder}` }}>
                      {on && <Check className="w-3 h-3" style={{ color: '#fff' }} />}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}

// Derive a readable name from a pasted URL (the filename, or a generic fallback).
function nameFromUrl(u: string): string {
  try {
    const last = decodeURIComponent(new URL(u).pathname.split('/').filter(Boolean).pop() ?? '');
    return last && /\.[a-z0-9]{2,4}$/i.test(last) ? last : 'Study guide';
  } catch { return 'Study guide'; }
}

// Study guide: upload a PDF (via the shared /api/upload Cloudinary path) OR paste a link to an
// externally hosted PDF. Preview + publish to learners.
function StudyGuideField({ C, url, name, published, onChange, onPublish }: {
  C: any; url: string; name: string; published: boolean; onChange: (url: string, name: string) => void; onPublish: (v: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const inputStyle = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadToCloudinary(file, 'certification-guides');
      // Cloudinary serves PDFs as an `image` resource; the f_auto,q_auto transform the upload route
      // adds rasterizes it to a single page. Strip it so the full multi-page PDF is delivered.
      onChange(uploaded.replace('/upload/f_auto,q_auto/', '/upload/'), file.name);
    }
    catch { window.alert('Upload failed. Try again.'); }
    finally { setBusy(false); }
  };
  const addLink = () => { const u = link.trim(); if (u) { onChange(u, nameFromUrl(u)); setLink(''); } };
  return (
    <div>
      {url ? (
        <div className="flex items-center gap-3 flex-wrap text-sm">
          <span className="flex items-center gap-2 min-w-0" style={{ color: C.text }}>
            <FileText className="w-4 h-4 flex-shrink-0" style={{ color: C.muted }} /><span className="truncate" style={{ maxWidth: 220 }}>{name || 'Study guide.pdf'}</span>
          </span>
          <a href={url} target="_blank" rel="noreferrer" className={btnSmClass} style={btnStyle('sec', C)}>Preview</a>
          <label className={`${btnSmClass} cursor-pointer`} style={btnStyle('sec', C)}>{busy ? 'Uploading...' : 'Replace'}<input type="file" accept="application/pdf,.pdf" className="hidden" onChange={upload} /></label>
          <button type="button" onClick={() => onChange('', '')} className={btnSmClass} style={btnStyle('sec', C)}>Remove</button>
        </div>
      ) : (
        <div className="space-y-2">
          <label className={`${btnClass} cursor-pointer w-fit`} style={btnStyle('sec', C)}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>Upload PDF</span>
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={upload} />
          </label>
          <div className="flex items-center gap-2">
            <input value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }}
              placeholder="or paste a link to a PDF (https://...)" className={FIELD} style={inputStyle} />
            <button type="button" onClick={addLink} disabled={!link.trim()} className={`${btnClass} flex-shrink-0`} style={btnStyle('sec', C)}>Add</button>
          </div>
        </div>
      )}
      {url && (
        <div className="flex items-center justify-between mt-3">
          <span className="text-sm" style={{ color: C.text }}>Published (learners can view or download it)</span>
          <Switch on={published} onChange={onPublish} label="Publish the study guide" C={C} />
        </div>
      )}
    </div>
  );
}

// Certification poster: upload an image, preview, and publish to learners.
function PosterField({ C, url, published, onChange, onPublish }: {
  C: any; url: string; published: boolean; onChange: (url: string) => void; onPublish: (v: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { onChange(await uploadToCloudinary(file, 'certification-posters')); }
    catch { window.alert('Upload failed. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <div className="flex items-center gap-3">
        <div style={{ width: 92, height: 120, borderRadius: 8, background: C.input, border: `1px solid ${C.inputBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" style={{ color: C.faint }} />
            : url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <ImagePlus className="w-5 h-5" style={{ color: C.faint }} />}
        </div>
        <div className="space-y-2">
          <label className={`${btnSmClass} cursor-pointer w-fit`} style={btnStyle('sec', C)}>
            <Upload className="w-3.5 h-3.5" /> {url ? 'Replace' : 'Upload'}
            <input type="file" accept="image/*" className="hidden" onChange={upload} />
          </label>
          {url && <a href={url} target="_blank" rel="noreferrer" className={`${btnSmClass} w-fit`} style={btnStyle('sec', C)}>Preview</a>}
          {url && <button type="button" onClick={() => onChange('')} className={`${btnSmClass} w-fit`} style={btnStyle('sec', C)}>Remove</button>}
        </div>
      </div>
      {url && (
        <div className="flex items-center justify-between mt-3">
          <span className="text-sm" style={{ color: C.text }}>Published (visible to learners)</span>
          <Switch on={published} onChange={onPublish} label="Publish the poster" C={C} />
        </div>
      )}
    </div>
  );
}

type QuestionBank = 'questions' | 'practiceQuestions';

// Amber for a question or option that still needs something, as in the course editor.
const NEEDS_BG = 'rgba(217,119,6,0.12)';
const NEEDS_TEXT = '#b45309';

// A sortable list of question cards on a grey band, with its Add button underneath.
function QuestionList({ C, questions, sensors, onDragEnd, expandedId, onToggle, cardProps, onUpdate, onChangeType, onDelete, onAdd, addLabel, empty }: {
  C: ThemeColors; questions: CourseQuestion[]; sensors: ReturnType<typeof useSensors>; onDragEnd: (e: DragEndEvent) => void;
  expandedId: string | null; onToggle: (id: string) => void;
  cardProps: { skillAreas: SkillArea[]; scenarios: CertificationScenario[]; sharedData: PlaygroundData };
  onUpdate: (id: string, patch: Partial<CourseQuestion>) => void; onChangeType: (id: string) => void; onDelete: (id: string, no: number) => void;
  onAdd: () => void; addLabel: string; empty?: string;
}) {
  return (
    <>
      {questions.length === 0 && empty && <p className="rounded-xl px-4 py-5 text-center text-[13px]" style={{ border: `2px dashed ${C.divider}`, color: C.muted }}>{empty}</p>}
      {questions.length > 0 && (
        <div className="rounded-2xl p-2 sm:p-3 min-w-0" style={{ background: C.page }}>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={questions.map(q => q.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {questions.map((q, i) => (
                  <QuestionCard key={q.id} q={q} no={i + 1} C={C} {...cardProps}
                    expanded={expandedId === q.id} onToggle={() => onToggle(q.id)}
                    onUpdate={patch => onUpdate(q.id, patch)} onChangeType={() => onChangeType(q.id)} onDelete={() => onDelete(q.id, i + 1)} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}
      <div><button type="button" onClick={onAdd} className={btnSmClass} style={btnStyle('sec', C)}><Plus className="w-3.5 h-3.5" /> {addLabel}</button></div>
    </>
  );
}

// ---- One sortable question card with per-type fields, laid out like the course editor's ----
function QuestionCard({ q, no, C, skillAreas, scenarios, sharedData, expanded, onToggle, onUpdate, onChangeType, onDelete }: {
  q: CourseQuestion; no: number; C: ThemeColors; skillAreas: SkillArea[]; scenarios: CertificationScenario[]; sharedData: PlaygroundData;
  expanded: boolean; onToggle: () => void; onUpdate: (patch: Partial<CourseQuestion>) => void; onChangeType: () => void; onDelete: () => void;
}) {
  const hasSharedData = hasPlaygroundData(sharedData);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: q.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  const type = (q.type ?? 'multiple_choice') as QuestionType;
  const inputStyle = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  const text = (q.question ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  // The course check reads one correct answer; a multiple-answer question keeps several.
  const issue = itemIssues(q, no).find(i => !(i.flag === 'No correct answer' && q.multiSelect && q.correctAnswer));

  return (
    <div ref={setNodeRef} style={{ ...style, background: C.card }} className="group rounded-xl overflow-hidden min-w-0">
      <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: expanded ? `1px solid ${C.divider}` : 'none' }}>
        <button type="button" aria-label="Drag to reorder" className="cursor-grab active:cursor-grabbing touch-none flex-shrink-0 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
          style={{ color: C.faint }} {...attributes} {...listeners}><GripVertical className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={onToggle} className="flex-1 text-left min-w-0">
          <span className="text-sm truncate block" style={{ color: text ? C.text : C.faint }}>
            <span className="font-semibold mr-1" style={{ color: C.faint }}>Q{no}</span>{text || 'No question text yet'}
          </span>
        </button>
        <div className="flex items-center gap-2 flex-shrink-0">
          {issue && <span className="hidden sm:inline text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: NEEDS_BG, color: NEEDS_TEXT }}>{issue.flag}</span>}
          <button type="button" onClick={onChangeType} aria-label="Change question type"
            className="flex items-center gap-1 text-[11px] font-semibold rounded-lg px-2 py-1 whitespace-nowrap transition-opacity hover:opacity-70"
            style={{ background: C.card, border: `1px solid ${C.inputBorder}`, color: C.muted }}>
            {sentence(TYPE_LABELS[type])}<ChevronDown className="w-3 h-3 flex-shrink-0" />
          </button>
          <button type="button" onClick={onToggle} aria-label={expanded ? 'Close question' : 'Open question'} className="p-1" style={{ color: C.faint }}>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-4 min-w-0">
          <div>
            <label className={labelCls} style={{ color: C.muted }}>Question</label>
            <RichTextEditor value={q.question} onChange={html => onUpdate({ question: html })}
              placeholder="Ask the question. Use the toolbar for bold, lists, code, links, and images."
              onImageUpload={(file) => uploadToCloudinary(file, 'certification-prompts')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls} style={{ color: C.muted }}>Section</label>
              <MenuSelect field label="Section" C={C} value={q.section ?? 'technical'} onChange={v => onUpdate({ section: v })}
                options={[{ value: 'technical', label: 'Technical' }, { value: 'practical', label: 'Practical or case study' }]} />
            </div>
            {skillAreas.length > 0 && (
              <div>
                <label className={labelCls} style={{ color: C.muted }}>Skill area</label>
                <MenuSelect field label="Skill area" C={C} value={q.skillAreaId ?? ''} onChange={v => onUpdate({ skillAreaId: v || undefined })}
                  options={[{ value: '', label: 'No skill area' }, ...skillAreas.map(s => ({ value: s.id, label: s.name.trim() || 'Untitled skill' }))]} />
              </div>
            )}
            {scenarios.length > 0 && (
              <div>
                <label className={labelCls} style={{ color: C.muted }}>Case study</label>
                <MenuSelect field label="Case study" C={C} value={q.scenarioId ?? ''} onChange={v => onUpdate({ scenarioId: v || undefined })}
                  options={[{ value: '', label: 'No case study' }, ...scenarios.map((s, i) => ({ value: s.id, label: s.title.trim() || `Case study ${i + 1}` }))]} />
              </div>
            )}
          </div>
          <TypeFields q={q} type={type} C={C} inputStyle={inputStyle} onUpdate={onUpdate} sharedData={hasSharedData ? sharedData : undefined} />
          <PlaygroundEditor q={q} C={C} inputStyle={inputStyle} hasSharedData={hasSharedData} onUpdate={onUpdate} />
          {/* Delete sits with the content it removes, and asks first. */}
          <div className="flex justify-end">
            <button type="button" onClick={onDelete} className={btnSmClass} style={btnStyle('danger', C)}><Trash2 className="w-3.5 h-3.5" /> Delete question</button>
          </div>
        </div>
      )}
    </div>
  );
}

// True when the certification has any shared playground data defined.
function hasPlaygroundData(pd: PlaygroundData): boolean {
  return !!(pd.sqlTables?.length || pd.pythonDatasets?.length || pd.setupSql?.trim() || pd.setupPython?.trim());
}

// Editable list of SQL tables (a CSV per table). Reused by the per-question playground and the
// certification-wide shared-data editor, so the upload flow lives in exactly one place.
function SqlTablesEditor({ C, inputStyle, tables, onChange }: {
  C: any; inputStyle: any; tables: NonNullable<PlaygroundData['sqlTables']>; onChange: (tables: NonNullable<PlaygroundData['sqlTables']>) => void;
}) {
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const setTable = (i: number, patch: any) => onChange(tables.map((tb, k) => (k === i ? { ...tb, ...patch } : tb)));
  const uploadCsv = async (i: number, file: File) => {
    setUploadingIdx(i);
    try {
      const { url } = await uploadToGithub(file, 'sql-datasets');
      setTable(i, { fileName: file.name, fileUrl: url, csvUrl: url, seedSql: undefined });
    } catch { window.alert('Upload failed. Try again.'); }
    finally { setUploadingIdx(null); }
  };
  return (
    <div>
      <label className={labelCls} style={{ color: C.muted }}>Tables (upload a CSV per table)</label>
      <div className="space-y-2">
        {tables.map((tbl, i) => (
          <div key={tbl.id ?? i} className="flex items-center gap-2">
            <input value={tbl.tableName} onChange={e => setTable(i, { tableName: e.target.value })} placeholder="table_name" className={inputCls} style={inputStyle} />
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-xs flex-shrink-0" style={{ background: C.input, border: `1px solid ${C.inputBorder}`, color: C.muted, maxWidth: 160 }}>
              {uploadingIdx === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="truncate">{tbl.fileName || 'CSV'}</span>
              <input type="file" accept=".csv,.tsv" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadCsv(i, f); }} />
            </label>
            <button onClick={() => onChange(tables.filter((_, k) => k !== i))} style={{ color: C.faint }}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
      <button onClick={() => onChange([...tables, { id: newId(), tableName: `table_${tables.length + 1}`, fileName: '', fileUrl: '', csvUrl: '' }])}
        className={`mt-2 ${btnSmClass}`} style={btnStyle('sec', C)}><Plus className="w-3.5 h-3.5" /> Add table</button>
    </div>
  );
}

// Editable list of Python datasets (a CSV per pandas DataFrame). Reused per-question and cert-wide.
function PythonDatasetsEditor({ C, inputStyle, datasets, onChange }: {
  C: any; inputStyle: any; datasets: NonNullable<PlaygroundData['pythonDatasets']>; onChange: (datasets: NonNullable<PlaygroundData['pythonDatasets']>) => void;
}) {
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const setDataset = (i: number, patch: any) => onChange(datasets.map((d, k) => (k === i ? { ...d, ...patch } : d)));
  const uploadDataset = async (i: number, file: File) => {
    setUploadingIdx(i);
    try {
      const { url } = await uploadToGithub(file, 'python-datasets');
      setDataset(i, { fileName: file.name, fileUrl: url, csvUrl: url });
    } catch { window.alert('Upload failed. Try again.'); }
    finally { setUploadingIdx(null); }
  };
  return (
    <div>
      <label className={labelCls} style={{ color: C.muted }}>Datasets (CSV loaded into a pandas DataFrame)</label>
      <div className="space-y-2">
        {datasets.map((ds, i) => (
          <div key={ds.id ?? i} className="flex items-center gap-2">
            <input value={ds.variableName} onChange={e => setDataset(i, { variableName: e.target.value })} placeholder="df" className={inputCls} style={inputStyle} />
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-xs flex-shrink-0" style={{ background: C.input, border: `1px solid ${C.inputBorder}`, color: C.muted, maxWidth: 160 }}>
              {uploadingIdx === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="truncate">{ds.fileName || 'CSV'}</span>
              <input type="file" accept=".csv,.tsv" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadDataset(i, f); }} />
            </label>
            <button onClick={() => onChange(datasets.filter((_, k) => k !== i))} style={{ color: C.faint }}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
      <button onClick={() => onChange([...datasets, { id: newId(), variableName: `df${datasets.length || ''}`, fileName: '', fileUrl: '', csvUrl: '' }])}
        className={`mt-2 ${btnSmClass}`} style={btnStyle('sec', C)}><Plus className="w-3.5 h-3.5" /> Add dataset</button>
    </div>
  );
}

// Certification-wide shared playground data: tables/datasets defined ONCE and reused by every
// question's runnable playground, so the same CSV is not re-uploaded on each question.
function SharedPlaygroundField({ C, inputStyle, value, onChange }: {
  C: any; inputStyle: any; value: PlaygroundData; onChange: (pd: PlaygroundData) => void;
}) {
  const mono = { ...inputStyle, fontFamily: 'ui-monospace, monospace', fontSize: 14 };
  const [lang, setLang] = useState<'sql' | 'python'>(
    (value.pythonDatasets?.length || value.setupPython?.trim()) && !(value.sqlTables?.length || value.setupSql?.trim()) ? 'python' : 'sql',
  );
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs -mt-2" style={{ color: C.muted }}>Define tables or datasets once here. Every question&apos;s runnable playground can reuse them, so you do not add the same data to each question again.</p>
      </div>
      <div className="flex gap-2">
        {(['sql', 'python'] as const).map(l => (
          <button key={l} type="button" onClick={() => setLang(l)} className="px-3 py-2 rounded-full text-xs font-medium"
            style={lang === l ? { background: C.cta, color: '#fff' } : { background: C.pill, color: C.muted }}>
            {l === 'sql' ? 'SQL tables' : 'Python datasets'}
          </button>
        ))}
      </div>
      {lang === 'sql' ? (
        <>
          <SqlTablesEditor C={C} inputStyle={inputStyle} tables={value.sqlTables ?? []} onChange={t => onChange({ ...value, sqlTables: t })} />
          <Field C={C} label="Setup SQL (optional). Extra CREATE/INSERT shared by every question">
            <textarea value={value.setupSql ?? ''} onChange={e => onChange({ ...value, setupSql: e.target.value })} rows={3} className={inputCls} style={mono}
              placeholder={'CREATE TABLE t(...);\nINSERT INTO t VALUES (...);'} />
          </Field>
        </>
      ) : (
        <>
          <PythonDatasetsEditor C={C} inputStyle={inputStyle} datasets={value.pythonDatasets ?? []} onChange={d => onChange({ ...value, pythonDatasets: d })} />
          <Field C={C} label="Setup Python (optional). Runs before student code, shared by every question">
            <textarea value={value.setupPython ?? ''} onChange={e => onChange({ ...value, setupPython: e.target.value })} rows={3} className={inputCls} style={mono}
              placeholder={'# import pandas as pd'} />
          </Field>
        </>
      )}
    </div>
  );
}

// Optional non-graded runnable playground attached to a question (SQL/Python scratchpad).
function PlaygroundEditor({ q, C, inputStyle, hasSharedData, onUpdate }: { q: CourseQuestion; C: any; inputStyle: any; hasSharedData: boolean; onUpdate: (patch: Partial<CourseQuestion>) => void }) {
  const pg = q.playground;
  const enabled = !!pg;
  const lang = pg?.language ?? 'sql';
  const mono = { ...inputStyle, fontFamily: 'ui-monospace, monospace', fontSize: 14 };
  const tables = pg?.sqlTables ?? [];
  const datasets = pg?.pythonDatasets ?? [];
  const useShared = pg?.useSharedData !== false; // default on when shared data exists
  const update = (patch: Partial<NonNullable<CourseQuestion['playground']>>) =>
    onUpdate({ playground: { ...(q.playground ?? { language: 'sql' }), ...patch } });
  return (
    <div className="pt-3 mt-1" style={{ borderTop: `1px solid ${C.divider}` }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-sm font-medium" style={{ color: C.text }}>Runnable playground</span>
          <p className="text-xs mt-0.5" style={{ color: C.faint }}>Optional non-graded SQL/Python scratchpad students run to work out the answer.</p>
        </div>
        <Switch on={enabled} onChange={() => onUpdate({ playground: enabled ? undefined : { language: 'sql', starterCode: '' } })} label="Runnable playground" C={C} />
      </div>
      {enabled && (
        <div className="mt-3 space-y-3">
          <div className="flex gap-2">
            {(['sql', 'python'] as const).map(l => (
              <button key={l} onClick={() => update({ language: l })} className="px-3 py-2 rounded-full text-xs font-medium"
                style={lang === l ? { background: C.cta, color: '#fff' } : { background: C.pill, color: C.muted }}>
                {l === 'sql' ? 'SQL' : 'Python'}
              </button>
            ))}
          </div>

          {hasSharedData && (
            <div className="flex items-center justify-between gap-3 px-3 py-3 rounded-lg" style={{ background: C.input }}>
              <div>
                <span className="text-xs font-medium" style={{ color: C.text }}>Use shared certification data</span>
                <p className="text-[11px] mt-0.5" style={{ color: C.faint }}>Loads the certification&apos;s shared tables/datasets here too, alongside any added below.</p>
              </div>
              <Switch on={useShared} onChange={() => update({ useSharedData: !useShared })} label="Use shared certification data" C={C} />
            </div>
          )}

          {lang === 'sql' && (
            <SqlTablesEditor C={C} inputStyle={inputStyle} tables={tables} onChange={t => update({ sqlTables: t })} />
          )}

          {lang === 'python' && (
            <PythonDatasetsEditor C={C} inputStyle={inputStyle} datasets={datasets} onChange={d => update({ pythonDatasets: d })} />
          )}

          <Field C={C} label={lang === 'sql' ? 'Setup SQL (optional). Extra CREATE/INSERT if not using a CSV' : 'Setup Python (optional). Runs before the student code'}>
            <textarea
              value={lang === 'sql' ? (pg?.setupSql ?? '') : (pg?.setupPython ?? '')}
              onChange={e => update(lang === 'sql' ? { setupSql: e.target.value } : { setupPython: e.target.value })}
              rows={3} className={inputCls} style={mono}
              placeholder={lang === 'sql' ? 'CREATE TABLE t(...);\nINSERT INTO t VALUES (...);' : '# import pandas as pd'} />
          </Field>
          <Field C={C} label="Starter code (optional)">
            <textarea value={pg?.starterCode ?? ''} onChange={e => update({ starterCode: e.target.value })}
              rows={3} className={inputCls} style={mono}
              placeholder={lang === 'sql' ? 'SELECT * FROM gasoline;' : 'print("explore here")'} />
          </Field>
        </div>
      )}
    </div>
  );
}

function TypeFields({ q, type, C, inputStyle, onUpdate, sharedData }: { q: CourseQuestion; type: QuestionType; C: any; inputStyle: any; onUpdate: (patch: Partial<CourseQuestion>) => void; sharedData?: PlaygroundData }) {
  const mono = { ...inputStyle, fontFamily: 'ui-monospace, monospace', fontSize: 14 };
  const [imgUploading, setImgUploading] = useState(false);

  if (type === 'chart_fix') return <ChartFixEditor q={q} onUpdate={onUpdate} />;
  if (type === 'chart_find') return <ChartFindEditor q={q} onUpdate={onUpdate} />;
  if (type === 'chart_build') return <ChartBuildEditor q={q} onUpdate={onUpdate} />;

  if (type === 'compare') {
    const useShared = q.compareSharedData !== false;
    return <CompareEditor q={q} onUpdate={onUpdate} tables={compareTables(q, sharedData)}
      tablesField={(
        <div className="space-y-3">
          {sharedData && (
            <div className="flex items-center justify-between gap-3 px-3 py-3 rounded-lg" style={{ background: C.input }}>
              <div>
                <span className="text-xs font-medium" style={{ color: C.text }}>Use shared certification data</span>
                <p className="text-[11px] mt-0.5" style={{ color: C.faint }}>The queries also run on the certification&apos;s shared tables, alongside any added below.</p>
              </div>
              <Switch on={useShared} onChange={() => onUpdate({ compareSharedData: !useShared })} label="Use shared certification data" C={C} />
            </div>
          )}
          <SqlTablesEditor C={C} inputStyle={inputStyle} tables={q.sqlTables ?? []} onChange={t => onUpdate({ sqlTables: t })} />
        </div>
      )} />;
  }

  // Multiple choice / code / image_choice: text options with a "correct" radio (correctAnswer = option
  // text). `code` shows a code snippet above the options; `image_choice` shows one prompt image.
  if (type === 'multiple_choice' || type === 'code' || type === 'image_choice') {
    const options = q.options ?? [];
    // Multiple-answer mode: correctAnswer holds the correct option texts '|||'-joined (in option order).
    const multi = !!q.multiSelect;
    const correctList = String(q.correctAnswer ?? '').split('|||').filter(Boolean);
    const isCorrect = (opt: string) => multi ? correctList.includes(opt) : (q.correctAnswer === opt && opt !== '');
    const correctFromSet = (set: Set<string>, opts: string[]) => opts.filter(o => o && set.has(o)).join('|||');
    const toggleCorrect = (opt: string) => {
      if (!opt) return;
      if (!multi) { onUpdate({ correctAnswer: opt }); return; }
      const set = new Set(correctList);
      set.has(opt) ? set.delete(opt) : set.add(opt);
      onUpdate({ correctAnswer: correctFromSet(set, options) });
    };
    const setOption = (i: number, text: string) => {
      const prev = options[i];
      const next = [...options];
      next[i] = text;
      if (multi) {
        const set = new Set(correctList);
        if (set.has(prev)) { set.delete(prev); if (text) set.add(text); }
        onUpdate({ options: next, correctAnswer: correctFromSet(set, next) });
      } else {
        const wasCorrect = prev === q.correctAnswer && q.correctAnswer !== '';
        onUpdate({ options: next, ...(wasCorrect ? { correctAnswer: text } : {}) });
      }
    };
    const removeOption = (i: number) => {
      const opt = options[i];
      const next = options.filter((_, x) => x !== i);
      if (multi) {
        const set = new Set(correctList); set.delete(opt);
        onUpdate({ options: next, correctAnswer: correctFromSet(set, next) });
      } else {
        onUpdate({ options: next, ...(opt === q.correctAnswer ? { correctAnswer: '' } : {}) });
      }
    };
    const uploadPrompt = async (file: File) => {
      setImgUploading(true);
      try { onUpdate({ imageUrl: await uploadToCloudinary(file, 'certification-prompts') }); }
      catch { const r = new FileReader(); r.onload = ev => onUpdate({ imageUrl: ev.target?.result as string }); r.readAsDataURL(file); }
      finally { setImgUploading(false); }
    };
    return (
      <>
        {type === 'code' && (
          <div>
            <label className={labelCls} style={{ color: C.muted }}>Code snippet (shown above the options)</label>
            <textarea value={q.codeSnippet ?? ''} onChange={e => onUpdate({ codeSnippet: e.target.value })} rows={4} className={inputCls} style={mono} placeholder="def example():\n    ..." />
          </div>
        )}
        {type === 'image_choice' && (
          <div>
            <label className={labelCls} style={{ color: C.muted }}>Image (shown above the question)</label>
            <label className="flex items-center gap-3 cursor-pointer">
              <div style={{ width: 110, height: 76, borderRadius: 8, background: C.input, border: `1px solid ${C.inputBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                {imgUploading ? <Loader2 className="w-4 h-4 animate-spin" style={{ color: C.faint }} />
                  : q.imageUrl ? <img src={q.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <ImagePlus className="w-5 h-5" style={{ color: C.faint }} />}
              </div>
              <span className="text-xs" style={{ color: C.muted }}>{q.imageUrl ? 'Change image' : 'Upload image'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadPrompt(f); }} />
            </label>
          </div>
        )}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label className={labelCls} style={{ color: C.muted, marginBottom: 0 }}>
              Answer options <span style={{ color: C.faint, fontWeight: 500 }}>({multi ? 'pick every correct one' : 'pick the correct one'})</span>
            </label>
            <label className="flex items-center gap-2 text-xs flex-shrink-0" style={{ color: C.muted }}>
              Multiple answers
              <Switch on={multi} onChange={() => onUpdate({ multiSelect: !multi, correctAnswer: '' })} label="Multiple answers" C={C} />
            </label>
          </div>
          {options.map((opt, i) => {
            // A blank option is never a correct answer.
            const blank = !opt.trim();
            const right = !blank && isCorrect(opt);
            return (
              <div key={i} className="flex items-center gap-2 rounded-xl px-3 py-2 transition-colors"
                style={{ background: right ? `${C.cta}14` : blank ? NEEDS_BG : C.page }}>
                <button type="button" onClick={() => toggleCorrect(opt)} disabled={blank}
                  aria-label={`Mark option ${i + 1} as correct`} aria-pressed={right}
                  className="w-7 h-7 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-[11px] font-bold transition-all disabled:cursor-not-allowed"
                  style={{ color: right ? '#fff' : C.faint, background: right ? C.cta : C.pill }}>
                  {right ? <Check className="w-3.5 h-3.5" /> : i + 1}
                </button>
                <GrowText value={opt} onChange={v => setOption(i, v)} placeholder="Empty option. Fill it in or remove it." label={`Option ${i + 1}`} color={C.text} />
                {options.length > 2 && (
                  <button type="button" onClick={() => removeOption(i)} aria-label={`Remove option ${i + 1}`} className="flex-shrink-0 hover:text-red-400 transition-colors" style={{ color: C.faint }}><X className="w-3.5 h-3.5" /></button>
                )}
              </div>
            );
          })}
          {!options.some(o => o.trim() && isCorrect(o)) && (
            <p className="text-[12px] font-medium" style={{ color: NEEDS_TEXT }}>Pick the correct answer. Learners cannot be marked right until you do.</p>
          )}
          <button type="button" onClick={() => onUpdate({ options: [...options, ''] })} className="text-xs inline-flex items-center gap-2 mt-1 rounded-lg px-3 py-2 hover:opacity-70" style={{ color: C.muted, background: C.pill }}>
            <Plus className="w-3 h-3" /> Add answer option
          </button>
        </div>
      </>
    );
  }

  // Image options: per-option image + label, correct chosen by index.
  if (type === 'image') {
    const options = q.options ?? [];
    const images = q.optionImages ?? [];
    const uploadImg = async (i: number, file: File) => {
      const apply = (src: string) => { const next = [...(q.optionImages ?? options.map(() => ''))]; next[i] = src; onUpdate({ optionImages: next }); };
      try { apply(await uploadToCloudinary(file, 'certification-options')); }
      catch { const r = new FileReader(); r.onload = ev => apply(ev.target?.result as string); r.readAsDataURL(file); }
    };
    return (
      <>
        <div className="space-y-2">
          <label className={labelCls} style={{ color: C.muted }}>Image options <span style={{ color: C.faint, fontWeight: 500 }}>(pick the correct one)</span></label>
          <div className="grid grid-cols-2 gap-2">
            {options.map((opt, i) => {
              const right = q.correctAnswer === String(i);
              return (
                <div key={i} className="rounded-xl overflow-hidden" style={{ background: right ? `${C.cta}14` : C.page, boxShadow: right ? `inset 0 0 0 2px ${C.cta}` : 'none' }}>
                  <label className="flex items-center justify-center aspect-[16/10] cursor-pointer overflow-hidden">
                    {images[i] ? <img src={images[i]} alt="" className="h-full w-full object-contain" /> : <ImagePlus className="w-5 h-5" style={{ color: C.faint }} />}
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadImg(i, f); }} />
                  </label>
                  <div className="flex items-center gap-2 px-2 pb-2">
                    <button type="button" onClick={() => onUpdate({ correctAnswer: String(i) })} aria-label={`Mark image ${i + 1} as correct`} aria-pressed={right}
                      className="w-7 h-7 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-[11px] font-bold"
                      style={{ color: right ? '#fff' : C.faint, background: right ? C.cta : C.pill }}>
                      {right ? <Check className="w-3.5 h-3.5" /> : i + 1}
                    </button>
                    <input value={opt} onChange={e => { const next = [...options]; next[i] = e.target.value; onUpdate({ options: next }); }} placeholder="Label" aria-label={`Image ${i + 1} label`}
                      className="flex-1 min-w-0 bg-transparent outline-none text-sm py-1.5" style={{ color: C.text }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => onUpdate({ options: [...options, ''], optionImages: [...images, ''] })} className="text-xs inline-flex items-center gap-2 rounded-lg px-3 py-2 hover:opacity-70" style={{ color: C.muted, background: C.pill }}><Plus className="w-3 h-3" /> Add option</button>
            {options.length > 2 && <button type="button" onClick={() => onUpdate({ options: options.slice(0, -1), optionImages: images.slice(0, -1), ...(q.correctAnswer === String(options.length - 1) ? { correctAnswer: '' } : {}) })} className="text-xs" style={{ color: C.faint }}>Remove last</button>}
          </div>
        </div>
      </>
    );
  }

  // Fill in the blank (code completion): students type directly into each ___ in the snippet.
  if (type === 'fill_blank') {
    const blankCount = (q.codeSnippet ?? '').split(/_{3,}/).length - 1;
    const blanks = (q.correctAnswer ?? '').split('|||');
    const setBlankAns = (i: number, v: string) => {
      const next = Array.from({ length: blankCount }, (_, k) => (k === i ? v : (blanks[k] ?? '')));
      onUpdate({ correctAnswer: next.join('|||') });
    };
    return (
      <>
        <div>
          <label className={labelCls} style={{ color: C.muted }}>Code / context: put ___ where students type</label>
          <textarea value={q.codeSnippet ?? ''} onChange={e => onUpdate({ codeSnippet: e.target.value })} rows={4} className={inputCls} style={mono} placeholder={'SELECT ___(SQFT, ___)\nFROM gasoline'} />
        </div>
        {blankCount >= 2 ? (
          <div>
            <label className={labelCls} style={{ color: C.muted }}>Accepted answers per blank <span style={{ color: C.faint, fontWeight: 500 }}>(separate alternatives with |)</span></label>
            <div className="space-y-2">
              {Array.from({ length: blankCount }, (_, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-xs flex-shrink-0" style={{ color: C.faint, width: 52 }}>Blank {i + 1}</span>
                  <input value={blanks[i] ?? ''} onChange={e => setBlankAns(i, e.target.value)} placeholder="corr|correlation" className={inputCls} style={inputStyle} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className={labelCls} style={{ color: C.muted }}>Accepted answers <span style={{ color: C.faint, fontWeight: 500 }}>(separate alternatives with |)</span></label>
            <input value={q.correctAnswer} onChange={e => onUpdate({ correctAnswer: e.target.value })} className={inputCls}
              style={q.correctAnswer?.trim() ? inputStyle : { ...inputStyle, background: NEEDS_BG }} placeholder="COUNT(*)|count(*)" />
            {!!q.correctAnswer?.trim() && (
              <div className="flex flex-wrap gap-2">
                {q.correctAnswer.split('|').map(a => a.trim()).filter(Boolean).map((a, k) => (
                  <span key={`${a}-${k}`} className="rounded-md px-2 py-1 text-[11px] font-semibold" style={{ color: C.muted, background: C.pill }}>{a}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  // Arrange: options entered in correct order; correctAnswer is that order joined.
  if (type === 'arrange') {
    const options = q.options ?? [];
    const sync = (next: string[]) => onUpdate({ options: next, correctAnswer: next.join('|||') });
    return (
      <>
        <div className="space-y-2">
          <label className={labelCls} style={{ color: C.muted }}>Correct order <span style={{ color: C.faint, fontWeight: 500 }}>(top item comes first)</span></label>
          {options.map((opt, i) => {
            const move = (to: number) => { const next = [...options]; [next[i], next[to]] = [next[to], next[i]]; sync(next); };
            return (
              <div key={i} className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: opt.trim() ? C.page : NEEDS_BG }}>
                <span className="w-7 h-7 inline-flex flex-shrink-0 items-center justify-center rounded-lg text-[11px] font-bold" style={{ color: C.muted, background: C.pill }}>{i + 1}</span>
                <GrowText value={opt} onChange={v => { const next = [...options]; next[i] = v; sync(next); }} placeholder="Empty item. Fill it in or remove it." label={`Item ${i + 1}`} color={C.text} />
                <button type="button" disabled={i === 0} onClick={() => move(i - 1)} aria-label={`Move item ${i + 1} up`} className="w-7 h-7 flex-shrink-0 inline-flex items-center justify-center rounded-lg disabled:opacity-20" style={{ color: C.muted, background: C.pill }}><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" disabled={i === options.length - 1} onClick={() => move(i + 1)} aria-label={`Move item ${i + 1} down`} className="w-7 h-7 flex-shrink-0 inline-flex items-center justify-center rounded-lg disabled:opacity-20" style={{ color: C.muted, background: C.pill }}><ArrowDown className="w-3.5 h-3.5" /></button>
                {options.length > 2 && <button type="button" onClick={() => sync(options.filter((_, x) => x !== i))} aria-label={`Remove item ${i + 1}`} className="flex-shrink-0 hover:text-red-400 transition-colors" style={{ color: C.faint }}><X className="w-3.5 h-3.5" /></button>}
              </div>
            );
          })}
          <button type="button" onClick={() => sync([...options, ''])} className="text-xs inline-flex items-center gap-2 mt-1 rounded-lg px-3 py-2 hover:opacity-70" style={{ color: C.muted, background: C.pill }}><Plus className="w-3 h-3" /> Add item</button>
        </div>
      </>
    );
  }

  // Python exercise (also used for "code debug": seed a buggy starter).
  if (type === 'python_exercise') {
    return (
      <>
        <Field C={C} label="Starter code (e.g. buggy code to debug)"><textarea value={q.pythonStarterCode ?? ''} onChange={e => onUpdate({ pythonStarterCode: e.target.value })} rows={4} className={inputCls} style={mono} placeholder="# starter / buggy code" /></Field>
        <Field C={C} label="Setup code (optional, runs before, hidden)"><textarea value={q.pythonSetupCode ?? ''} onChange={e => onUpdate({ pythonSetupCode: e.target.value })} rows={2} className={inputCls} style={mono} /></Field>
        <Field C={C} label="Reference solution (hidden from students)"><textarea value={q.pythonSolution ?? ''} onChange={e => onUpdate({ pythonSolution: e.target.value })} rows={3} className={inputCls} style={mono} /></Field>
        <Field C={C} label="Expected output (the printed result that marks a pass)"><textarea value={q.pythonExpectedOutput ?? ''} onChange={e => onUpdate({ pythonExpectedOutput: e.target.value, pythonHasExpectedOutput: !!e.target.value.trim() })} rows={2} className={inputCls} style={mono} /></Field>
      </>
    );
  }

  return null;
}

// A borderless one-line field that wraps and grows, so a long option is read in full, not cut off.
function GrowText({ value, onChange, placeholder, label, color }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; color: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea ref={ref} rows={1} value={value} onChange={e => onChange(e.target.value.replace(/\n/g, ' '))} placeholder={placeholder} aria-label={label}
      className="flex-1 min-w-0 bg-transparent outline-none resize-none overflow-hidden text-sm leading-5 py-2 break-words" style={{ color }} />
  );
}

function Field({ C, label, children }: { C: any; label: string; children: React.ReactNode }) {
  return <div><label className={labelCls} style={{ color: C.muted }}>{label}</label>{children}</div>;
}

export default function CertificationCreatePage() {
  return (
    <Suspense fallback={null}>
      <CertificationEditor />
    </Suspense>
  );
}

// The exam's accent: the course editor's swatches plus a custom colour. With nothing picked the
// exam uses the light theme's blue, so Ocean shows as selected.
const ACCENT_SWATCHES: { key: ThemeColor; label: string }[] = [
  { key: 'ocean', label: 'Ocean' }, { key: 'forest', label: 'Forest' }, { key: 'lime', label: 'Lime' },
  { key: 'emerald', label: 'Emerald' }, { key: 'rose', label: 'Rose' }, { key: 'amber', label: 'Amber' },
];
function AccentPicker({ C, theme, customAccent, onChange }: { C: ThemeColors; theme: string; customAccent: string; onChange: (p: { theme?: string; customAccent?: string }) => void }) {
  const current = accentColorFor(customAccent, theme) ?? THEME_ACCENT_COLORS.ocean;
  const ring = (on: boolean) => on ? `0 0 0 2.5px ${C.card}, 0 0 0 4.5px ${C.cta}` : undefined;
  return (
    <div>
      <div className="flex flex-wrap gap-4 pl-1 pt-1">
        {ACCENT_SWATCHES.map(({ key, label }) => {
          const on = !customAccent && (theme === key || (!theme && key === 'ocean'));
          return (
            <button key={key} type="button" aria-pressed={on} title={label} onClick={() => onChange({ theme: key, customAccent: '' })} className="flex flex-col items-center gap-2 group">
              <span className={`w-7 h-7 rounded-full transition-transform group-hover:scale-110 ${on ? 'scale-110' : ''}`} style={{ background: THEME_ACCENT_COLORS[key], boxShadow: ring(on) }} />
              <span className="text-[11px]" style={{ color: C.muted }}>{label}</span>
            </button>
          );
        })}
        <div className="flex flex-col items-center gap-2 group">
          <div title="Custom color" className={`relative grid h-7 w-7 place-items-center rounded-full transition-transform group-hover:scale-110 ${customAccent ? 'scale-110' : ''}`}
            style={{ background: customAccent || 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)', boxShadow: ring(!!customAccent) }}>
            {!customAccent && (
              <span className="pointer-events-none grid h-[18px] w-[18px] place-items-center rounded-full" style={{ background: C.card, color: C.faint }}>
                <Plus className="h-2.5 w-2.5" strokeWidth={2.4} />
              </span>
            )}
            <input type="color" aria-label="Choose a custom accent color" value={current} onChange={e => onChange({ customAccent: e.target.value })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </div>
          <span className="text-[11px]" style={{ color: C.muted }}>Custom</span>
        </div>
      </div>
      <p className="text-xs mt-3" style={{ color: C.muted }}>Used for buttons, selected answers and the progress bar in light mode. Dark mode always uses green.</p>
    </div>
  );
}
