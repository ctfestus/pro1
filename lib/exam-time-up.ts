/**
 * What an exam page does by itself when its time runs out. It saves first, which waits for any save
 * still on its way and is where the server says that this page is out of date or its attempt is over.
 * Such a page submits nothing: the attempt belongs to the tab or device that went further. A save that
 * only failed does not stop the exam from being submitted.
 */
export async function submitAtTimeUp({ save, isOutdated, submit }: {
  save: () => Promise<unknown>;
  isOutdated: () => boolean;
  submit: () => unknown;
}): Promise<void> {
  if (isOutdated()) return;
  await save().catch(() => {});
  if (isOutdated()) return;
  await submit();
}
