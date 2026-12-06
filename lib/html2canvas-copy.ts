// Readies html2canvas's copy of a card so the saved PNG matches the screen. Shared by the learner
// recap and the course share card. html2canvas 1.4.1 quirks it works around: fonts not loaded in its
// copy, text drawn below the browser's baseline, outlines and solid box-shadows left out.

/** Draws an absolutely placed box's solid shadows (a white rim, a hard offset shadow) as shapes
 *  behind it, since html2canvas leaves them out. */
function drawShadows(el: HTMLElement, cs: CSSStyleDeclaration) {
  const radius = parseFloat(cs.borderTopLeftRadius) || 0;
  // "rgb(255, 255, 255) 0px 0px 0px 7px, rgba(22, 22, 22, 0.35) 10px 16px 0px 7px": colour first
  const shadows = cs.boxShadow.split(/,(?![^(]*\))/).map(part => part.trim()).filter(part => !part.includes('inset'));
  for (const shadow of shadows.reverse()) {
    const colour = shadow.match(/rgba?\([^)]*\)/)?.[0];
    const [x = 0, y = 0, , spread = 0] = (shadow.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (!colour) continue;
    const shape = el.ownerDocument.createElement('div');
    shape.style.cssText = `position:absolute;left:${el.offsetLeft + x - spread}px;top:${el.offsetTop + y - spread}px;width:${el.offsetWidth + 2 * spread}px;height:${el.offsetHeight + 2 * spread}px;border-radius:${radius + spread}px;background:${colour}`;
    // a tilted card's shadow tilts with it
    if (cs.transform !== 'none') { shape.style.transform = cs.transform; shape.style.transformOrigin = cs.transformOrigin; }
    el.before(shape);
  }
  el.style.boxShadow = 'none';
}

/** Readies the copy of the page html2canvas draws, so the PNG matches the screen.
 *  Fonts: html2canvas lays text out in its copy before the web font has loaded there, so lines
 *  break and words space as if in the fallback font, then the real font is painted into those
 *  places (overlapping lines, gaps, text off the edge). It waits for every font the card uses.
 *  Baselines: html2canvas puts each word at the top of its text box plus a baseline it measures
 *  once per font in a test box of its own, which lands well below where the browser puts it (about
 *  a third of the font size). Each word is moved up by the difference.
 *  Outlines: html2canvas does not draw them, so the inset ink edges become borders. */
export async function prepareCopy(doc: Document, root: HTMLElement) {
  const view = doc.defaultView!;
  const fonts = new Set<string>();
  root.querySelectorAll<HTMLElement>('*').forEach(el => {
    const cs = view.getComputedStyle(el);
    fonts.add(`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`);
    const width = parseFloat(cs.outlineWidth);
    if (cs.outlineStyle !== 'none' && width > 0) {
      el.style.border = `${width}px solid ${cs.outlineColor}`;
      el.style.outline = 'none';
      // the border takes the padding's room, so the box keeps its size
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        el.style[`padding${side}`] = `${Math.max(0, parseFloat(cs[`padding${side}`]) - width)}px`;
      }
    }
    if (cs.position === 'absolute' && cs.boxShadow !== 'none') drawShadows(el, cs);
  });
  await Promise.all([...fonts].map(f => doc.fonts.load(f).catch(() => null)));
  await doc.fonts.ready;

  // The same measurement html2canvas makes (FontMetrics.parseMetrics), in the document it uses.
  const measured = new Map<string, number>();
  const drawnBaseline = (family: string, size: string) => {
    const key = `${family}|${size}`;
    if (!measured.has(key)) {
      const box = document.createElement('div');
      const run = document.createElement('span');
      const img = document.createElement('img');
      box.style.cssText = 'visibility:hidden;margin:0;padding:0;white-space:nowrap';
      run.style.cssText = 'margin:0;padding:0';
      for (const el of [box, run]) { el.style.fontFamily = family; el.style.fontSize = size; }
      run.textContent = 'Hidden Text';
      img.width = 1; img.height = 1;
      img.style.cssText = 'margin:0;padding:0;vertical-align:baseline';
      box.append(run, img);
      document.body.appendChild(box);
      measured.set(key, img.offsetTop - run.offsetTop + 2);
      box.remove();
    }
    return measured.get(key)!;
  };
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) texts.push(walker.currentNode as Text);
  // How far up to move a piece of text: where html2canvas would put its baseline, less where the
  // browser does, measured at the start of `inside`.
  const lift = (inside: HTMLElement, text: Text, drawn: number) => {
    const marker = doc.createElement('span');
    marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    inside.prepend(marker);
    const range = doc.createRange();
    range.selectNodeContents(text);
    const top = range.getClientRects()[0]?.top;
    const baseline = marker.getBoundingClientRect().bottom;
    marker.remove();
    return top === undefined ? 0 : baseline - top - drawn;
  };
  const move = (el: HTMLElement, dy: number) => {
    const current = view.getComputedStyle(el).transform;
    el.style.transform = `${current === 'none' ? '' : `${current} `}translateY(${dy}px)`;
  };
  for (const text of texts) {
    const parent = text.parentElement!;
    const style = view.getComputedStyle(parent);
    const drawn = drawnBaseline(style.fontFamily, style.fontSize);
    const shows = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none' || parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== 'none';
    // Text that is one item of a flex or grid row (beside a logo or an icon), or alone in a box that
    // shows (a filled circle, a badge, a chip): wrap it and move just the text. Measured inside the
    // wrap, since a marker placed straight in a flex row becomes a row item of its own.
    if (/flex|grid/.test(style.display) || (parent.childNodes.length === 1 && shows)) {
      const piece = doc.createElement('span');
      piece.style.display = 'inline-block';
      text.replaceWith(piece);
      piece.append(text);
      move(piece, lift(piece, text, drawn));
      continue;
    }
    // Text alone in a plain box of its own (a big number, a label): move the box.
    if (parent.childNodes.length === 1 && style.display !== 'inline' && parent !== root) {
      move(parent, lift(parent, text, drawn));
      continue;
    }
    // Running text that can wrap (a headline with a coloured word): move it word by word, each word
    // an inline block, since html2canvas misplaces a moved run that wraps onto a second line.
    const frag = doc.createDocumentFragment();
    const words: HTMLSpanElement[] = [];
    for (const part of (text.textContent ?? '').split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(doc.createTextNode(part)); continue; }
      const w = doc.createElement('span');
      w.style.display = 'inline-block';
      w.textContent = part;
      words.push(w);
      frag.append(w);
    }
    text.replaceWith(frag);
    for (const w of words) move(w, lift(w, w.firstChild as Text, drawn));
  }
}
