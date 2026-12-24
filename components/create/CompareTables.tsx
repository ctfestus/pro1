'use client';

// The SQL tables a compare question's cards run on: one button per table, and the open table's data
// below them, from a file or written as SQL. Switching between File and SQL changes nothing until
// new data arrives, and then the new data replaces the old.

import { useEffect, useRef, useState } from 'react';
import { CaretDown, Plus, Table, Trash, UploadSimple } from '@phosphor-icons/react';
import type { CourseQuestion } from '@/lib/course-schema';
import { uploadToGithub } from '@/lib/uploadToGithub';
import { AiTextarea } from '@/components/AiTextarea';

type SqlTable = NonNullable<CourseQuestion['sqlTables']>[number];

const MAX_FILE_BYTES = 25 * 1024 * 1024;

export function CompareTables({ tables, onChange, onRemoveFile }: { tables: SqlTable[]; onChange: (tables: SqlTable[]) => void; onRemoveFile?: (url?: string) => void }) {
  const [open, setOpen] = useState(-1), [source, setSource] = useState<'file' | 'sql' | null>(null);
  const [uploading, setUploading] = useState(false), [error, setError] = useState('');
  // An upload finishes later: it must land in the tables as they are then.
  const latest = useRef({ tables, onChange });
  useEffect(() => { latest.current = { tables, onChange }; });

  const table = tables[open];
  const from = source ?? (table?.fileUrl || table?.csvUrl ? 'file' : 'sql');
  const show = (i: number) => { setOpen(i); setSource(null); setError(''); };
  const patch = (next: Partial<SqlTable>) => onChange(tables.map((t, i) => (i === open ? { ...t, ...next } : t)));
  const add = () => {
    onChange([...tables, { id: Math.random().toString(36).slice(2, 9), tableName: `table_${tables.length + 1}`, fileName: '', fileUrl: '', csvUrl: '' }]);
    show(tables.length);
  };
  const remove = () => {
    onRemoveFile?.(table.fileUrl);
    onChange(tables.filter((_, i) => i !== open));
    show(-1);
  };
  const upload = async (file: File) => {
    if (!/\.(csv|tsv|xlsx)$/i.test(file.name)) { setError('Upload a CSV, TSV or Excel file.'); return; }
    if (file.size > MAX_FILE_BYTES) { setError('Keep the file under 25 MB.'); return; }
    setError('');
    setUploading(true);
    try {
      const { url } = await uploadToGithub(file, 'sql-datasets');
      const now = latest.current;
      now.onChange(now.tables.map((t, i) => ((table.id ? t.id === table.id : i === open) ? { ...t, fileName: file.name, fileUrl: url, csvUrl: url, seedSql: '' } : t)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The upload failed. Try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <span className="cq-lb">Tables</span>
      <div className="cq-row">
        {tables.map((t, i) => (
          <button key={t.id ?? i} type="button" className="cq-bt" disabled={uploading} aria-expanded={i === open} onClick={() => show(i === open ? -1 : i)}>
            <Table size={15} aria-hidden="true" /> {t.tableName || 'Untitled'} <CaretDown size={11} weight="bold" aria-hidden="true" />
          </button>
        ))}
        <button type="button" className="cq-bt" data-plain disabled={uploading} onClick={add}><Plus size={13} weight="bold" aria-hidden="true" /> Add table</button>
      </div>
      {table && (
        <div className="cq-tb">
          <div className="cq-row">
            <input className="cq-tn" aria-label="Table name" placeholder="orders" value={table.tableName} onChange={e => patch({ tableName: e.target.value })} />
            <div className="cq-seg" role="group" aria-label="Table source">
              <button type="button" aria-pressed={from === 'file'} onClick={() => setSource('file')}>File</button>
              <button type="button" aria-pressed={from === 'sql'} onClick={() => setSource('sql')}>SQL</button>
            </div>
            <button type="button" className="cq-ib" aria-label={`Remove ${table.tableName || 'table'}`} disabled={uploading} onClick={remove}><Trash size={17} /></button>
          </div>
          {from === 'sql' ? (
            <div className="cq-seed">
              <AiTextarea key={table.id ?? open} spellCheck={false} aria-label="Table data as SQL" placeholder="CREATE TABLE and INSERT statements" value={table.seedSql ?? ''}
                onValueChange={seedSql => patch({ seedSql, fileName: '', fileUrl: '', csvUrl: '' })} />
            </div>
          ) : (
            <div className="cq-row cq-up">
              <label className="cq-bt">
                <UploadSimple size={15} aria-hidden="true" /> {uploading ? 'Uploading' : 'Upload CSV or Excel'}
                <input type="file" className="sr-only" accept=".csv,.tsv,.xlsx" disabled={uploading} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
              </label>
              <span>{table.fileName || table.fileUrl || 'No file uploaded'}</span>
            </div>
          )}
          {error && <p className="cq-need" role="alert" style={{ padding: '0 16px 14px' }}>{error}</p>}
        </div>
      )}
    </div>
  );
}
