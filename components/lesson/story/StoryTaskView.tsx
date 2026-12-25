'use client';

// A chart task inside a Scroll story: one of the course player's chart questions, marked on the spot
// and never scored. Learners can try again until it is right.

import { useState } from 'react';
import type { CourseQuestion } from '@/lib/course-schema';
import { isAnswerRight } from '@/lib/answer-rules';
import type { StoryTask } from '@/lib/scroll-story';
import { ChartFindQuestion, ChartFixQuestion } from '@/components/ChartQuestions';
import { ChartScope } from '@/components/charts/parts';

export function StoryTaskView({ task, dark }: { task: StoryTask; dark: boolean }) {
  const [answer, setAnswer] = useState(''), [checked, setChecked] = useState(false);
  const q = task as CourseQuestion, right = checked && isAnswerRight(q, answer);
  const Question = task.type === 'chart_find' ? ChartFindQuestion : ChartFixQuestion;
  return (
    <div className="ls-task">
      {task.question && <p className="ls-ask">{task.question}</p>}
      <Question q={q} isDark={dark} value={answer || null} onChange={setAnswer} checked={checked} />
      <ChartScope dark={dark}>
        <div className="ls-check">
          {!right && <button type="button" className="cx-bt" disabled={!answer} onClick={() => setChecked(!checked)}>{checked ? 'Try again' : 'Check answer'}</button>}
          <p role="status">{right ? <><b>Correct.</b> {task.explanation}</> : checked ? <><b>Not yet.</b> The marks show what to change.</> : ''}</p>
        </div>
      </ChartScope>
    </div>
  );
}
