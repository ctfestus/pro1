'use client';

// Assignments section + AssignmentDetail (and the dynamic AI-review players they use),
// extracted verbatim from app/student/page.tsx. Only AssignmentsSection is exported;
// AssignmentDetail is file-internal.

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { reviewGate } from '@/lib/review-gate';
import { useTheme } from '@/components/ThemeProvider';
import { sanitizeRichText } from '@/lib/sanitize';
import { RichTextEditor } from '@/components/RichTextEditor';
import { buildReviewNotes, parseReviewNotes, isFullReport } from '@/lib/reviewRecord';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import { DISPLAY_FONT, btnClass, btnSmClass, btnStyle } from '@/components/dashboard/subscriptions/ui';
import { LearningCard, LearningCardsSkeleton, deadlineTag } from '@/components/student/learning-card';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { getStudentMode } from '@/lib/student-mode-client';
import { isScenarioConfig, parseTaskGrades, passMarkOf } from '@/lib/assignment-scenarios';
import type { AssignmentSolution } from '@/lib/assignment-solutions';
import { SolutionFilesList } from '@/components/SolutionFilesList';
import { GroupForum } from '@/components/student/GroupForum';
import { Sk, EmptyState, StatusBadge } from '@/components/student/shared';
import { BriefSection, DetailsLine, DetailsPanel, IconTile, assignmentStatus, formatDueShort, type DetailRow } from '@/components/student/assignment-details';
import { ClipboardList, Users } from 'lucide-react';
import {
  ArrowLeft, ArrowRight, ArrowSquareOut, ArrowsClockwise, Briefcase, MonitorPlay, CalendarDots, Check, CheckCircle, CircleNotch,
  ClipboardText, FileText, ListChecks, Medal, Megaphone, Paperclip, Plus, Star, Target, UploadSimple, WarningCircle, X,
} from '@phosphor-icons/react';

// --- Assignments section ---
/** "Sun, Nov 29" for a plain YYYY-MM-DD date. */
const formatDue = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const CodeReviewPlayer        = dynamic(() => import('@/components/CodeReviewPlayer'),        { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });
const ExcelReviewPlayer       = dynamic(() => import('@/components/ExcelReviewPlayer'),       { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });
const DashboardCritiquePlayer = dynamic(() => import('@/components/DashboardCritiquePlayer'), { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });
const DocumentReviewPlayer    = dynamic(() => import('@/components/DocumentReviewPlayer'),    { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });
const AssignmentExperiencePlayer = dynamic(() => import('@/components/AssignmentExperiencePlayer'), { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });
const StandardAssignmentPlayer = dynamic(() => import('@/components/StandardAssignmentPlayer'), { ssr: false, loading: () => <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div> });

export function AssignmentDetail({ assignment, userId, studentName, studentEmail, C, onBack, pastWork = false }: { assignment: any; userId: string; studentName: string; studentEmail: string; C: typeof LIGHT_C; onBack: () => void; pastWork?: boolean }) {
  type ReadyFile = { name: string; url: string; status: 'uploading' | 'done' | 'error'; error?: string };
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  // Student Mode is read-only for graded work: an instructor/admin viewing a
  // student may review but must never submit on the student's behalf.
  const inStudentMode = useRef(!!getStudentMode()).current;
  // Past work: handed in during a bootcamp the learner has left. They may read it and its
  // grade, but the assignment is no longer theirs to change (migration 262).
  const closedReason = inStudentMode ? 'Submitting is disabled in Student Mode.'
    : pastWork ? 'This assignment is closed. Your submission and grade remain available.' : null;
  const [submission, setSubmission] = useState<any>(null);
  const [savedFiles, setSavedFiles] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  // Instructor solution files. RLS only returns these once this student's (or their group's)
  // submission is graded, so an empty list is the pre-release state.
  const [solutions, setSolutions] = useState<AssignmentSolution[]>([]);
  const [responseText, setResponseText] = useState('');
  const [links, setLinks] = useState<string[]>(['']);
  const [readyFiles, setReadyFiles] = useState<ReadyFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [loadingSub, setLoadingSub] = useState(true);
  const [subLoadError, setSubLoadError] = useState(false);
  const [subReloadKey, setSubReloadKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // VE-specific state
  const [veForm, setVeForm]           = useState<any>(null);
  const [veProgress, setVeProgress]   = useState<any>(null);
  const [sessionToken, setSessionToken] = useState('');
  const [veLoading, setVeLoading]     = useState(false);

  // Group-specific state
  const isGroupAssignment = (assignment.group_ids?.length ?? 0) > 0;
  const [myGroupId, setMyGroupId]             = useState<string | null>(null);
  const [groupMembers, setGroupMembers]       = useState<any[]>([]);
  const [hoveredMember, setHoveredMember] = useState<string | null>(null);
  const [popupRect, setPopupRect]         = useState<DOMRect | null>(null);
  const [isLeader, setIsLeader]               = useState(false);
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  const [discussionOpen, setDiscussionOpen] = useState(false); // focused, full-width group discussion
  const toggleParticipant = (id: string) =>
    setSelectedParticipants(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const assignmentType = assignment.type ?? 'standard';
  const isAiType = ['code_review', 'excel_review', 'dashboard_critique', 'document_review'].includes(assignmentType);
  const isVeType = assignmentType === 'virtual_experience';
  // A "standard" assignment authored as scenarios + tasks; old standard assignments (no
  // config.scenarios) fall back to the legacy brief + free-submission panel.
  const isScenarioStandard = assignmentType === 'standard' && isScenarioConfig(assignment.config);
  const passMark = passMarkOf(assignment.config); // this assignment's configured passing grade

  useEffect(() => {
    const load = async () => {
      setLoadingSub(true);
      setSubLoadError(false);
      // If group assignment, resolve student's group membership first
      let resolvedGroupId: string | null = null;
      let sub: any = null;
      // A failed read used to leave the page loading for good, with no message.
      try {
      if (isGroupAssignment) {
        const { data: memberRow } = await supabase
          .from('group_members')
          .select('group_id, is_leader')
          .eq('student_id', userId)
          .maybeSingle();
        if (memberRow) {
          resolvedGroupId = memberRow.group_id;
          setMyGroupId(memberRow.group_id);
          setIsLeader(memberRow.is_leader ?? false);
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token ?? '';
          const memberRes = await fetch(`/api/student/group-members?groupId=${memberRow.group_id}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          const memberJson = memberRes.ok ? await memberRes.json() : { members: [] };
          const grpMembers = memberJson.members ?? [];
          setGroupMembers(grpMembers);
          if (memberRow.is_leader) {
            setSelectedParticipants((grpMembers ?? []).map((m: any) => m.student_id as string));
          }
        }
      }

      // Without a current group (the learner has left the bootcamp, which prunes group
      // membership), group work is found by the participant list it was handed in with.
      const subQuery = isGroupAssignment && resolvedGroupId
        ? supabase.from('assignment_submissions')
            .select('*, submitted_by_student:students!submitted_by(full_name)')
            .eq('assignment_id', assignment.id)
            .eq('group_id', resolvedGroupId)
            .maybeSingle()
        : isGroupAssignment
          ? supabase.from('assignment_submissions')
              .select('*, submitted_by_student:students!submitted_by(full_name)')
              .eq('assignment_id', assignment.id)
              .or(`student_id.eq.${userId},participants.cs.{${userId}}`).neq('status', 'draft')
              .order('submitted_at', { ascending: false }).limit(1).maybeSingle()
          : supabase.from('assignment_submissions')
              .select('*').eq('assignment_id', assignment.id).eq('student_id', userId).maybeSingle();

      const [{ data: subRow, error: subError }, { data: res }, { data: sol }] = await Promise.all([
        subQuery,
        supabase.from('assignment_resources')
          .select('id, name, url, resource_type').eq('assignment_id', assignment.id).order('created_at'),
        // Solution files: gated by RLS to a graded submission, so this returns [] until release.
        supabase.from('assignment_solutions')
          .select('id, name, kind, url').eq('assignment_id', assignment.id).order('created_at'),
      ]);
      if (subError) throw subError;
      sub = subRow;
      if (sub) {
        setSubmission(sub);
        setResponseText(sub.response_text ?? '');
        // Restore participant selection from saved submission
        if (sub.participants?.length) setSelectedParticipants(sub.participants);
        const { data: files } = await supabase.from('assignment_submission_files')
          .select('*').eq('submission_id', sub.id).order('uploaded_at');
        setSavedFiles(files ?? []);
      }
      setResources(res ?? []);
      setSolutions((sol ?? []) as AssignmentSolution[]);
      } catch {
        setSubLoadError(true);
        return;
      } finally {
        setLoadingSub(false);
      }

      // Load VE data if this is a virtual_experience assignment
      if (isVeType && assignment.config?.ve_form_id) {
        setVeLoading(true);
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token ?? '';
          setSessionToken(token);
          const veRes = await fetch(`/api/ve-for-assignment?veId=${assignment.config.ve_form_id}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          const veData = veRes.ok ? (await veRes.json()).ve : null;
          if (veData) {
            setVeForm({
              id: veData.id,
              slug: veData.slug,
              config: {
                isVirtualExperience: true as const,
                title: veData.title,
                company: veData.company,
                role: veData.role,
                industry: veData.industry,
                modules: veData.modules ?? [],
                tagline: veData.tagline,
                coverImage: veData.cover_image,
                managerName: veData.manager_name,
                managerTitle: veData.manager_title,
                guideId: veData.guide_id,
                guideSnapshot: veData.guide_snapshot,
                dataset: veData.dataset,
                background: veData.background,
                description: veData.description,
                difficulty: veData.difficulty,
                duration: veData.duration,
                tools: veData.tools ?? [],
                toolLogos: veData.tool_logos ?? {},
                learnOutcomes: veData.learn_outcomes ?? [],
                theme: veData.theme,
                mode: veData.mode,
                font: veData.font,
                customAccent: veData.custom_accent,
                badgeImageUrl: veData.badge_image_url,
              },
            });
          }
          // Graded group members review the submitter's work, not their own prep.
          const reviewGroupSubmission = isGroupAssignment && resolvedGroupId
            && sub?.status === 'graded' && sub?.submitted_by && sub.submitted_by !== userId;
          const progressUrl = reviewGroupSubmission
            ? `/api/guided-project-progress?formId=${assignment.config.ve_form_id}&groupId=${resolvedGroupId}&assignmentId=${assignment.id}`
            : `/api/guided-project-progress?formId=${assignment.config.ve_form_id}&studentId=${userId}`;
          const res = await fetch(progressUrl, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (res.ok) {
            const json = await res.json();
            if (json.attempt?.progress) setVeProgress(json.attempt.progress);
          }
        } finally {
          setVeLoading(false);
        }
      }
    };
    load();
  }, [assignment.id, userId, isVeType, isGroupAssignment, assignment.config?.ve_form_id, subReloadKey]);

  const ALLOWED_TYPES = new Set([
    'application/pdf',
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'text/csv', 'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
  ]);
  // Browsers report MIME inconsistently: Windows sends .zip as application/x-zip-compressed
  // (not application/zip), and Power BI files as "" or octet-stream. So validate by EXTENSION
  // as the reliable gate; the MIME set above is only a secondary allow.
  const ALLOWED_EXTENSIONS = new Set([
    '.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp',
    '.csv', '.tsv', '.txt', '.xls', '.xlsx', '.doc', '.docx', '.ppt', '.pptx',
    '.zip', '.pbix', '.pbip',
  ]);
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files) return;
    const files = Array.from(e.target.files);
    e.target.value = '';
    await uploadFiles(files);
  }

  // Shared by the file picker and dropping files on the drop zone.
  async function uploadFiles(files: File[]) {
    for (const file of files) {
      const dot = file.name.lastIndexOf('.');
      const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
      if (!ALLOWED_TYPES.has(file.type) && !ALLOWED_EXTENSIONS.has(ext)) {
        setReadyFiles(prev => [...prev, { name: file.name, url: '', status: 'error', error: 'File type not allowed. Accepted: PDF, images, Word, Excel, PowerPoint, CSV, ZIP, Power BI (.pbix, .pbip).' }]);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setReadyFiles(prev => [...prev, { name: file.name, url: '', status: 'error', error: 'File exceeds the 10 MB size limit.' }]);
        continue;
      }
      const key = `${Date.now()}-${file.name}`;
      const path = `submissions/${assignment.id}/${userId}/${key}`;
      setReadyFiles(prev => [...prev, { name: file.name, url: '', status: 'uploading' }]);
      const { error: upErr } = await supabase.storage.from('form-assets').upload(path, file, { upsert: true });
      if (upErr) {
        console.error('[upload]', upErr.message);
        setReadyFiles(prev => prev.map(f => f.name === file.name && f.status === 'uploading' ? { ...f, status: 'error', error: 'Upload failed. Please try again.' } : f));
      } else {
        const { data: { publicUrl } } = supabase.storage.from('form-assets').getPublicUrl(path);
        setReadyFiles(prev => prev.map(f => f.name === file.name && f.status === 'uploading' ? { ...f, url: publicUrl, status: 'done' } : f));
      }
    }
  }


  async function handleSubmit(asDraft: boolean) {
    setSubmitError('');
    if (closedReason) { setSubmitError(inStudentMode ? 'Submitting on a student behalf is disabled in Student Mode.' : closedReason); return; }
    setSubmitting(true);
    try {
      const newStatus = asDraft ? 'draft' : 'submitted';
      const submittedAt = asDraft ? undefined : new Date().toISOString();
      let sub = submission;
      const participantIds = isGroupAssignment
        ? Array.from(new Set(selectedParticipants))
        : selectedParticipants;
      if (isGroupAssignment && !asDraft && participantIds.length === 0) {
        throw new Error('Select at least one participant before submitting.');
      }

      const sanitizedResponse = sanitizeRichText(responseText);
      if (sub) {
        const updatePayload: any = { response_text: sanitizedResponse, status: newStatus };
        if (submittedAt) updatePayload.submitted_at = submittedAt;
        if (isGroupAssignment) {
          updatePayload.submitted_by = userId;
          updatePayload.participants = participantIds;
        }
        const { error } = await supabase.from('assignment_submissions')
          .update(updatePayload)
          .eq('id', sub.id);
        if (error) throw error;
        sub = { ...sub, ...updatePayload };
      } else {
        const insertPayload: any = { assignment_id: assignment.id, student_id: userId, response_text: sanitizedResponse, status: newStatus };
        if (submittedAt) insertPayload.submitted_at = submittedAt;
        if (isGroupAssignment && myGroupId) {
          insertPayload.group_id = myGroupId;
          insertPayload.submitted_by = userId;
          insertPayload.participants = participantIds;
        }
        const { data, error } = await supabase.from('assignment_submissions')
          .insert(insertPayload)
          .select().single();
        if (error) throw error;
        sub = data;
      }
      setSubmission(sub);

      // Link already-uploaded files + links to the submission
      const newFileRecords: any[] = [];
      for (const f of readyFiles.filter(f => f.status === 'done')) {
        newFileRecords.push({ submission_id: sub.id, file_name: f.name, file_url: f.url });
      }
      const validLinks = links.filter(l => l.trim());
      for (const url of validLinks) {
        newFileRecords.push({ submission_id: sub.id, file_name: null, file_url: url.trim() });
      }
      if (newFileRecords.length) {
        const { data: inserted, error: fileErr } = await supabase.from('assignment_submission_files').insert(newFileRecords).select();
        if (fileErr) throw fileErr;
        setSavedFiles(prev => [...prev, ...(inserted ?? [])]);
      }

      setReadyFiles([]);
      setLinks(['']);
      if (!asDraft) {
        setSubmitSuccess(true);
        fetch('/api/assignments/submit-confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assignment_id: assignment.id }),
        }).catch(() => {});
        setTimeout(() => onBack(), 2500);
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to save. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const removeLink = (i: number) => setLinks(prev => prev.filter((_, idx) => idx !== i));
  const removeReadyFile = (i: number) => setReadyFiles(prev => prev.filter((_, idx) => idx !== i));
  const removeSavedFile = async (fileId: string) => {
    await supabase.from('assignment_submission_files').delete().eq('id', fileId);
    setSavedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  async function handleResubmit() {
    if (!submission) return;
    setSubmitError('');
    if (closedReason) { setSubmitError(inStudentMode ? 'Resubmitting on a student behalf is disabled in Student Mode.' : closedReason); return; }
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const res = await fetch('/api/assignments/resubmit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ submissionId: submission.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to resubmit');
      setSubmission((prev: any) => ({ ...prev, status: 'draft', score: null, feedback: null, task_grades: null, graded_by: null, graded_at: null }));
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to resubmit. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  // Insert-or-update a submission WITHOUT upsert. The table's unique indexes are PARTIAL
  // (WHERE group_id IS / IS NOT NULL), which ON CONFLICT cannot match by column names alone
  // ("no unique or exclusion constraint matching the ON CONFLICT specification"). Update the
  // already-loaded row by id when present, otherwise insert; identity columns are set only on
  // insert. `fields` are the mutable columns.
  async function persistSubmission(fields: Record<string, any>): Promise<any> {
    if (submission?.id) {
      const { data, error } = await supabase.from('assignment_submissions')
        .update(fields).eq('id', submission.id).select().single();
      if (error) throw new Error(error.message || 'Could not save. Please try again.');
      return data;
    }
    const insertPayload: any = { assignment_id: assignment.id, student_id: userId, ...fields };
    if (isGroupAssignment && myGroupId) insertPayload.group_id = myGroupId;
    const { data, error } = await supabase.from('assignment_submissions')
      .insert(insertPayload).select().single();
    if (error) throw new Error(error.message || 'Could not save. Please try again.');
    return data;
  }

  async function autoSubmit(aiScore: number | null, summaryText: string) {
    if (closedReason) { setSubmitError(inStudentMode ? 'Submitting on a student behalf is disabled in Student Mode.' : closedReason); return; }
    const participantIds = Array.from(new Set(selectedParticipants));
    if (isGroupAssignment && myGroupId && participantIds.length === 0) {
      setSubmitError('Select at least one participant before submitting.');
      return;
    }
    // Score is grader-only now (the DB trigger forbids student-written scores). The AI report
    // stays in response_text; the instructor sets the grade. aiScore is intentionally ignored.
    void aiScore;
    const fields: any = { response_text: summaryText, status: 'submitted', submitted_at: new Date().toISOString() };
    if (isGroupAssignment && myGroupId) { fields.submitted_by = userId; fields.participants = participantIds; }
    try {
      const data = await persistSubmission(fields);
      if (data) setSubmission(data);
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to submit. Please try again.');
    }
  }

  // Scenario submit/draft go through the server endpoint, which grades MCQ from the server-only
  // key, builds the stored record, and owns status/score (the client never writes those). The
  // player passes RAW answers only.
  async function postScenario(answers: any[], asDraft: boolean): Promise<any> {
    if (inStudentMode) throw new Error(`${asDraft ? 'Saving' : 'Submitting'} on a student behalf is disabled in Student Mode.`);
    if (closedReason) throw new Error(closedReason);
    if (!asDraft && isGroupAssignment && myGroupId && Array.from(new Set(selectedParticipants)).length === 0) {
      throw new Error('Select at least one participant before submitting.');
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');
    const res = await fetch('/api/assignments/submit-scenario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({
        assignmentId: assignment.id,
        answers,
        asDraft,
        groupId: isGroupAssignment && myGroupId ? myGroupId : undefined,
        participants: isGroupAssignment ? Array.from(new Set(selectedParticipants)) : undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Failed to ${asDraft ? 'save' : 'submit'}. Please try again.`);
    if (json.submission) setSubmission(json.submission);
    if (!asDraft) {
      fetch('/api/assignments/submit-confirm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignment_id: assignment.id }),
      }).catch(() => {});
    }
    return json.submission;
  }
  const submitScenarios   = (answers: any[]) => postScenario(answers, false);
  const saveScenarioDraft = (answers: any[]) => postScenario(answers, true);

  const isParticipant = !isGroupAssignment
    || !submission
    || submission.status === 'draft'
    || (Array.isArray(submission.participants) && submission.participants.includes(userId));
  const isGraded = submission?.status === 'graded' && isParticipant;
  const isSubmitted = submission?.status === 'submitted' && isParticipant;
  const uploading = readyFiles.some(f => f.status === 'uploading');
  const hasContent = responseText.trim() || readyFiles.some(f => f.status === 'done') || links.some(l => l.trim()) || savedFiles.length > 0;
  const paneled = !isScenarioStandard && !isVeType;
  const pageStatus = assignmentStatus(isParticipant ? submission?.status : undefined, submission?.score);
  const TYPE_LABEL: Record<string, string> = {
    standard: 'Written submission', code_review: 'AI review, code', excel_review: 'AI review, Excel',
    dashboard_critique: 'AI review, dashboard', document_review: 'AI review, document',
  };
  const detailRows: DetailRow[] = [
    ...(assignment.deadline_date ? [{ icon: <CalendarDots weight="duotone" />, label: 'Deadline', value: formatDueShort(assignment.deadline_date) }] : []),
    { icon: <Medal weight="duotone" />, label: 'Pass mark', value: `${passMark}%` },
    { icon: <ClipboardText weight="duotone" />, label: 'Type', value: TYPE_LABEL[assignmentType] ?? 'Assignment' },
  ];

  // Focused discussion: takes over the whole detail area so the forum is the only thing on screen -
  // no left detail pane, members strip, brief, or submission panel competing for attention.
  if (discussionOpen && isGroupAssignment && myGroupId) {
    return (
      <div className={isScenarioStandard ? 'sa-scenario-font' : undefined} style={isScenarioStandard ? { fontFamily: "'Google Sans Text', 'Inter', sans-serif" } : undefined}>
        {isScenarioStandard && <style>{`.sa-scenario-font .rich-content { font-family: 'Google Sans Text', 'Inter', sans-serif; }`}</style>}
        <GroupForum assignmentId={assignment.id} groupId={myGroupId} userId={userId} C={C} onBack={() => setDiscussionOpen(false)}
          members={groupMembers.map((m: any) => ({ id: m.student_id ?? m.id, name: m.students?.full_name ?? null, avatar: m.students?.avatar_url ?? null }))}/>
      </div>
    );
  }

  return (
    // Scenario-based standard assignments use Google Sans throughout (matching the VE look),
    // so the brief card, group panel, and the player all share one typeface. The scoped style
    // overrides .rich-content, which otherwise pins Inter via --font-sans.
    <div className={isScenarioStandard ? 'sa-scenario-font' : undefined} style={isScenarioStandard ? { fontFamily: "'Google Sans Text', 'Inter', sans-serif" } : undefined}>
      {isScenarioStandard && <style>{`.sa-scenario-font .rich-content { font-family: 'Google Sans Text', 'Inter', sans-serif; }`}</style>}
      <div className="mb-4">
        <button type="button" onClick={onBack} className={btnSmClass} style={btnStyle('sec', C)}>
          <ArrowLeft weight="bold" className="w-3.5 h-3.5"/> Assignments
        </button>
      </div>

      {/* Every type but scenarios (whose player draws its own) and virtual experiences (which need
          the full width for their workplace) gets the details panel on the left; on a phone the
          panel becomes one line above the brief. */}
      <div className={paneled ? 'grid gap-[18px] min-[900px]:grid-cols-[260px_minmax(0,1fr)]' : undefined}>
      {paneled && (
        <div className="max-[899px]:hidden">
          <DetailsPanel C={C} status={pageStatus} rows={detailRows} />
        </div>
      )}
      <div className="min-w-0">
      {paneled && (
        <div className="min-[900px]:hidden">
          <DetailsLine C={C} status={pageStatus} due={assignment.deadline_date} passMark={passMark} />
        </div>
      )}

      {/* Prominent entry to the group channel so students don't miss it. */}
      {isGroupAssignment && myGroupId && (
        <button onClick={() => setDiscussionOpen(true)}
          className="w-full flex items-center gap-3 rounded-xl px-4 py-3.5 mb-4 text-left"
          style={{ background: C.card, cursor: 'pointer' }}>
          <IconTile C={C} icon={<Megaphone weight="duotone" />} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold" style={{ color: C.text }}>Group channel</p>
            <p className="text-xs mt-0.5" style={{ color: C.muted }}>Chat, share links, and run polls with your group.{groupMembers.length ? ` ${groupMembers.length} members.` : ''}</p>
          </div>
          <span className="flex-shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg" style={{ background: C.cta, color: C.ctaText }}>Open <ArrowRight weight="bold" className="w-3.5 h-3.5"/></span>
        </button>
      )}

      {submitSuccess && (
        <div className="flex items-center gap-3 rounded-2xl px-5 py-4 mb-5"
          style={{ background: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.25)' }}>
          <CheckCircle weight="fill" className="w-5 h-5 flex-shrink-0" style={{ color: '#10b981' }}/>
          <div>
            <p className="text-sm font-semibold" style={{ color: '#10b981' }}>Assignment submitted successfully!</p>
            <p className="text-xs mt-0.5" style={{ color: C.muted }}>Returning to assignments...</p>
          </div>
        </div>
      )}

      {/* The brief: title, then each part on an icon tile. Scenario assignments draw their own
          brief in the player; a virtual experience keeps its title above the player. */}
      {isVeType && (
        <div className="mb-5">
          <h1 className="text-[28px] leading-9 font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{assignment.title}</h1>
          {assignment.deadline_date && <p className="flex items-center gap-1.5 text-[13px] mt-1" style={{ color: C.muted }}><CalendarDots weight="duotone" className="w-3.5 h-3.5"/> Due {formatDueShort(assignment.deadline_date)}</p>}
        </div>
      )}
      {paneled && (
      <div className="rounded-xl mb-4 overflow-hidden" style={{ background: C.card }}>
        {assignment.cover_image && (
          <div className="px-4 pt-4">
            <img
              src={resolveCoverUrl(assignment.cover_image)}
              alt={assignment.title}
              className="w-full object-cover rounded-xl"
              style={{ maxHeight: 220 }}
              onError={e => (e.currentTarget.style.display = 'none')}
            />
          </div>
        )}
        <div className="px-4 sm:px-6 pt-5 pb-3">
          <h1 className="text-[24px] leading-tight font-bold mb-3.5" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{assignment.title}</h1>
          {[
            assignment._course_title && { key: 'course', icon: <MonitorPlay weight="duotone" />, label: 'Related course', body: (
              <a href={`/${assignment._course_slug || assignment.related_course}`} className="inline-flex items-center gap-1.5 font-semibold no-underline hover:underline" style={{ color: C.text }}>
                {assignment._course_title} <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" style={{ color: C.faint }}/>
              </a>
            ) },
            assignment.scenario && { key: 'scenario', icon: <Briefcase weight="duotone" />, label: 'Scenario', body: <div className="rich-content" dangerouslySetInnerHTML={{ __html: sanitizeRichText(assignment.scenario) }}/> },
            assignment.brief && { key: 'brief', icon: <Target weight="duotone" />, label: 'Brief', body: <div className="rich-content" dangerouslySetInnerHTML={{ __html: sanitizeRichText(assignment.brief) }}/> },
            assignment.tasks && { key: 'tasks', icon: <ListChecks weight="duotone" />, label: 'Tasks', body: <div className="rich-content" dangerouslySetInnerHTML={{ __html: sanitizeRichText(assignment.tasks) }}/> },
            assignment.requirements && { key: 'req', icon: <ClipboardText weight="duotone" />, label: 'Requirements', body: <div className="rich-content" dangerouslySetInnerHTML={{ __html: sanitizeRichText(assignment.requirements) }}/> },
            resources.length > 0 && { key: 'res', icon: <Paperclip weight="duotone" />, label: 'Resources', body: (
              <div className="flex flex-col gap-2 mt-2">
                {resources.map((r: any) => (
                  <a key={r.id} href={r.url} target="_blank" rel="noreferrer"
                    className="group flex items-center gap-3 no-underline rounded-[10px] px-3.5 py-2.5 transition-opacity hover:opacity-80"
                    style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
                    {r.resource_type === 'file'
                      ? <FileText weight="duotone" className="w-4 h-4 flex-shrink-0" style={{ color: C.text }}/>
                      : <ArrowSquareOut weight="bold" className="w-4 h-4 flex-shrink-0" style={{ color: C.text }}/>}
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-medium truncate" style={{ color: C.text }}>{r.name || r.url}</span>
                      {r.name && <span className="block text-[11px] truncate" style={{ color: C.faint }}>{r.resource_type === 'file' ? 'File' : 'Link'}</span>}
                    </span>
                  </a>
                ))}
              </div>
            ) },
          ].filter(Boolean).map((sec: any, idx: number) => (
            <BriefSection key={sec.key} C={C} icon={sec.icon} label={sec.label} first={idx === 0}>{sec.body}</BriefSection>
          ))}
        </div>
      </div>
      )}

      {/* Group panel */}
      {isGroupAssignment && groupMembers.length > 0 && (
        <div className="rounded-2xl px-4 py-3 mb-4" style={{ background: C.card }}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <span className="text-sm font-bold" style={{ color: C.text }}>Members</span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: C.pill, color: C.muted }}>{groupMembers.length} members</span>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap pt-1">
            {groupMembers.map((m: any) => {
              const s = m.students ?? {};
              const isMe = m.student_id === userId;
              const initial = (s.full_name?.[0] ?? '?').toUpperCase();
              const isHovered = hoveredMember === m.id;
              return (
                <div key={m.id} className="relative flex-shrink-0"
                  onMouseEnter={(e) => { setHoveredMember(m.id); setPopupRect((e.currentTarget as HTMLElement).getBoundingClientRect()); }}
                  onMouseLeave={() => { setHoveredMember(null); setPopupRect(null); }}
                  onClick={(e) => {
                    if (isHovered) { setHoveredMember(null); setPopupRect(null); }
                    else { setHoveredMember(m.id); setPopupRect((e.currentTarget as HTMLElement).getBoundingClientRect()); }
                  }}>
                  {/* Avatar ring */}
                  <div className="w-12 h-12 rounded-full p-[2px] cursor-pointer"
                    style={{ background: isMe ? C.green : m.is_leader ? '#f59e0b' : C.pill }}>
                    <div className="w-full h-full rounded-full overflow-hidden" style={{ background: C.card }}>
                      {s.avatar_url
                        ? <img src={s.avatar_url} alt="" className="w-full h-full object-cover rounded-full"/>
                        : <div className="w-full h-full flex items-center justify-center text-sm font-bold rounded-full"
                            style={{ background: isMe ? `${C.green}22` : C.pill, color: isMe ? C.green : C.muted }}>
                            {initial}
                          </div>
                      }
                    </div>
                  </div>
                  {/* Leader star badge - sits halfway on the avatar's bottom-right edge */}
                  {m.is_leader && (
                    <div className="absolute flex items-center justify-center z-10"
                      style={{ bottom: 0, right: 0, width: 17, height: 17, borderRadius: '9999px', background: '#f59e0b', boxShadow: `0 0 0 2px ${C.card}` }}>
                      <Star weight="fill" className="w-2.5 h-2.5 fill-white" style={{ color: 'white' }}/>
                    </div>
                  )}
                  {/* Fixed-position profile popup - renders at viewport level, never clips */}
                  {isHovered && popupRect && (() => {
                    const POPUP_W = 176;
                    const vw = window.innerWidth;
                    const avatarCenterX = popupRect.left + popupRect.width / 2;
                    const rawLeft = avatarCenterX - POPUP_W / 2;
                    const left = Math.max(8, Math.min(vw - POPUP_W - 8, rawLeft));
                    const caretLeft = Math.round(avatarCenterX - left - 7);
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        style={{ position: 'fixed', bottom: window.innerHeight - popupRect.top + 10, left, width: POPUP_W, zIndex: 9999, borderRadius: 16, padding: 12, background: C.card, border: `1px solid ${C.pill}`, boxShadow: '0 8px 32px rgba(0,0,0,0.18)', transformOrigin: 'bottom center' }}>
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="w-14 h-14 rounded-full overflow-hidden border-2"
                            style={{ borderColor: isMe ? C.green : m.is_leader ? '#f59e0b' : C.pill }}>
                            {s.avatar_url
                              ? <img src={s.avatar_url} alt="" loading="lazy" className="w-full h-full object-cover"/>
                              : <div className="w-full h-full flex items-center justify-center text-lg font-bold"
                                  style={{ background: isMe ? `${C.green}22` : C.pill, color: isMe ? C.green : C.muted }}>
                                  {initial}
                                </div>
                            }
                          </div>
                          <p className="text-sm font-semibold text-center leading-tight" style={{ color: C.text }}>{s.full_name ?? '--'}</p>
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {m.is_leader && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: '#f59e0b18', color: '#f59e0b' }}>Leader</span>}
                            {isMe && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: `${C.green}18`, color: C.green }}>you</span>}
                          </div>
                        </div>
                        {/* Caret always points at the avatar center */}
                        <div style={{ position: 'absolute', top: '100%', left: caretLeft, width: 0, height: 0, borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: `7px solid ${C.pill}` }}/>
                      </motion.div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      )}


      {subLoadError && (
        <div role="alert" className="rounded-2xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3" style={{ background: C.card }}>
          <p className="text-sm" style={{ color: C.text }}>Could not load your submission. Check your connection and try again.</p>
          <button type="button" onClick={() => setSubReloadKey(k => k + 1)} className="text-sm font-semibold px-4 py-2 rounded-xl"
            style={{ background: C.cta, color: C.ctaText }}>Try again</button>
        </div>
      )}

      {/* Participant selection -- all group assignment types, leader only */}
      {!loadingSub && !subLoadError && isGroupAssignment && isLeader && groupMembers.length > 0 && !isGraded && (
        <div className="rounded-2xl p-4 mb-4" style={{ background: C.card }}>
          <p className="text-[13px] font-semibold mb-2" style={{ color: C.text }}>Mark participants</p>
          <p className="text-xs mb-3" style={{ color: C.muted }}>Indicate the members who participated in this assignment. Only checked members will receive this grade.</p>
          <div className="flex flex-col gap-2">
            {groupMembers.map((m: any) => {
              const s = m.students ?? {};
              return (
                <label key={m.student_id} className="flex items-center gap-3 cursor-pointer rounded-xl px-3 py-2"
                  style={{ background: C.page, border: `1px solid ${C.divider}` }}>
                  <input type="checkbox" checked={selectedParticipants.includes(m.student_id)}
                    onChange={() => toggleParticipant(m.student_id)}
                    style={{ width: 15, height: 15, accentColor: C.cta, cursor: 'pointer' }}/>
                  <span className="text-sm" style={{ color: C.text }}>{s.full_name}</span>
                  {m.is_leader && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: '#f59e0b22', color: '#f59e0b' }}>Leader</span>}
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* AI / VE tools -- rendered outside the card, full-width */}
      {!loadingSub && !subLoadError && isAiType && (
        <div className="mb-4">
          {/* Graded state shown above the player */}
          {isGraded && (
            <div className="rounded-2xl p-5 mb-4" style={{ background: C.card }}>
              {(() => {
                const passed = submission.score != null && submission.score >= passMark;
                const failed = submission.score != null && submission.score < passMark;
                return (
                  <>
                    <div className="flex items-center gap-3 flex-wrap mb-2">
                      <StatusBadge status="graded"/>
                      {submission.score != null && <span className="text-sm font-semibold" style={{ color: passed ? '#10b981' : '#ef4444' }}>Score: {submission.score}</span>}
                      {passed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>Passed</span>}
                      {failed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.10)', color: '#ef4444' }}>Failed</span>}
                    </div>
                    {submission.feedback && (
                      <div className="rounded-xl p-4" style={{ background: passed ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.07)', border: `1px solid ${passed ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.22)'}` }}>
                        <p className="text-xs font-semibold mb-1" style={{ color: passed ? '#10b981' : '#ef4444' }}>Instructor Feedback</p>
                        <div className="rich-content text-sm" dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.feedback) }}/>
                      </div>
                    )}
                    {failed && !pastWork && (
                      <button onClick={handleResubmit} disabled={submitting}
                        className="mt-3 w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
                        style={{ background: 'rgba(239,68,68,0.08)', color: '#ef4444', border: '1.5px solid rgba(239,68,68,0.25)' }}>
                        {submitting ? <CircleNotch weight="bold" className="w-4 h-4 animate-spin"/> : <ArrowsClockwise weight="bold" className="w-4 h-4"/>}
                        Resubmit assignment
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          <div className="rounded-xl p-5 sm:p-6" style={{ background: C.card }}>
          <h2 className="text-[17px] font-bold mb-3.5" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{isGroupAssignment ? 'Group submission' : 'Your submission'}</h2>
          {isGroupAssignment && !isLeader && (
            <p className="text-xs text-center py-2 px-4 rounded-xl mb-3" style={{ background: C.pill, color: C.muted }}>
              You can work through this assignment to prepare. Your group leader will submit for the group.
            </p>
          )}
          {assignmentType === 'code_review' && (
            <CodeReviewPlayer reviewTarget={{ source: 'assignment', contentId: assignment.id }}
              reqId={assignment.id}
              isDark={isDark}
              accentColor={C.cta}
              completed={isGraded || isSubmitted}
              savedResult={(() => { const rep = parseReviewNotes(submission?.response_text)?.report; return isFullReport('code_review', rep) ? rep : undefined; })()}
              rubric={assignment.config?.rubric}
              schema={assignment.config?.schema}
              minScore={assignment.config?.minScore}
              onComplete={isGroupAssignment && !isLeader ? () => {} : (result: any) => autoSubmit(reviewGate(result, assignment.config?.rubric?.length).score, buildReviewNotes('code_review', result, submission?.response_text))}
            />
          )}
          {assignmentType === 'excel_review' && (
            <ExcelReviewPlayer
              reqId={assignment.id}
              isDark={isDark}
              accentColor={C.cta}
              completed={isGraded || isSubmitted}
              savedResult={(() => { const rep = parseReviewNotes(submission?.response_text)?.report; return isFullReport('excel_review', rep) ? rep : undefined; })()}
              rubric={assignment.config?.rubric}
              context={assignment.config?.context}
              reviewSheetNames={assignment.config?.reviewSheetNames}
              reviewTarget={{ source: 'assignment', contentId: assignment.id }}
              minScore={assignment.config?.minScore}
              onComplete={isGroupAssignment && !isLeader ? () => {} : (result: any) => autoSubmit(reviewGate(result, assignment.config?.rubric?.length).score, buildReviewNotes('excel_review', result, submission?.response_text))}
            />
          )}
          {assignmentType === 'dashboard_critique' && (
            <DashboardCritiquePlayer reviewTarget={{ source: 'assignment', contentId: assignment.id }}
              reqId={assignment.id}
              isDark={isDark}
              accentColor={C.cta}
              completed={isGraded || isSubmitted}
              savedResult={parseReviewNotes(submission?.response_text)?.report}
              rubric={assignment.config?.rubric}
              onComplete={isGroupAssignment && !isLeader ? () => {} : (result: any) => autoSubmit(reviewGate(result.audit ?? { overallScore: 0 }, assignment.config?.rubric?.length).score, buildReviewNotes('dashboard_critique', result, submission?.response_text))}
            />
          )}
          {assignmentType === 'document_review' && (
            <DocumentReviewPlayer reviewTarget={{ source: 'assignment', contentId: assignment.id }}
              reqId={assignment.id}
              isDark={isDark}
              accentColor={C.cta}
              completed={isGraded || isSubmitted}
              savedResult={(() => { if ((assignment.config?.documentReviewMode ?? 'ai_only') === 'manual') return undefined; const rep = parseReviewNotes(submission?.response_text)?.report; return isFullReport('document_review', rep) ? rep : undefined; })()}
              rubric={assignment.config?.rubric}
              context={assignment.config?.context}
              minScore={assignment.config?.minScore}
              documentReviewMode={assignment.config?.documentReviewMode ?? 'ai_only'}
              onComplete={isGroupAssignment && !isLeader ? () => {} : (result: any) => autoSubmit(assignment.config?.documentReviewMode === 'manual' ? null : reviewGate(result, assignment.config?.rubric?.length).score, buildReviewNotes('document_review', result, submission?.response_text, { documentReviewMode: assignment.config?.documentReviewMode ?? 'ai_only' }))}
            />
          )}
          </div>
        </div>
      )}

      {/* VE player */}
      {!loadingSub && !subLoadError && isVeType && (
        <div className="mb-4" style={{ fontFamily: "'Google Sans', 'Inter', sans-serif" }}>
          {isGraded && (
            <div className="rounded-2xl p-5 mb-4" style={{ background: C.card }}>
              <div className="flex items-center gap-3">
                <StatusBadge status="graded"/>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>Completed</span>
              </div>
              {submission.feedback && (
                <div className="mt-3 rounded-xl p-4" style={{ background: 'rgba(16,185,129,0.08)' }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: '#10b981' }}>Instructor Feedback</p>
                  <div className="rich-content text-sm" dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.feedback) }}/>
                </div>
              )}
            </div>
          )}
          {veLoading && <div className="flex justify-center py-10"><CircleNotch weight="bold" className="w-6 h-6 animate-spin" style={{ color: C.faint }}/></div>}
          {!veLoading && !veForm && <p className="text-sm text-center py-6" style={{ color: C.faint }}>Virtual Experience not found.</p>}
          {!veLoading && veForm && (
            <>
              {isGroupAssignment && !isLeader && (
                <p className="text-xs text-center py-2 px-4 rounded-xl mb-3" style={{ background: C.thumbBg, color: C.muted }}>
                  You can work through this experience to prepare. Your group leader will submit for the group.
                </p>
              )}
              <AssignmentExperiencePlayer
                formId={veForm.id}
                config={veForm.config}
                userId={userId}
                studentName={studentName}
                studentEmail={studentEmail}
                sessionToken={sessionToken}
                assignmentId={assignment.id}
                initialProgress={veProgress}
                graded={isGraded}
                isDark={isDark}
                groupId={isGroupAssignment && isLeader ? myGroupId ?? undefined : undefined}
                participants={isGroupAssignment && isLeader ? selectedParticipants : undefined}
                canSubmit={(!isGroupAssignment || isLeader) && !pastWork}
                submitted={isSubmitted}
                onComplete={isGroupAssignment && !isLeader ? () => {} : (submission) => { if (submission) setSubmission(submission); }}
              />
            </>
          )}
        </div>
      )}

      {/* Scenario-based standard assignment -- plain, open, per-task */}
      {!loadingSub && !subLoadError && isScenarioStandard && (
        <div className="mb-4">
          {isGraded && (() => {
            const passed = submission.score != null && submission.score >= passMark;
            const failed = submission.score != null && submission.score < passMark;
            const perTask = Object.keys(parseTaskGrades(submission.task_grades)).length;
            return (
              <div className="rounded-2xl p-5 mb-4" style={{ background: C.card }}>
                <div className="flex items-center gap-3 flex-wrap mb-2">
                  <StatusBadge status="graded"/>
                  {submission.score != null && <span className="text-sm font-semibold" style={{ color: passed ? '#10b981' : '#ef4444' }}>Score: {submission.score}</span>}
                  {passed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>Passed</span>}
                  {failed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.10)', color: '#ef4444' }}>Failed</span>}
                </div>
                {perTask > 0 && (
                  <p className="text-xs mb-2" style={{ color: C.muted }}>Your instructor marked {perTask} {perTask === 1 ? 'task' : 'tasks'} individually. Each score and comment is shown with that task below.</p>
                )}
                {submission.feedback && (
                  <div className="rounded-xl p-4" style={{ background: passed ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.07)', border: `1px solid ${passed ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.22)'}` }}>
                    <p className="text-xs font-semibold mb-1" style={{ color: passed ? '#10b981' : '#ef4444' }}>Instructor Feedback</p>
                    <div className="rich-content text-sm" dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.feedback) }}/>
                  </div>
                )}
                {failed && !pastWork && (
                  <button onClick={handleResubmit} disabled={submitting}
                    className="mt-3 w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
                    style={{ background: 'rgba(239,68,68,0.08)', color: '#ef4444', border: '1.5px solid rgba(239,68,68,0.25)' }}>
                    {submitting ? <CircleNotch weight="bold" className="w-4 h-4 animate-spin"/> : <ArrowsClockwise weight="bold" className="w-4 h-4"/>}
                    Resubmit assignment
                  </button>
                )}
              </div>
            );
          })()}
          <StandardAssignmentPlayer
            passMark={passMark}
            assignmentId={assignment.id}
            config={assignment.config}
            userId={userId}
            initialSubmission={submission}
            graded={isGraded}
            taskGrades={isGraded ? parseTaskGrades(submission?.task_grades) : undefined}
            submitted={isSubmitted}
            canSubmit={(!isGroupAssignment || isLeader) && !closedReason}
            disabledReason={closedReason ?? undefined}
            onSubmit={submitScenarios}
            onSaveDraft={saveScenarioDraft}
            title={assignment.title}
            coverImage={assignment.cover_image}
            deadline={assignment.deadline_date}
            courseTitle={assignment._course_title}
            courseHref={(assignment._course_slug || assignment.related_course) ? `/${assignment._course_slug || assignment.related_course}` : undefined}
            resources={resources}
          />
        </div>
      )}

      {/* Submission panel -- legacy standard type only (no scenarios) */}
      {assignmentType === 'standard' && !isScenarioStandard && !subLoadError && (
      <div className="rounded-xl p-5 sm:p-6" style={{ background: C.card }}>
        <h2 className="text-[17px] font-bold mb-4" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>
          {isGroupAssignment ? 'Group submission' : 'Your submission'}
        </h2>
        {loadingSub ? (
          <div className="space-y-2"><Sk h={14} w="60%"/><Sk h={100}/></div>
        ) : isGroupAssignment && !isLeader && !isGraded ? (
          <div>
            {submission ? (
              <>
                <div className="mb-4 px-3 py-2 rounded-lg text-xs font-medium" style={{ background: C.thumbBg, color: C.muted }}>
                  Final group submission preview. Only selected participants receive the grade when this is graded.
                </div>
                {submission.response_text ? (
                  <div className="rounded-xl p-4 mb-4" style={{ background: C.input }}>
                    <div className="rich-content text-sm" style={{ color: C.text }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.response_text) }}/>
                  </div>
                ) : (
                  <p className="text-sm mb-4" style={{ color: C.faint }}>No written response was included.</p>
                )}
                {savedFiles.length > 0 && (
                  <div className="mb-4 flex flex-col gap-2">
                    {savedFiles.map(f => (
                      <a key={f.id} href={f.file_url} target="_blank" rel="noreferrer"
                        className="group flex items-center gap-3 no-underline rounded-2xl px-4 py-3 transition-all"
                        style={{ background: C.pill, border: `1px solid ${C.divider}` }}>
                        <div className="flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center"
                          style={{ background: f.file_name ? 'rgba(16,185,129,0.10)' : 'rgba(4,83,241,0.08)' }}>
                          {f.file_name ? <FileText weight="duotone" className="w-4 h-4" style={{ color: '#10b981' }}/> : <ArrowSquareOut weight="bold" className="w-4 h-4" style={{ color: '#0453f1' }}/>}
                        </div>
                        <span className="text-[13px] font-medium flex-1 truncate" style={{ color: C.text }}>{f.file_name || f.file_url}</span>
                        <ArrowSquareOut weight="bold" className="w-3.5 h-3.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: C.faint }}/>
                      </a>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs rounded-lg px-3 py-2" style={{ background: C.thumbBg, color: C.muted }}>
                Only your group leader can submit the final work. Use the group channel above to plan with your group, and you can view the submission here once it has been made.
              </p>
            )}
          </div>
        ) : isGraded || (pastWork && submission) ? (
          <div>
            {submission.response_text && (
              <div className="rounded-xl p-4 mb-4" style={{ background: C.input }}>
                <div className="rich-content text-sm" style={{ color: C.text }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.response_text) }}/>
              </div>
            )}
            {savedFiles.length > 0 && (
              <div className="mb-4 flex flex-col gap-2">
                {savedFiles.map(f => (
                  <a key={f.id} href={f.file_url} target="_blank" rel="noreferrer"
                    className="group flex items-center gap-3 no-underline rounded-2xl px-4 py-3 transition-all"
                    style={{ background: C.pill, border: `1px solid ${C.divider}` }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = C.page; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = C.pill; }}>
                    <div className="flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{ background: f.file_name ? 'rgba(16,185,129,0.10)' : 'rgba(4,83,241,0.08)' }}>
                      {f.file_name ? <FileText weight="duotone" className="w-4 h-4" style={{ color: '#10b981' }}/> : <ArrowSquareOut weight="bold" className="w-4 h-4" style={{ color: '#0453f1' }}/>}
                    </div>
                    <span className="text-[13px] font-medium flex-1 truncate" style={{ color: C.text }}>{f.file_name || f.file_url}</span>
                    <ArrowSquareOut weight="bold" className="w-3.5 h-3.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: C.faint }}/>
                  </a>
                ))}
              </div>
            )}
            {(() => {
              const passed = submission.score != null && submission.score >= passMark;
              const failed = submission.score != null && submission.score < passMark;
              return (
                <>
                  <div className="flex items-center gap-3 flex-wrap">
                    <StatusBadge status={isGraded ? 'graded' : 'submitted'}/>
                    {submission.score != null && (
                      <span className="text-sm font-semibold" style={{ color: passed ? '#10b981' : '#ef4444' }}>
                        Score: {submission.score}
                      </span>
                    )}
                    {passed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>Passed</span>}
                    {failed && <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.10)', color: '#ef4444' }}>Failed</span>}
                  </div>
                  {submission.feedback && (
                    <div className="mt-3 rounded-xl p-4"
                      style={{ background: passed ? 'rgba(16,185,129,0.08)' : failed ? 'rgba(239,68,68,0.07)' : C.thumbBg }}>
                      <p className="text-xs font-semibold mb-1" style={{ color: passed ? '#10b981' : failed ? '#ef4444' : C.faint }}>Instructor Feedback</p>
                      <div className="rich-content text-sm" dangerouslySetInnerHTML={{ __html: sanitizeRichText(submission.feedback) }}/>
                    </div>
                  )}
                  {failed && !pastWork && (
                    <button
                      onClick={handleResubmit}
                      disabled={submitting}
                      className="mt-4 w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
                      style={{ background: 'rgba(239,68,68,0.08)', color: '#ef4444', border: '1.5px solid rgba(239,68,68,0.25)' }}
                    >
                      {submitting ? <CircleNotch weight="bold" className="w-4 h-4 animate-spin" /> : <ArrowsClockwise weight="bold" className="w-4 h-4" />}
                      Resubmit assignment
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        ) : (
          <div>
            {isSubmitted && (
              <div className="mb-4 px-3 py-2 rounded-lg text-xs font-medium" style={{ background: C.thumbBg, color: C.green }}>
                Submitted - you can still edit and resubmit until graded.
              </div>
            )}

            {/* Response text */}
            <div className="mb-4">
              <div className="rounded-[10px] overflow-hidden" style={{ boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
                <RichTextEditor value={responseText} onChange={setResponseText} placeholder="Write your response here" images="upload" imageFolder="submission-images" bgOverride={C.card} />
              </div>
            </div>

            {/* Saved attachments (editable) */}
            {savedFiles.length > 0 && (
              <div className="mb-4">
                <p className="text-[13px] font-semibold mb-2" style={{ color: C.text }}>Saved attachments</p>
                <div className="flex flex-col gap-2">
                  {savedFiles.map(f => (
                    <div key={f.id} className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5"
                      style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
                      {f.file_name ? <FileText weight="duotone" className="w-4 h-4 flex-shrink-0" style={{ color: C.text }}/> : <ArrowSquareOut weight="bold" className="w-4 h-4 flex-shrink-0" style={{ color: C.text }}/>}
                      <a href={f.file_url} target="_blank" rel="noreferrer"
                        className="flex-1 truncate text-[13px] font-medium hover:underline"
                        style={{ color: C.text }}>{f.file_name || f.file_url}</a>
                      <button onClick={() => removeSavedFile(f.id)}
                        className="flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center transition-colors"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint }}>
                        <X weight="bold" className="w-3.5 h-3.5"/>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Links */}
            <div className="mb-4">
              <p className="text-[13px] font-semibold mb-2" style={{ color: C.text }}>Links</p>
              <div className="space-y-2">
                {links.map((link, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <input
                      type="url" value={link} onChange={e => setLinks(prev => prev.map((l, idx) => idx === i ? e.target.value : l))}
                      placeholder="https://github.com/your-repo"
                      style={{ flex: 1, height: 40, padding: '0 12px', borderRadius: 10, background: C.card, boxShadow: `inset 0 0 0 1px ${C.divider}`, color: C.text, fontSize: 13, outline: 'none' }}
                    />
                    {links.length > 1 && (
                      <button onClick={() => removeLink(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint }}>
                        <X weight="bold" className="w-4 h-4"/>
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button onClick={() => setLinks(prev => [...prev, ''])}
                className="mt-2 text-xs font-semibold flex items-center gap-1"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.cta, padding: 0 }}>
                <Plus weight="bold" className="w-3.5 h-3.5"/> Add another link
              </button>
            </div>

            {/* File upload */}
            <div className="mb-5">
              <p className="text-[13px] font-semibold mb-2" style={{ color: C.text }}>Files</p>
              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileSelect} />
              <button type="button" onClick={() => fileInputRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); void uploadFiles(Array.from(e.dataTransfer.files)); }}
                className="w-full flex flex-col items-center gap-0.5 rounded-[10px] px-4 py-4 text-[13px]"
                style={{ border: `1.5px dashed ${C.cta}59`, background: isDark ? C.card : `${C.cta}08`, color: C.muted, cursor: 'pointer' }}>
                <UploadSimple weight="bold" className="w-5 h-5" style={{ color: C.muted }}/>
                <b style={{ color: C.text }}>Choose files</b>
                <span className="text-[12.5px]" style={{ color: C.faint }}>or drop them here</span>
              </button>
              {readyFiles.length > 0 && (
                <div className="mt-2 space-y-1">
                  {readyFiles.map((f, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                      style={{ background: f.status === 'done' ? 'rgba(16,185,129,0.08)' : f.status === 'error' ? 'rgba(239,68,68,0.08)' : C.page, border: `1px solid ${f.status === 'done' ? 'rgba(16,185,129,0.25)' : f.status === 'error' ? 'rgba(239,68,68,0.25)' : C.divider}` }}>
                      {f.status === 'uploading' && <CircleNotch weight="bold" className="w-3.5 h-3.5 flex-shrink-0 animate-spin" style={{ color: C.faint }}/>}
                      {f.status === 'done' && <CheckCircle weight="fill" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#10b981' }}/>}
                      {f.status === 'error' && <WarningCircle weight="duotone" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#ef4444' }}/>}
                      <span className="flex-1 truncate" style={{ color: f.status === 'done' ? '#10b981' : f.status === 'error' ? '#ef4444' : C.muted }}>
                        {f.name}{f.status === 'uploading' ? ' - uploading...' : f.status === 'done' ? ' - uploaded' : ` - failed: ${f.error}`}
                      </span>
                      {f.status !== 'uploading' && (
                        <button type="button" onClick={() => removeReadyFile(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint, padding: 0 }}>
                          <X weight="bold" className="w-3 h-3"/>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {submitError && <p className="text-xs mb-3" style={{ color: '#ef4444' }}>{submitError}</p>}

            {(!isGroupAssignment || isLeader) && (
              closedReason ? (
                <p className="text-xs" style={{ color: C.faint }}>{closedReason}</p>
              ) : (
                <div className="flex gap-3">
                  <button onClick={() => handleSubmit(true)} disabled={submitting}
                    className={btnClass} style={btnStyle('sec', C)}>
                    Save draft
                  </button>
                  <button onClick={() => handleSubmit(false)} disabled={submitting || uploading || !hasContent}
                    className={`${btnClass} disabled:opacity-100`}
                    style={submitting || uploading || !hasContent ? { background: C.pill, color: C.muted } : { background: C.cta, color: C.ctaText }}>
                    {submitting ? 'Submitting...' : uploading ? 'Uploading...' : isSubmitted ? 'Resubmit' : 'Submit'}
                  </button>
                </div>
              )
            )}
          </div>
        )}
      </div>
      )}

      {/* Solution files -- the instructor's model answer, LAST on the page so the student reads
          their own work and feedback first. RLS releases these only once this student's (or their
          group's) submission is graded, so their presence here IS the release; renders for every
          assignment type. */}
      {!loadingSub && !subLoadError && solutions.length > 0 && (
        <div className="rounded-2xl p-5 mt-4" style={{ background: C.card }}>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h3 className="text-sm font-bold" style={{ color: C.text }}>Solution files</h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>Released</span>
          </div>
          <p className="text-xs mb-3" style={{ color: C.faint }}>The model answer for this assignment, unlocked now that your work has been graded.</p>
          <SolutionFilesList solutions={solutions} C={C}/>
        </div>
      )}
      </div>
      </div>
    </div>
  );
}

/** Where an assignment stands for the list's chips: not handed in (or a draft), waiting, or graded. */
type AssignmentState = 'todo' | 'submitted' | 'graded';
const STATE_LABEL: Record<'all' | AssignmentState, string> = { all: 'All', todo: 'To do', submitted: 'Submitted', graded: 'Graded' };
function assignmentState(item: any): AssignmentState {
  const status = item._sub?.status;
  return status === 'graded' ? 'graded' : status && status !== 'draft' ? 'submitted' : 'todo';
}
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function AssignmentsSection({ userId, C }: { userId: string; C: typeof LIGHT_C }) {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | AssignmentState>('all');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      // Submissions by the learner or crediting them. Group work is found by its participant
      // list, not the current group, so it keeps its status after the learner leaves the group.
      const [{ data: student }, { data: gmRow }, { data: subs }] = await Promise.all([
        supabase.from('students').select('cohort_id').eq('id', userId).maybeSingle(),
        supabase.from('group_members').select('group_id').eq('student_id', userId).maybeSingle(),
        supabase.from('assignment_submissions').select('assignment_id, status, score, group_id, participants')
          .or(`student_id.eq.${userId},participants.cs.{${userId}}`),
      ]);
      // Work already handed in stays listed whatever cohort the learner is in now, so an
      // alumnus of a finished bootcamp still finds their past submissions here.
      const handedInIds = [...new Set((subs ?? []).filter((row: any) => row.status !== 'draft').map((row: any) => row.assignment_id as string))];
      if (!student?.cohort_id && !handedInIds.length) { setLoading(false); return; }

      const myGroupId: string | null = gmRow?.group_id ?? null;

      // Build assignment filter: cohort match OR group match OR already handed in
      const matches = [
        student?.cohort_id && `cohort_ids.cs.{${student.cohort_id}}`,
        myGroupId && `group_ids.cs.{${myGroupId}}`,
        handedInIds.length && `id.in.(${handedInIds.join(',')})`,
      ].filter(Boolean);
      const assignmentQuery = supabase.from('assignments')
        .select('id, title, scenario, brief, tasks, requirements, cover_image, status, created_at, deadline_date, related_course, type, config, group_ids')
        .in('status', ['published', 'closed'])
        .or(matches.join(','))
        .order('created_at', { ascending: false });
      const { data: listed } = await assignmentQuery;
      // A closed assignment stays only as the record of work handed in.
      const assignments = (listed ?? []).filter((a: any) => a.status === 'published' || handedInIds.includes(a.id));

      // Resolve related course data from courses table
      const courseIds = [...new Set((assignments ?? []).map((a: any) => a.related_course).filter(Boolean))];
      let courseMap: Record<string, { title: string; slug: string; coverImage?: string }> = {};
      if (courseIds.length) {
        const { data: courseRows } = await supabase.from('courses').select('id, title, slug, cover_image').in('id', courseIds);
        courseMap = Object.fromEntries((courseRows ?? []).map((c: any) => [c.id, {
          title: c.title,
          slug: c.slug,
          coverImage: c.cover_image || null,
        }]));
      }

      const subMap = Object.fromEntries((subs ?? [])
        .filter((s: any) => !s.group_id || (Array.isArray(s.participants) && s.participants.includes(userId)))
        .map(s => [s.assignment_id, s]));
      setItems((assignments ?? []).map((a: any) => ({
        ...a,
        _sub: subMap[a.id] ?? null,
        _course_title:  a.related_course ? (courseMap[a.related_course]?.title ?? null) : null,
        _course_slug:   a.related_course ? (courseMap[a.related_course]?.slug ?? null) : null,
        _course_cover:  a.related_course ? (courseMap[a.related_course]?.coverImage ?? null) : null,
      })));
      setLoading(false);
    };
    load();
  }, [userId]);

  if (loading) return <LearningCardsSkeleton C={C} bar={false}/>;

  if (!items.length) return (
    <EmptyState icon={ClipboardList} title="No assignments" body="You do not have any assignments assigned yet."/>
  );

  const counts = { all: items.length, todo: 0, submitted: 0, graded: 0 };
  for (const item of items) counts[assignmentState(item)]++;
  const shown = items.filter(item => filter === 'all' || assignmentState(item) === filter);

  // Grouped by course; the headings show only when there is more than one group.
  const grouped: Record<string, any[]> = {};
  for (const item of shown) {
    const key = item._course_title ?? '__none__';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  }
  const courseKeys = Object.keys(grouped).filter(k => k !== '__none__').sort();
  if (grouped['__none__']) courseKeys.push('__none__');
  const open = (item: any) => router.push(`/student/assignments/${item.id}`);

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {(['all', 'todo', 'submitted', 'graded'] as const).map(key => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className="h-8 rounded-full px-3 text-xs font-semibold"
            style={filter === key ? { background: DARK_C.cta, color: '#ffffff' } : { background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
            {STATE_LABEL[key]} <span className="ml-0.5 opacity-70">{counts[key]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="py-10 text-center text-sm" style={{ color: C.muted }}>No {STATE_LABEL[filter].toLowerCase()} assignments.</p>
      )}
      {courseKeys.map(key => (
        <section key={key} className="mt-5">
          {courseKeys.length > 1 && (
            <h3 className="mb-3 text-base font-semibold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>
              {key === '__none__' ? 'Other assignments' : key}
            </h3>
          )}
          <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 sm:gap-6">
            {grouped[key].map(item => {
              const sub = item._sub;
              const state = assignmentState(item);
              const passMark = passMarkOf(item.config); // this assignment's configured passing grade
              const kind = (item.type || 'standard') as string;
              return (
                <LearningCard key={item.id} C={C} cover={item.cover_image} fallbackIcon={item.group_ids?.length ? Users : ClipboardList}
                  category={item.group_ids?.length ? 'Group' : kind !== 'standard' ? sentence(kind.replaceAll('_', ' ')) : null}
                  // A plain date, due by the end of that day where the learner is, as the calendar reads it.
                  tag={deadlineTag(item.deadline_date ? new Date(`${item.deadline_date}T23:59:59`) : null, state !== 'todo')}
                  title={item.title}
                  meta={item.deadline_date ? `Due ${formatDue(item.deadline_date)}` : undefined}
                  status={state === 'todo' ? { label: sub?.status === 'draft' ? 'Draft' : 'Not started', tone: 'mute' }
                    : state === 'submitted' ? { label: 'Awaiting grade', tone: 'warn' }
                    // A graded submission without a score is neither passed nor failed, as on its page.
                    : sub.score == null ? { label: 'Graded', tone: 'good' }
                    : sub.score >= passMark ? { label: `Passed, ${sub.score}%`, tone: 'good' }
                    : { label: `Not passed, ${sub.score}%`, tone: 'bad' }}
                  action={{ label: state === 'todo' ? (sub ? 'Continue' : 'Start') : 'View', onClick: () => open(item), quiet: state !== 'todo' }}
                  onOpen={() => open(item)}/>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
