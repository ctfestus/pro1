// The picture on one side of a Scroll story's comparison: the instructor's own, or a drawing until
// they choose one. The first shows a report with only the total, the second the total and the exception.

export function StoryPicture({ url, side }: { url: string; side: number }) {
  if (url) return <img src={url} alt="" draggable={false} />;
  return side === 0 ? (
    <svg viewBox="0 0 640 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="640" height="230" fill="#bcd9ff"/><g transform="translate(195 22)"><rect width="250" height="230" rx="10" fill="#fff"/><rect x="20" y="22" width="130" height="14" rx="4" fill="#14202e"/><path d="M20 190H230M20 150H230M20 110H230" stroke="#dfe7f0" strokeWidth="2"/><path d="M26 176L66 164L106 150L146 132L186 112L224 86" fill="none" stroke="#14202e" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/></g><circle cx="92" cy="200" r="78" fill="#8fbdf7"/><circle cx="560" cy="40" r="58" fill="#ffc93d"/></svg>
  ) : (
    <svg viewBox="0 0 640 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="640" height="230" fill="#ffe2a3"/><g transform="translate(195 22)"><rect width="250" height="230" rx="10" fill="#fff"/><rect x="20" y="22" width="130" height="14" rx="4" fill="#14202e"/><path d="M20 190H230M20 150H230M20 110H230" stroke="#dfe7f0" strokeWidth="2"/><path d="M26 176L66 164L106 150L146 132L186 112L224 86" fill="none" stroke="#2f7fe6" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/><path d="M26 118L66 124L106 134L146 146L186 160L224 176" fill="none" stroke="#d63a4a" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/></g><circle cx="418" cy="172" r="44" fill="#fff" fillOpacity=".25" stroke="#14202e" strokeWidth="11"/><path d="M450 204L492 246" stroke="#14202e" strokeWidth="16" strokeLinecap="round"/><path d="M0 230Q70 120 160 230Z" fill="#f3b94a"/></svg>
  );
}
