'use client';

// A chart task inside a Scroll story: one of the course player's chart questions, marked on the spot
// and never scored. Learners can try again until it is right.

import type { CourseQuestion } from '@/lib/course-schema';
import { isAnswerRight } from '@/lib/answer-rules';
import type { StoryTask } from '@/lib/scroll-story';
import { ChartFindQuestion, ChartFixQuestion } from '@/components/ChartQuestions';
import { ChartScope } from '@/components/charts/parts';

export interface TaskAnswer { answer: string; checked: boolean }

export function StoryTaskView({ task, dark, at = { answer: '', checked: false }, set }: { task: StoryTask; dark: boolean; at?: TaskAnswer; set: (at: TaskAnswer) => void }) {
  const { answer, checked } = at, q = task as CourseQuestion, passes = isAnswerRight(q, answer), right = checked && passes;
  const Question = task.type === 'chart_find' ? ChartFindQuestion : ChartFixQuestion;
  return (
    <div className="ls-task">
      {task.question && <p className="ls-ask">{task.question}</p>}
      <Question q={q} isDark={dark} value={answer || null} onChange={v => set({ answer: v, checked })} checked={checked} />
      <ChartScope dark={dark}>
        <div className="ls-check">
          {!right && <button type="button" className="cx-bt" disabled={!answer} onClick={e => {
            // The button goes once the answer is right, so the result takes the focus.
            if (!checked && passes) (e.currentTarget.nextElementSibling as HTMLElement).focus({ preventScroll: true });
            set({ answer, checked: !checked });
          }}>{checked ? 'Try again' : 'Check answer'}</button>}
          <p role="status" tabIndex={-1}>{right ? <><b>Correct.</b> {task.explanation}</> : checked ? <><b>Not yet.</b> {task.type === 'chart_find' ? 'The chart shows the right answer.' : 'The marks show what to change.'}</> : ''}</p>
        </div>
      </ChartScope>
    </div>
  );
}
