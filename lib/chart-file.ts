// A CSV or Excel file as rows of cells, for the chart sheets: the chart task's and the lesson Chart block's.
export async function tableFileCells(f: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(f.name)) {
    const { firstWorkbookSheetRows } = await import('@/lib/workbook-rows');
    return (await firstWorkbookSheetRows(await f.arrayBuffer())).rows;
  }
  const Papa = (await import('papaparse')).default;
  return Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data;
}
