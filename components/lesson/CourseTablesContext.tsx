'use client';

// The course's SQL tables (every table its SQL exercises use) for runnable-code blocks set to
// `dataScope: 'course'`. The course player and the course editor provide it from their
// useSqlRuntime engine, so the lesson blocks and the SQL exercises share one engine.

import { createContext, useContext } from 'react';
import type { SQLRuntime } from '@/lib/sql-engine';

export const CourseTablesContext = createContext<{ hasTables: boolean; getSql: () => Promise<SQLRuntime> } | null>(null);

export const useCourseTables = () => useContext(CourseTablesContext);
